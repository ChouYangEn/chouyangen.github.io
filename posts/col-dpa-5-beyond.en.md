The 23 GoF patterns were written in 1994 and are about organising objects inside one program. Today most programs hurt at the **boundaries**: with the database, between modules, with external services that fail. This episode collects the patterns that turn up most often at those boundaries. Most come from later books: Fowler's *Patterns of Enterprise Application Architecture* (2002), Evans's *Domain-Driven Design* (2003), Nygard's *Release It!* (2007).

## Decision flow

[![Decision flowchart beyond GoF. Starting from "the pain is at the application boundary", ask seven questions in order. The publisher should not know who listens: Event Bus. Queries scattered through business logic: Repository. Several writes must succeed or fail together: Unit of Work. Rules to combine and reuse: Specification. None checks everywhere: Null Object. A failing external service drags its callers down: Retry plus Circuit Breaker. Every request passes the same cross-cutting steps: a middleware pipeline. Otherwise go back to episodes 2 to 4.](assets/columns/dp-atlas/flow-beyond.en.svg)](assets/columns/dp-atlas/flow-beyond.en.svg)

## Event Bus / Publish–Subscribe

[![Event Bus class diagram. OrderService depends only on EventBus and calls publish(topic, event). EventBus keeps zero or more handlers per topic by aggregation. send_receipt and reserve_stock are handlers registered through subscribe; the publisher never references them.](assets/columns/dp-atlas/event-bus.svg)](assets/columns/dp-atlas/event-bus.svg)

- **Intent**: publishers and subscribers know only the bus and a topic, never each other.
- **Use when**: after an order is placed, send a receipt, reserve stock, add loyalty points and notify shipping; these belong to different modules and the ordering module should not import them. Plugin systems. In a game, achievements, sound and UI all reacting to the same "enemy died" event.
- **Smell it cures**: a core module imports a pile of modules it has no business knowing about, just to notify them, creating circular dependencies.
- **The minimal implementation is a function and a dict**, which is the point this series keeps making:

```python
from collections import defaultdict

_handlers = defaultdict(list)          # topic -> [fn, ...]

def subscribe(topic, fn):
    _handlers[topic].append(fn)

def publish(topic, event):
    for fn in list(_handlers[topic]):  # a copy: a handler may unsubscribe mid-loop
        fn(event)
```

  Inside one process these ten lines are usually enough. You do not need an `EventBus` class, an `Event` base class and an `IHandler` interface first. I have gone both ways: I used to write an EventBus class whenever "when this happens, tell a few places" came up, and later switched to one dict and one function, a story told in [The best implementation is not the most perfect one](post:tradeoff-not-perfection); when ACA's four screen sections had to notify each other, I wrote my own event bus, and the caveats I listed a year later are in [How four sections learn that one of them changed](post:col-aca-2-fsm-bus).
- **When not to**: there is one fixed receiver (call it); or the flow has a strict order and needs a return value (that is a function call, not an event).
- **Costs**:
  - **"Who is listening?" gets hard to answer.** Control flow disappears from the code, leaving only a topic string. Use constants or an enum for topics and typed data (`dataclass`) for events, so at least search can find them.
  - **One handler raising stops the rest.** The ten lines above ignore this; in real use, wrap each call in `try/except` and log.
  - **A synchronous bus makes the publisher wait.** A slow handler means a slow publisher.
  - **Events vanish if the process dies.** Crossing processes without losing anything is the territory of message queues (Kafka, RabbitMQ and the like), plus consistency problems such as "the database write succeeded but the event was never sent", which this pattern cannot solve on its own.
- **Versus Observer**: an observer registers directly with **a particular subject object** and knows what it observes; an Event Bus adds a bus in the middle, and the two sides share only a topic name. The [look-alike patterns](post:col-dpa-6-lookalikes) episode has the full comparison.

## Repository and Unit of Work

These two almost always appear together, so they share one diagram.

[![Repository and Unit of Work class diagram. PlaceOrder uses a UnitOfWork as a context manager. The UnitOfWork owns, by composition, the session and the products and orders repositories built on it, and decides commit or rollback on exit. ProductRepository is an interface implemented by SqlProductRepo and by FakeProductRepo, an in-memory version for tests.](assets/columns/dp-atlas/repository-uow.svg)](assets/columns/dp-atlas/repository-uow.svg)

### Repository

- **Intent**: access domain objects through a collection-like interface (`get(id)`, `add(obj)`, `list(...)`), hiding how the database is queried.
- **Use when**: business logic must be testable without a database (swap in the diagram's `FakeProductRepo`, which is just a dict underneath); queries for one domain object are scattered over ten places and you want them in one, named in business terms (`orders.overdue()` rather than a block of SQL).
- **Smell it cures**: SQL or ORM queries scattered through business logic; testing a pricing rule requires setting up a database.
- **When not to**: the application is CRUD over tables, with no business logic worth protecting. Another common anti-pattern is the "generic repository": a `Repository[T]` wrapped around the ORM that forwards every method unchanged. It hides nothing and only adds a layer.
- **Versus DAO**: a DAO (Data Access Object) is usually per **table**, with methods close to SQL; a Repository is per **domain object** (what DDD calls an aggregate: a group of objects that must stay consistent together, unrelated to the UML aggregation diamond), with an interface like a collection.

### Unit of Work

- **Intent**: track every change made during one business operation and commit them **once**; on failure, none of them count.
- **Use when**: placing an order must reserve stock, create the order and record the payment, all succeeding or failing together (the e-commerce order example in my notes, the Palace, does exactly this: it rolls back when stock is insufficient. The Palace is a set of Python exercises I wrote while learning patterns; see the [overview episode](post:col-dpa-1-map)).
- **Smell it cures**: each repository commits on its own, so a failure halfway leaves half the data written; or the start and end of a transaction are scattered across several functions and nobody can say where the boundary is.
- **When not to**: your ORM already is a Unit of Work. SQLAlchemy's `Session` tracks changes to objects and writes them together on flush/commit, and its documentation describes this as a unit of work; for EF Core's `DbContext`, the official documentation says outright that it combines the Unit of Work and Repository patterns. In a small project, just use the session's transaction.
- **Why `with`**: when I wrote these notes I ended them with a question I could not answer: why build this mechanism with `with` specifically, when other control flow would do? The answer now: other control flow would do; `try/except/finally` achieves the same. The value of `with` is that **you cannot forget it**. A transaction boundary has three paths (normal exit, an exception, an early `return`) and each must commit or roll back correctly. With hand-written `try/finally`, every call site has to get that right; as a context manager, the guarantee is written once. My example then looked redundant because its `InMemoryDB` has no notion of uncommitted changes (`commit()` just appends a marker); the value shows up once rollback exists, as in the e-commerce example.
- **Two commit styles**: the version in my notes commits automatically when no exception occurs (SQLAlchemy's `with Session.begin():` works the same way). The other style, used by Percival and Gregory in *Architecture Patterns with Python*, always rolls back in `__exit__` and **requires an explicit `uow.commit()`** to write anything. It is safe by default: forgetting to commit just means nothing is written, rather than writing something you did not intend to commit. Both are reasonable; pick one as a team and write it down.

## Specification

[![Specification class diagram. Specification is an interface with is_satisfied_by(x) and the combinators and_, or_ and not_. InStock and PriceBelow are leaf specifications. AndSpec implements Specification and owns two child specifications by composition, so rules combine into a tree.](assets/columns/dp-atlas/specification.svg)](assets/columns/dp-atlas/specification.svg)

- **Intent**: wrap a business rule ("in stock", "price under 100", "VIP customer") in a combinable object that answers "does this thing satisfy it?".
- **Origin**: Eric Evans and Martin Fowler's paper *Specifications*, also in Evans's *Domain-Driven Design*. Structurally it is a Composite; semantically, a small Interpreter.
- **Use when**: one rule is needed in three places (filtering a list, validating input, building a query); users combine conditions themselves (advanced search, alert rules).
- **Smell it cures**: conditions like `if p.stock > 0 and p.price < 100 and not p.discontinued` written out separately in several places; changing the rule means searching the whole project, and one copy always gets missed.
- **When not to**: the rule is used once. In Python a predicate function is a specification; if you want `&`, `|` and `~`, it takes a dozen lines:

```python
class Spec:
    def __init__(self, pred): self.pred = pred
    def __call__(self, x): return self.pred(x)
    def __and__(self, other): return Spec(lambda x: self(x) and other(x))
    def __or__(self, other): return Spec(lambda x: self(x) or other(x))
    def __invert__(self): return Spec(lambda x: not self(x))

in_stock = Spec(lambda p: p.stock > 0)
cheap = Spec(lambda p: p.price < 100)
picks = [p for p in products if (in_stock & cheap)(p)]
```

- **When it really earns its keep**: when the same specification can **both be checked in memory and be turned into a database query**. Each specification class then gains a `to_query()`. If your ORM's query expressions are already composable (SQLAlchemy conditions combine with `and_()` and `or_()`), you often need no extra layer.

## Null Object

[![Null Object class diagram. Client calls speak on whatever Animal the factory returns. Dog and NullAnimal both implement Animal. When nothing matches, the factory returns a NullAnimal whose speak does nothing instead of None, so the client needs no None check.](assets/columns/dp-atlas/null-object.svg)](assets/columns/dp-atlas/null-object.svg)

- **Intent**: replace `None` with a do-nothing object that has the full interface, so callers need not check everywhere.
- **Origin**: Bobby Woolf, in *Pattern Languages of Program Design 3* (1998). The Palace's Course 4 `NullObjectPattern.py` returns a `NullAnimal` when no animal matches.
- **It is in the standard library**: `contextlib.nullcontext()` (a context manager that does nothing, so code that sometimes needs a lock and sometimes not can be written one way); `logging.NullHandler` (libraries attach it by default so their messages are quietly dropped when the user has not configured logging).
- **Smell it cures**: checks like `if logger is not None: logger.info(...)` at every call site.
- **When not to**: absence is itself an error that must be handled. A missing user should produce a 404, not a pretend user who does nothing. A Null Object hides that kind of error, so it surfaces far away as strange behaviour. Use an `Optional` type with one explicit check, or raise.

## Retry and Circuit Breaker

Retries handle **transient** failure (the network hiccups); a circuit breaker handles **sustained** failure (the other side is down). It stops you from hammering a service that is already down and dragging both of you under.

[![UML state machine diagram of a circuit breaker. The initial state is Closed. In Closed, a failure while the count is below the threshold N increments the count and a success resets it; a failure that brings the count to N moves to Open and sets open_until to now plus T. In Open every call is rejected; after time T it moves to HalfOpen. In HalfOpen a success returns to Closed and resets the count, and a failure returns to Open.](assets/columns/dp-atlas/circuit-breaker.svg)](assets/columns/dp-atlas/circuit-breaker.svg)

This is a **UML state machine diagram**, with notation different from a class diagram. The filled circle is the initial state; rounded boxes are states, and the lower part of a box lists **internal transitions** (which do not leave the state); the text on an arrow is "event [guard] / effect". `failure [fails+1≥N] / open_until=now+T` reads "on a failure that brings the count to N, set the time at which to try again"; `after(T)` is a UML time event.

- **Intent**: Retry: automatically try again on transient errors. Circuit Breaker: after repeated failures, refuse calls outright for a while, then let one trial through, and recover only if it succeeds.
- **Origin**: the circuit breaker was popularised by Michael Nygard's *Release It!* (2007); for backoff with jitter see "Exponential Backoff and Jitter" on the AWS Architecture Blog (Marc Brooker, 2015).
- **Use when**: anywhere you call an external service: a database, a third-party API, another microservice, an LLM service.
- **Smell it cures**: the other side goes down and all your threads hang waiting for timeouts, taking the whole system down with it; or the other side has just recovered and is knocked over again by every client retrying at once.
- **Rules for retrying**:
  - **Only retry idempotent operations.** Retrying "charge the card" three times may charge three times.
  - **Exponential backoff with jitter.** If every client retries on the same schedule, they all hit back at the same instant.
  - **Cap the attempts and the total time, and retry at one layer only.** With three service layers each making at most 3 attempts, the bottom one can be hit up to 3×3×3 = 27 times.
- **The implementation in my notes**: the `resilient` decorator in the Palace's Course 6 puts three things in one decorator: breaker state in a dict held by the closure, a failure count, and exponential backoff. It has no explicit HalfOpen, but look closely and **it does have one**: when the open period ends the count is not reset, so if the next call fails the count reaches the threshold at once and the circuit reopens immediately; if it succeeds the count resets. That is exactly HalfOpen's "let one trial through". The difference from a standard implementation is that it does not limit how many calls pass during HalfOpen, so under multithreading many trial calls can get through at once.
- **When not to**: internal calls within one process; operations whose failure should simply be reported to the user. At the very least have a **timeout**: no retry or breaker can save a call that never times out.
- **Order of combination**: the [look-alike patterns](post:col-dpa-6-lookalikes) episode discusses which of Retry and Circuit Breaker should wrap the other.

## Middleware pipeline

- **Intent**: every request passes through the same series of layers (logging, authentication, compression, error handling); each layer can act before and after calling the next, or answer directly without calling it.
- **Structure**: each layer "takes the next layer and returns a wrapped handler". That is the [structural](post:col-dpa-3-structural) episode's Decorator applied to functions, so there is no separate class diagram here. The Palace's Course 6 has an exercise combining Saga with a chain of responsibility, and it is a hand-written onion (`saga_core` is the innermost layer that does the actual work; what a Saga is comes in the combinations section of the [look-alike patterns](post:col-dpa-6-lookalikes) episode):

```python
onion = logger_middleware(auth_middleware(saga_core))
# in: Logger → Auth → Saga; out: Saga → Auth → Logger
```

- **Where you see it**: ASGI/WSGI middleware, Django's `MIDDLEWARE` setting, Express, the ASP.NET Core request pipeline.
- **Smell it cures**: every request handler starts with the same copied block: check the token, log, time it.
- **When not to**: only one or two endpoints need that logic (use a function decorator). And **order is meaning**: put authentication before logging and rejected requests are never logged.
- **Versus Chain of Responsibility**: the GoF chain is "stop once someone handles it"; middleware is "every layer handles, then passes on". The [look-alike patterns](post:col-dpa-6-lookalikes) episode compares the two with Decorator.

## Summary of this episode

| Pattern | In one line | Minimal viable form | Usual source |
|:--|:--|:--|:--|
| Event Bus | The two sides share only a topic name | A function + a dict | Many frameworks |
| Repository | Access domain objects like a collection | One query module | Fowler, PoEAA |
| Unit of Work | One business operation, one commit | The ORM session | Fowler, PoEAA |
| Specification | Combinable business rules | Predicate functions | Evans & Fowler |
| Null Object | A do-nothing stand-in | `nullcontext`, `NullHandler` | Woolf, PLoPD 3 |
| Retry + Circuit Breaker | Retry transient failures, cut off sustained ones | A timeout + capped retries | Nygard, *Release It!* |
| Middleware | Each layer wraps the next | A function decorator | Web frameworks |

The final episode handles two things a lookup cannot: telling look-alike patterns apart, and when to combine two patterns.

**References**: Martin Fowler, *Patterns of Enterprise Application Architecture* (2002); Eric Evans, *Domain-Driven Design* (2003); Eric Evans and Martin Fowler, *Specifications*; Harry Percival and Bob Gregory, *Architecture Patterns with Python* (O'Reilly, 2020); Michael Nygard, *Release It!* (2007; 2nd ed. 2018); Marc Brooker, "Exponential Backoff and Jitter" (AWS Architecture Blog, 2015); the SQLAlchemy and EF Core documentation.
