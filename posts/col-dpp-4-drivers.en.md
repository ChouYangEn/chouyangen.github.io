After learning design patterns, many people go through a stage of believing that code with patterns in it is good code. In this episode I want to make the opposite point clearly: **when the architecture is simple, functions are enough. One function and one dictionary make an event bus.**

This is not an argument against patterns. The [first episode](post:col-dpp-1-three-levels) said a pattern is an idea, not a class diagram. This episode is about what the lightest implementation of that idea looks like, what it lacks, and when the missing parts actually need adding.

## Three ways to decide "what runs next"

A large part of a program's structure answers "which code executes next, and who decides". There are three common answers:

| | Who decides what runs next | How new behaviour is added | Where a reader goes for the answer |
|:--|:--|:--|:--|
| Event-driven | Something happened, and those who care each react | Subscribe one more handler | Search for who subscribed to the event |
| Data-driven | A table or a config; the code merely follows it | Add a row to the table | Look at the table |
| Function-driven | The caller passes in "what to do" as a value | Pass a different function | Look at the call site |

The terms first, because these three are not equally standardised:

- "Event-driven" is common usage, from a callback inside one process up to messages between services; in every case it means "the emitter does not know who will handle it".
- "Data-driven" here means **behaviour determined by data** (rule tables, transition tables, config files). It is not the same thing as data-oriented design, which is about laying out memory to suit CPU caches and is a performance topic.
- "Function-driven" is not a fixed textbook term. I use it to mean "functions as the unit of composition": passing behaviour as arguments, joining small functions into larger ones. It borrows techniques from functional programming without requiring pure functions or immutable data.

The three can be mixed, and real systems nearly always mix them. They are treated separately because each replaces its own batch of pattern classes.

[![Three ways to decide what runs next: the difference is who decides](assets/posts/col-dpp-4-drivers/ink-three-drivers.en.svg)](assets/posts/col-dpp-4-drivers/ink-three-drivers.en.svg)

## Event-driven: a function plus a dictionary

```python
from collections import defaultdict

_handlers = defaultdict(list)

def on(event, handler):
    _handlers[event].append(handler)
    return lambda: _handlers[event].remove(handler)   # returns a function that unsubscribes

def emit(event, **payload):
    for handler in list(_handlers[event]):            # copy: a handler may unsubscribe
        handler(**payload)
```

```python
off = on("order.paid", lambda order_id, amount: print("receipt", order_id, amount))
on("order.paid", lambda order_id, amount: print("stock", order_id))

emit("order.paid", order_id=7, amount=180)   # receipt 7 180 / stock 7
off()
emit("order.paid", order_id=8, amount=20)    # stock 8
```

Eight lines, not counting blanks. The emitter does not know who is listening, and one more reaction is one more call to `on`. What Observer and Event Bus are meant to give, it gives.

This is not a privilege of Python. C++:

```cpp
using Handler = std::function<void(const std::string&)>;
std::unordered_map<std::string, std::vector<Handler>> handlers;

void on(const std::string& event, Handler h) { handlers[event].push_back(std::move(h)); }

void emit(const std::string& event, const std::string& payload) {
    auto it = handlers.find(event);
    if (it == handlers.end()) return;
    auto snapshot = it->second;                 // calling on() inside a handler cannot invalidate iterators
    for (auto& h : snapshot) h(payload);
}
```

C#:

```csharp
var handlers = new Dictionary<string, List<Action<string>>>();

void On(string evt, Action<string> h)
{
    if (!handlers.TryGetValue(evt, out var list))
        handlers[evt] = list = new List<Action<string>>();
    list.Add(h);
}

void Emit(string evt, string payload)
{
    if (handlers.TryGetValue(evt, out var list))
        foreach (var h in list.ToArray())
            h(payload);
}
```

All three are the same structure: a table from "name" to "a list of functions", plus two functions.

### What it lacks

Listed honestly, because "enough" means "I know what is missing and do not need it now":

| Missing | Consequence | When it really hurts | How to add it |
|:--|:--|:--|:--|
| Checking of event names | `"order.payed"` is a typo with no error; simply nobody receives it | More than a dozen or so events, or across modules | Constants or an enum; one step further, one type per event |
| Typed payloads | A handler's parameters do not match, discovered at run time | The event's fields evolve | Make events dataclasses / records / structs |
| Error isolation | One handler raises, the rest never run, and the exception returns to the emitter | Handlers belong to different owners | Try each, log, continue; first decide whether that is what you want |
| Ordering guarantees | Runs in subscription order, which depends on import order | One handler depends on another running first | Those two are not independent; merge them |
| Lifetime | Subscribed things cannot die, or the bus holds something already dead | Subscribers shorter-lived than the bus | The whole [previous episode](post:col-dpp-3-lifetime) |
| Re-entrancy | A handler calls `emit`, giving nesting or even an infinite loop | Events trigger one another | Queue them: enqueue, and emit after the current round |
| Async and cross-process | Everything runs synchronously on one call stack | Handling is slow, or must cross machines | Only now is a message queue needed, and that is a different class of engineering |
| Discoverability | "What happens after payment" cannot be read from the `emit` line | Always, a little | Write the subscriptions in one place |

The last row is the price of event-driven design itself, not a defect of this simple version, and no framework however heavy makes it go away.

### My notes walked the same road

The 11 files of lesson five in DesignPatternPalace are one Observer accumulating features, in the order of the numbers in the file names:

1. `ObserverPattern1 - ManuallyCheckStatus.py`: the observer starts a thread and asks the subject every second "has it changed".
2. `ObserverPattern2 - SmartUnregistry.py`, `ObserverPattern2 - RxPyStyle.py`: the subject notifies; in the latter the observers are no longer classes but a `List[Callable]`.
3. `ObserverPattern3 - NotificationManager1` to `3.py`: the subscriptions move off the subject into a separate manager.
4. `ObserverPattern4 - ObserverDecorator1` to `3.py`: declared with `@observable` and `@observer` decorators.
5. `ObserverPattern5 - ObserverDecorator4_1`, `4_2.py`: a `.when(…).do(…).debounce(…)` DSL, debouncing internally with `threading.Timer`, 152 lines.

`RxPyStyle` in step 2 is forty-odd lines and the same kind of thing as the function plus dictionary above: a list of callables, lacking only the table that routes by event name. The hundred extra lines of step 5 buy conditional filtering and debouncing.

Treating that progression as learning is right: you have to walk it once to know what each layer buys. Treating it as a template gets it backwards. Step 5 is not "the better version" of step 2. It is the version for "when conditions and debouncing are needed". Without that need, step 2 is the correct answer, and every line of it is readable.

## Function-driven: behaviour as a value

### Strategy shrinks to a function

The Strategy in the notes (`pack/Course 1/BehavioralPatterns - StrategyPattern.py`) is three classes: `PayByCreditCard` and `PayByPayPal`, each with a `pay(amount)`, and a `PaymentContext` that holds a strategy and calls it. That is the textbook shape.

When each strategy has one method and no state of its own, "an object with exactly one method" is a function:

```python
def by_weight(order): return 60 + 10 * order["kg"]
def flat(order):      return 80

def free_over(limit, otherwise):
    return lambda order: 0 if order["total"] >= limit else otherwise(order)

SHIPPING = {"weight": by_weight, "flat": flat, "promo": free_over(1000, flat)}

def shipping_fee(order, plan):
    return SHIPPING[plan](order)
```

`free_over(1000, flat)` is a configured strategy that wraps another strategy. As a class, that is a constructor, two fields and a hint of Decorator; as a closure it is one line. The Context class is gone, because its only job was "hold and call", and that is a parameter.

**When to go back to a class:**

- The strategy has more than one operation (both `validate` and `execute`), and they must be swapped together.
- The strategy has configuration that needs to be inspected, serialised or shown on screen. The `limit` inside a closure is invisible from outside.
- The strategy needs an identity: to log "which one was used", to compare whether two are the same.
- The strategy has its own lifetime (a connection to open, something to release).

With none of the four, a class is just ceremony wrapped around a function.

### A few others that shrink

| Pattern | What the class version does | The function version | When it will not shrink |
|:--|:--|:--|:--|
| Command | Wraps a request as an object, to run later | A closure, or `functools.partial(fn, args)` | Undo: then `execute` and `undo` come as a pair, with stored state |
| Template Method | The parent defines the skeleton, subclasses fill in steps | One function, with the steps passed in as parameters | Many steps sharing state, where passing them becomes a long list |
| Decorator | Wraps an object of the same interface, adding behaviour | Takes a function, returns a function | The wrapped thing has many methods, each needing forwarding |
| Factory | Hides construction | A function returning an object; a class itself can be passed as a factory | Producing a whole family of matching objects at once (Abstract Factory) |
| Iterator | An object that remembers where it is | A generator (`yield`) | Almost never; the language has it built in |

The last row is another point: **some patterns have been absorbed by the language.** Python's `for` and generators, `with`, decorator syntax; C#'s `foreach` and `yield return`, `using`, `event`, LINQ; C++'s range `for`, RAII, `std::function`. Hand-writing pattern classes in those places redoes what the language already did.

### Composing functions

```python
from functools import reduce

def pipeline(*steps):
    return lambda value: reduce(lambda acc, f: f(acc), steps, value)

slugify = pipeline(str.strip, str.lower, lambda s: s.replace(" ", "-"))
slugify("  Design Pattern  ")    # 'design-pattern'
```

This is the smallest shape of Chain of Responsibility and of Pipes and Filters: each step knows only its own input and output. Its limits are equally clear: each step has to be "one value in, one value out", and once a step needs to stop early, branch or handle errors, this `reduce` is not enough. Switching at that point is cheap, because each step was an independent function all along.

## Data-driven: putting the decision in a table

### State shrinks to a table

`pack/Course 6/State Pattern + FSM/fsm1.py` in the notes is the standard form of the State pattern: an abstract `State`, `IdleState` and `RunningState` each implementing `handle(context, action)`, and a `Context` holding the current state, 61 lines. The machine it describes: idle goes to running on `go`, running goes back to idle on `stop`, other actions are ignored.

The same machine:

```python
TRANSITIONS = {
    ("idle",    "go"):   "running",
    ("running", "stop"): "idle",
}

def step(state, action):
    return TRANSITIONS.get((state, action), state)   # an action not in the table: stay in the same state
```

Beyond being short, a table gives two things the class version struggles to.

First, **it can be checked.** Whether some (state, action) pair is undefined can be computed:

```python
states  = {s for s, _ in TRANSITIONS} | set(TRANSITIONS.values())
actions = {a for _, a in TRANSITIONS}
missing = [(s, a) for s in sorted(states) for a in sorted(actions)
           if (s, a) not in TRANSITIONS]
# [('idle', 'stop'), ('running', 'go')]
```

In the class version, the answer to "what happens on stop while idle" is scattered across each class's `else` branch, and you have to read all of them to know whether one was missed.

Second, **other things can read it**: draw the state diagram, generate documentation, let a test enumerate every transition. Data can be processed by programs; code is not easy to.

To do something on a transition, add a slot to the table:

```python
TRANSITIONS = {
    ("idle",    "go"):   ("running", lambda: print("starting")),
    ("running", "stop"): ("idle",    lambda: print("stopping")),
}

def step(state, action):
    nxt, effect = TRANSITIONS.get((state, action), (state, None))
    if effect:
        effect()
    return nxt
```

**When to go back to State classes:** `fsm2.py` in the same folder is the answer. It is a state machine for a game character; each state has three hooks, `on_enter`, `on_update` and `on_exit`; `on_update` runs every frame and contains patrolling, chasing and so on, each with its own logic, reading and writing data on the character; 178 lines. Here each state is a large block of **behaviour**, not a name. Squeezed into a table, each cell would be three functions that then need shared state, and you would have reinvented classes with dictionaries.

The test: **if states differ mainly in "where to go next", use a table; if mainly in "what to do while in this state", use classes.**

### A rule table

```python
RULES = [
    {"field": "age",     "op": "ge", "value": 18,           "error": "under age"},
    {"field": "country", "op": "in", "value": {"TW", "JP"}, "error": "unsupported region"},
]

OPS = {
    "ge": lambda a, b: a >= b,
    "in": lambda a, b: a in b,
}

def validate(record, rules=RULES):
    return [r["error"] for r in rules
            if not OPS[r["op"]](record[r["field"]], r["value"])]
```

Adding a rule changes no code; rules can live in a config file and be listed for non-engineers. `validate` is a tiny interpreter and `RULES` is its program.

That sentence is both the selling point of data-driven design and its warning:

- **Errors move house.** A mistyped `"op": "gte"` used to be a syntax or type error; now it is a `KeyError` when execution reaches that rule. A data-driven design must validate the whole table at load time, or it has thrown away compile-time checking.
- **Tables grow into languages.** First an `"and"`, then nested conditions, then someone wants variables. Each step is reasonable, and the end of the road is a programming language with no documentation and no debugger that only you understand. The phenomenon has a name: the inner-platform effect. When a rule table starts needing control flow, stop: these rules are really code, so write them as functions.
- **Whoever can change the table can change the behaviour.** If the table is loaded from outside, it is input, and must be treated as untrusted.

## Start with the lightest; let something push you to upgrade

The above, gathered into one table:

| What needs solving | The lightest approach | The signal to upgrade | Upgrade to |
|:--|:--|:--|:--|
| Replaceable behaviour | A function as a parameter | Several operations swapped together; identity, configuration or lifetime needed | Strategy class |
| Dispatch by kind | Dictionary lookup | Each kind has several related behaviours | Polymorphism |
| Notifying unspecified parties | Function plus dictionary | A row of the "what it lacks" table starts to hurt | Add only that row; a message queue only across processes |
| State transitions | Transition table | Each state has a large block of its own behaviour | State classes |
| An action to run later | Closure | Undo, durable queuing, retries | Command class |
| Adjustable rules | Rule table | The table starts needing control flow | Write it back as code |
| A series of processing steps | Function composition | Early exit, branching, per-step error handling | Chain of Responsibility / middleware |

Read the table left to right. **The reason to upgrade is that the signal has appeared, not that "it might be needed later".** Upgrading from a function to a class is cheap: the call site usually changes by one line, because to the caller both are "something callable". The other way round, dismantling a class hierarchy nobody needed back into functions first requires persuading everyone who already depends on it.

The cheap direction is from simple to complex. So start simple.

[![Start with the lightest; let a signal push the upgrade (not "we might need it")](assets/posts/col-dpp-4-drivers/ink-upgrade-ladder.en.svg)](assets/posts/col-dpp-4-drivers/ink-upgrade-ladder.en.svg)

## When not to use a pattern

- **There is one implementation and no second in sight.** The abstraction guards against a change that has not happened.
- **What varies is data, not behaviour.** Whether a discount is 0.9 or 0.85 needs no Strategy; it needs a number.
- **The language has it built in.** See above.
- **Afterwards the flow has gone from "readable" to "you have to run it to find out", and you got nothing in return.** The cost of indirection is paid by every reader, every time.
- **The people on the team who will maintain it cannot read it.** This is not about pandering. An ingenious design nobody dares change has failed at level three (not breaking the team). The next episode goes into this.
- **You are using it because you just learned it.** This one is the hardest to notice in yourself.

Conversely, these cases justify a full pattern from the start, without growing it from a function: an extension point exposed to outsiders (plugins, SDKs, where changing the interface is expensive), a shape the framework already prescribes (follow the framework), and a problem whose structure simply is that pattern (a compiler's syntax tree with Visitor, a UI component tree with Composite).

## Limits

- Every snippet in this episode was actually run: Python 3.13, g++ 13 (C++17), .NET 8. All are minimal, single-threaded, synchronous versions.
- I measured the performance of none of these approaches, so there is no claim such as "dictionary dispatch is faster or slower than a virtual call". At the scale of the great majority of applications, that is not a reason to choose.
- "Function-driven" is a word I use for organising the material, not an established term.
- The line counts for the notes (61, 152, 178) are raw line counts of the files, including blank lines, comments and demo code.

## What a senior engineer would ask

**Isn't a function plus a dictionary just Observer? What exactly are you against?**
It is Observer, and that is the point. What I am against is equating "use Observer" with "write two abstract classes, Subject and Observer, plus a manager". The first is a design decision; the second is one implementation of it, and usually not the lightest.

**Won't strings as event names turn into a mess?**
They will, past a certain size. The first step is to gather the names into constants or an enum, so a typo becomes a name-not-found error. The next is one type per event, with the type as the subscription key, which brings checking of the payload fields along. Neither step requires replacing the dictionary.

**How do you test the function version?**
More easily than the class version. A strategy is a function; call it. Where a strategy is used, pass in a fake function. A transition table can be enumerated. The only nuisance with the event bus is that it is module-level global state that must be cleared between tests, or else the dictionary gets wrapped in an object each test can create afresh. The latter is usually the first "upgrade" worth making, and the reason is testing.

**State captured in a closure is invisible. Doesn't that make debugging harder?**
It is a real cost. A `free_over(1000, flat)` prints as `<function <lambda> at 0x…>`, with no sign of what `limit` is. That is the "strategy needs to be inspected" upgrade signal above. Until then, giving factory functions good names and using fewer anonymous functions goes a long way.

**Data-driven sounds good. Why not put everything in config?**
Because config is not type-checked, usually has no tests, and the people editing it do not necessarily know the consequences. Moving behaviour into data hands the power to change it to more people while removing the safety net. It is only worth it where that power really should be handed over.

## Next

This episode was about "it can be lighter". But the problem in practice is often the reverse: things are already too heavy, or unevenly so, or only the author can read them. The [last episode](post:col-dpp-5-practice) covers the ways patterns actually go wrong in a team, and how to bring those problems out in code review.
