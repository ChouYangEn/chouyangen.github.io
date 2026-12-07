The first five episodes went through patterns one at a time. This one handles the genuinely hard part: **how to choose when two patterns both seem to fit**, and **when to combine two of them**.

There is one rule for telling look-alikes apart: **look at the intent, not the class diagram**. Decorator and Proxy have nearly identical class diagrams; so do Strategy and State. The class diagram tells you how objects are connected; the intent tells you why. Each group below starts with **one question that cuts it cleanly**, followed by a comparison table.

## Strategy, State, Command, Template Method

All four deal with "a piece of behaviour that varies".

[![Flowchart for telling them apart. Starting from "a piece of behaviour varies": if subclasses override some steps to vary it, it is Template Method; if the held object stands for one request to queue, log or undo, it is Command; if the object swaps its own behaviour according to its current state, it is State; otherwise the caller picks and injects it, which is Strategy.](assets/columns/dp-atlas/flow-vs-behavior.en.svg)](assets/columns/dp-atlas/flow-vs-behavior.en.svg)

**The question that cuts it: who decides to swap, and when?**

| | Strategy | State | Command | Template Method |
|:--|:--|:--|:--|:--|
| What varies | An algorithm (how) | The whole set of behaviour (which state now) | A request (what to do) | Some steps of a procedure |
| Who swaps it | The **outside** caller | **The object itself** (state transitions) | Whoever creates the command | Whoever writes the subclass |
| When | At creation, or occasionally | Any time during execution | A new command per request | Compile time (which subclass) |
| Mechanism | Composition | Composition | Composition | **Inheritance** |
| Do they know each other? | No: strategies know nothing of each other | Yes: a state must know which state comes next | No | — |
| Stored? | No | No | **Yes**: queued, logged, undone | No |

The two details most often probed:

- **Strategy and State have the same class diagram**; the difference is that state objects know each other. `IdleState.handle()` contains `ctx.transition_to(RunningState())`; a strategy never says "switch to another strategy". If your "strategy" starts deciding which strategy comes next, it has become a State.
- **Command and Strategy both wrap behaviour in an object**. The difference is that a Command wraps "**one** thing to do", carrying its receiver and arguments, so it can be deferred, queued and replayed; a Strategy wraps "**how** to do it" and is reused across many calls.

## Decorator, Proxy, Adapter, Facade

All four are "one object wrapping something else".

[![Flowchart for telling them apart. Starting from "an object wraps something else": if it wraps a whole subsystem, it is Facade; if its outward interface differs from the wrapped object's, it is Adapter; if the point is to control access (when to create, whether it may be used, whether to call at all), it is Proxy; if the point is to add behaviour in layers whose order the assembler picks, it is Decorator; otherwise it is plain delegation.](assets/columns/dp-atlas/flow-vs-wrapper.en.svg)](assets/columns/dp-atlas/flow-vs-wrapper.en.svg)

**The question that cuts it: after wrapping, has the outward interface changed, and why wrap at all?**

| | Adapter | Facade | Proxy | Decorator |
|:--|:--|:--|:--|:--|
| Outward interface | **Converted** to what the caller wants | **New** and simpler | **Same** | **Same** |
| Wraps | One object | A whole subsystem | One object | One object, stackable |
| Purpose | Connect what does not fit | Make the awkward easy | Control access | Add behaviour |
| Who creates the wrapped object | Passed in | The Facade or the outside | Often the Proxy itself (lazily) | Passed in |
| Does the caller know about the wrapper? | Yes (the converted interface is what it wants) | Yes | Usually not | The assembler does; the user need not |
| Typical example | A third-party SDK turned into your own interface | `Computer.start()` | ORM lazy loading, an RPC stub | Java I/O streams, a Python timing decorator |

Extending to Bridge: Bridge's diagram is also "an abstraction holding an implementation", but it is **designed up front** so two dimensions can vary independently; Adapter is **retrofitted** to connect something that already exists.

## Factory Method, Abstract Factory, Builder (plus Simple Factory and Prototype)

**The question that cuts it: how many things are produced at once, in how many steps, and who holds the decision?**

| | Simple Factory | Factory Method | Abstract Factory | Builder | Prototype |
|:--|:--|:--|:--|:--|:--|
| Produces at once | One | One | **A set** of related things | One **complex** thing | One (a copy) |
| Steps | One | One | One per product | **Several**, then `build()` | One (copy) |
| Decision held by | A branch in one function | **A subclass** | **Which factory object** | The Director's or caller's call order | **Which sample** |
| Adding a new kind | Edit that function | Add a subclass | New family easy, new product kind hard | Add a builder | Add a sample |
| Lightweight Python form | A dict | Pass the class in | A module, or a dataclass of constructors | `dataclass` + keyword arguments | `copy`, `dataclasses.replace` |

Common combinations: each method of an Abstract Factory is itself often implemented with Factory Method or Prototype (the GoF book does exactly this); a Builder can use an Abstract Factory to produce the parts it assembles.

## Observer, Mediator, Event Bus

All three deal with "something happened to one object and others need to know".

**The question that cuts it: who knows whom, and where do the coordination rules live?**

| | Observer | Mediator | Event Bus |
|:--|:--|:--|:--|
| Who knows whom | Observers know the subject (they register with it); the subject knows only the observer interface | Each colleague knows the mediator; the mediator knows **all** colleagues | Both sides know only the bus and a topic name |
| Where the rules live | Each observer decides how to react | **In the mediator**: who does what | Each subscriber decides; the bus only routes |
| Direction | One-to-many | Many-to-many becomes many-to-one | Many-to-many through an intermediary |
| Typical example | Data changes, views refresh | Linked widgets in a dialog, a chat room | Modules each doing their part after an order |
| Main risk | Forgetting to unsubscribe (leaks or dangling pointers) | The mediator becomes a god object | Cannot find who listens; lost events |

Decision order: if you need **one place that states rules like "when A changes, grey out B and clear C"**, that is a Mediator. If it is just "I changed; whoever cares can deal with it", use Observer when publisher and subscribers live in the same module and know each other, and an Event Bus across modules that should not import each other.

## Composite and Decorator

Both are **recursive composition**: a node holds something with its own interface.

**The question that cuts it: how many does it hold, and is the point to represent a whole or to add behaviour to one?**

| | Composite | Decorator |
|:--|:--|:--|
| Children held | Zero or more | **Exactly one** |
| Purpose | Represent part-whole; distribute an operation over all children and aggregate | Add responsibilities before or after forwarding |
| Resulting shape | A tree | A chain |
| Typical operation | `total_size()` sums all children | `read()` decompresses, then returns |

GoF notes that the two often appear together: a Decorator can be seen as a Composite with only one child, with a different purpose.

## Chain of Responsibility, Decorator, Middleware pipeline

All three are "a series of objects that a request passes through in order".

**The question that cuts it: does every layer act, and can it stop halfway?**

| | Chain of Responsibility (GoF) | Decorator | Middleware pipeline |
|:--|:--|:--|:--|
| Who handles the request | **One**: the first that can | **Every layer** adds a bit; the core object handles it last | **Every layer** may handle it |
| Can it stop halfway? | Yes, once handled | Normally not (one that stops is usually called a Proxy) | Yes: answer directly without calling the next |
| Return path | None | Yes: can process the return value | Yes: the other half of the onion |
| Who sets the order | Whoever builds the chain | Whoever assembles it | Configuration or registration order |
| Example | Approval tiers, exceptions travelling up | `BufferedInputStream(GZIPInputStream(...))` | Django / ASGI middleware |

Middleware is a hybrid of the two: structurally a Decorator (each layer wraps the next), yet each layer can, like a chain, decide "it stops here".

## Template Method and Facade

This pair comes last because it is the only comparison note in DesignPatternPalace (`Course 2/比較.txt`). The note concludes that Template Method defines an algorithm's skeleton in the parent class and enforces the order, with subclasses only adjusting individual steps; Facade simplifies an interface so the outside can use a complex subsystem through one simple entry point, without enforcing an order or changing the subsystem's behaviour.

Two more points sharpen the distinction:

- **They belong to different families**: Template Method is behavioural and relies on **inheritance** (subclasses fill in steps); Facade is structural and relies on **composition** (it holds the subsystem and delegates).
- **They get confused because both "gather a series of steps into one method"**. The test is **where variation comes from**: if different subclasses should replace some of the steps, it is Template Method; if the steps are always the same subsystems and you just want callers to write fewer lines, it is Facade.

## Other pairs that come up

| These two | Told apart in one line |
|:--|:--|
| Bridge vs Strategy | Same structure; Bridge's implementor side is a long-lived platform or back-end and both sides are growing hierarchies, while Strategy is one swappable algorithm |
| Mediator vs Facade | Facade is one-way and the subsystem does not know it; Mediator is two-way and colleagues actively call it |
| Memento vs Command undo | Memento stores **a state snapshot**; Command stores **the operation** and undoes it by reversing it |
| Flyweight vs Singleton vs Object Pool | Flyweight: many, shared by content, immutable; Singleton: exactly one; Pool: a batch of mutable objects you borrow and return |
| Prototype vs Abstract Factory | Both keep callers away from concrete classes; Prototype by copying a sample, Abstract Factory by swapping the factory |
| Visitor vs Strategy | Visitor picks the method by **element type** (double dispatch); Strategy just swaps one algorithm |
| Repository vs DAO | Repository is per domain object and looks like a collection; DAO is per table and looks like SQL |
| Proxy vs Adapter | Proxy keeps the interface; Adapter changes it |

## Combinations: why A + B rather than C + D

Patterns rarely appear alone. Each combination below matches a topic in DesignPatternPalace's Course 6; for each, why the two fit, and when to pick a different pair.

### Command + Memento: undo

- **Why they fit**: Command records "what was done"; Memento records "what it looked like before". The command asks its receiver for a Memento in `execute()` and hands it back in `undo()`.
- **Rather than Command's inverse operation alone**: the Palace's `Increment.undo()` undoes an addition by subtracting, which uses the least memory when operations are reversible. But "replace all text" or "delete a layer" has no cheap inverse, and there Memento is the safer choice.
- **When to flip it**: large state and very frequent operations make a snapshot per step too expensive; go back to inverse operations, or store only differences.

### Saga: Command + compensation + a coordinator

- **Why they fit**: in the Palace's `分散式 Saga 補償機制.py` (a distributed saga compensation example), each step is a command with `execute()` and `compensate()`, and a `SagaCoordinator` (the Invoker) records the successful steps and calls their compensations in reverse on failure. The term saga comes from Garcia-Molina and Salem's 1987 paper on long-lived transactions.
- **Rather than a distributed transaction (two-phase commit)**: two-phase commit across services needs every participant to lock resources before committing, and if the coordinator dies everyone waits; in architectures where each service owns its database it is usually impractical or not worth it.
- **Cost**: compensation is not rollback. "Cancel the booking and refund" is a new business action, and others may have seen the intermediate state meanwhile; compensations can fail too, so they must be retriable and idempotent.

### State + finite state machine: classes or a table

- **Why they fit**: the state machine is the model; the State pattern is an implementation. The Palace's `fsm1.py` is the textbook version, and `fsm2.py` adds `on_enter`/`on_exit`, the shape common in game engines.
- **Rather than a transition table**: when each state's behaviour is rich (different update logic, animations, input handling), one class per state reads better.
- **When to flip it**: many states, thin behaviour, transition rules that must be checked or drawn; use a `(state, event) → next state` table.

### Repository + Unit of Work

- **Why they fit**: several repositories share one Unit of Work's session, so one business operation means one commit; Repository lets business logic be tested against fakes.
- **Rather than Active Record**: Active Record (Fowler's term; Django models and Rails' ActiveRecord have this shape) lets an object `save()` itself, which is simple and direct. The cost is that business objects are tied to the database, tests need a database, and transaction boundaries across objects must be managed separately.
- **When to flip it**: for CRUD-heavy applications with thin business rules, Active Record has far fewer layers and is usually the better choice.

### Adapter + Proxy: convert first, then control

- **Why they fit**: the Palace's `Adapter + Proxy/notion.py` builds `CachingProxy(NewToOldAdapter(NewAPI()))`: convert the new API to the old interface, then add caching outside.
- **What the order means**: with the Proxy outside, cache keys and values are in the **converted** interface's terms, so the cache need not change when the underlying API is swapped. Put the Proxy inside the Adapter instead and the cache is tied to the new API's shape.
- **Note**: the `SmartAdapter` in the same folder forwards every other attribute to the wrapped object through `__getattr__`, making it an Adapter and a Proxy at once. Convenient, but an Adapter's value is exposing only the narrow interface the caller needs; forwarding everything gives up that protection.

### Decorator + Policy (Strategy): cross-cutting permission checks

- **Why they fit**: the Palace's `Decorator/notion.py` checks permissions with a `@require("delete")` decorator and hands the actual decision to a swappable `Policy` object. The decorator owns "where to check", the policy owns "how to decide", and changing the permission rules touches none of the decorated functions.
- **Rather than `if not is_admin(user)` at the top of every function**: that is precisely the smell Decorator cures.
- **Two implementation details worth raising in a code review**: `policy=Policy()` as a parameter default is created once at definition time and shared by every call (harmless while stateless; shared state once it has any); and `user` is consumed by the wrapper, so the decorated function itself cannot see who the user is.

### Retry + Circuit Breaker: which wraps which

- **Why they fit**: retries handle transient failure, the breaker handles sustained failure. With retries alone, you hammer a service that is already down; with a breaker alone, a network blip gets misread as an outage.
- **Order**: with retry outside and breaker inside, **every retry attempt passes through the breaker and is counted**; once the breaker opens, the remaining retries immediately get "circuit open" and stop reaching the downstream service (the retry logic must be configured not to retry that error). The other way round, a whole series of retries counts as one failure and the breaker takes longer to react. The Palace's `resilient` puts both in one decorator sharing one counter, which behaves much like the former.

### Composite + Visitor / Iterator: working on a tree

- **Why they fit**: Composite defines the tree, Iterator decides how to walk it, Visitor decides what to do at each node. A compiler's syntax tree is the classic case with all three.
- **Rather than writing each operation as a method on the Composite nodes**: when operations change faster than node types (see the expression problem in episode 4), Visitor pays off; otherwise put the methods on the nodes.

### Strategy + Factory: picking a strategy by name

- **Why they fit**: configuration or user input gives you a string, and strategies are objects; in between you need a "name → strategy" factory.
- **Rather than a dedicated factory class**: in Python that factory is a dict (`PAYMENTS` in episode 1). When plugins must register themselves, add to the dict with a registering decorator; the Palace's `AdapterRegistry.register` has exactly that shape.

### Abstract Factory + Singleton, or Abstract Factory + DI

- **Why they appear together**: a program usually needs only one concrete factory, and GoF itself suggests making concrete factories Singletons.
- **The better pairing today**: create one factory instance at the composition point and inject it into whoever needs it (episode 2). There is still only one factory, but the dependency is visible, and tests can swap in another family.

## The atlas's last page

Back to episode 1's question zero: would one function, one dict or one more parameter solve it? Almost every entry in these six episodes has a simpler alternative. The atlas is not for putting a pattern everywhere; it is for the day the simple approach stops coping, so you know which page to turn to and what you will pay once you get there.

**References**: Gamma et al., *Design Patterns* (1994); Martin Fowler, *Patterns of Enterprise Application Architecture* (2002) (Active Record, Repository, Unit of Work); Hector Garcia-Molina and Kenneth Salem, "Sagas" (ACM SIGMOD, 1987); Michael Nygard, *Release It!* (2nd ed., 2018).
