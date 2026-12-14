The behavioural family is the largest in GoF, with 11 patterns. They deal with three kinds of problem:

1. **How behaviour varies**: Strategy, State, Template Method.
2. **How requests travel**: Command, Chain of Responsibility.
3. **How objects talk and are traversed**: Observer, Mediator, Memento, Iterator, Visitor, Interpreter.

The most common problem with this family in Python is **using them too heavily**: the "object" in many behavioural patterns exists only to carry a piece of behaviour around, and Python's functions, closures and generators already carry behaviour around. Each entry's "when not to" gives the lightweight form.

## Decision flow

[![Behavioural decision flowchart. Starting from "the pain is in behaviour or communication", ask eleven questions in order; the first yes is the candidate. Several ways to do one thing, picked by the caller: Strategy. Behaviour follows the object's own state: State. A fixed skeleton where only some steps differ: Template Method. Turn a request into an object to queue, log or undo: Command. Pass a request along handlers without knowing who handles it: Chain of Responsibility. One object changes and an open-ended set of others must know: Observer. Objects referencing each other in a web: Mediator. Snapshot state to restore later: Memento. Walk a collection in order: Iterator. A stable type hierarchy that keeps getting new operations: Visitor. Evaluate a small language: Interpreter. Otherwise a plain method call.](assets/columns/dp-atlas/flow-behavioral.en.svg)](assets/columns/dp-atlas/flow-behavioral.en.svg)

This chart follows the three kinds of problem above, which puts Strategy, the broadest, first. The first four questions (Strategy, State, Template Method, Command) often all get a yes; "an order behaves differently in different states" answers yes to Strategy too. When that happens, use the separating chart in the [look-alike patterns](post:col-dpa-6-lookalikes) episode: it asks the narrow questions first (are steps swapped by subclassing, must it be queued or undone, does the object swap its own behaviour) and lands on Strategy last. Where the two charts disagree, that one wins.

## Strategy

[![Strategy class diagram. PaymentContext holds exactly one PaymentStrategy chosen by the caller, by aggregation, and forwards pay to it. CreditCard and PayPal implement PaymentStrategy. A note says that in Python passing a function is often enough.](assets/columns/dp-atlas/strategy.svg)](assets/columns/dp-atlas/strategy.svg)

- **Intent**: define a family of interchangeable algorithms, encapsulate each one, and let the caller decide which to use.
- **Use when**: payment methods (in my notes, the Palace, Python exercises I wrote while learning patterns, see the [overview episode](post:col-dpa-1-map); in `StrategyPattern.py`, `PaymentContext` holds a `PayByCreditCard` or a `PayByPayPal`); sorting, compression, pricing, route planning and other "one goal, several ways"; swapping in a fake implementation for tests.
- **Smell it cures**: `if method == "card": … elif method == "paypal": …`, with the branch appearing in several places and the options still growing.
- **When not to**: there is only one way, or the ways will not grow. In Python, when a strategy has a single method, pass a function: `execute(amount, pay=pay_by_card)`; to pick by name, a `{"card": pay_by_card, ...}` dict is your strategy table. A class is only worth it when a strategy needs several related methods, or state and configuration of its own.

## State

[![State class diagram. Context holds exactly one current State by aggregation and turns request into state.handle. IdleState and RunningState implement State and call context.transition_to inside handle to choose the next state.](assets/columns/dp-atlas/state.svg)](assets/columns/dp-atlas/state.svg)

- **Intent**: let an object change its behaviour when its internal state changes, so it appears to change its class.
- **Use when**: objects with explicit states and very different behaviour in each: a connection (connecting, connected, disconnected), an order (awaiting payment, paid, shipped, cancelled), a game character (idle, running, attacking), a document review flow. In the Palace's Course 6, `fsm1.py` is the textbook version (`Context.transition_to()`); `fsm2.py` is the version common in game engines, with `on_enter`/`on_update`/`on_exit` for each state.
- **Smell it cures**: every method starts with `if self.state == "idle": … elif self.state == "running": …`; adding a state means changing every method, and missing one is easy.
- **When not to**: few states with small differences in behaviour. A transition table is clearer, and shows at a glance which transitions are legal:

```python
TRANSITIONS = {("idle", "go"): "running", ("running", "stop"): "idle"}

def step(state, event):
    try:
        return TRANSITIONS[(state, event)]
    except KeyError:
        raise ValueError(f"{event} not allowed in {state}")
```

- **Note**: the State pattern and a state machine are not the same thing. A state machine is a **model** (which states, which transitions); the State pattern is **one way to implement** a state machine (one class per state). A transition table is another. With many states, or transition rules that must be checked or drawn, a table is better; when each state's behaviour is rich, the State pattern is better. The Circuit Breaker in the [beyond GoF](post:col-dpa-5-beyond) episode draws a state machine as a UML state diagram.

## Template Method

[![Template Method class diagram. The abstract class Beverage defines the template method prepare, which fixes the order of steps boil, brew, pour, add_condiments. brew and add_condiments are abstract and implemented by the sibling subclasses Coffee and Tea; boil and pour are shared.](assets/columns/dp-atlas/template-method.svg)](assets/columns/dp-atlas/template-method.svg)

- **Intent**: define an algorithm's skeleton in the parent class and leave some steps to subclasses; subclasses fill in steps but cannot change the skeleton.
- **Use when**: framework lifecycles (a test framework's `setUp` → test → `tearDown`, which is how `unittest.TestCase` works); a data import pipeline (read → validate → transform → write, where only the input format differs). "The framework calls you, you don't call the framework" is known as the Hollywood principle.
- **Smell it cures**: several classes copy one procedure and differ in two middle steps; the day the procedure gains a step, every copy must change.
- **When not to**: the varying steps are independent and can be mixed freely; that is several Strategies, and composition is more flexible than inheritance. If only one or two steps differ, pass them in as function arguments.
- **Note**: the Template Method example in my notes has `Tea` inherit from `Coffee` and override two steps. It works, but it says "tea is a kind of coffee". The cleaner shape is the one in the diagram: pull the skeleton up into an abstract `Beverage`, with `Coffee` and `Tea` as siblings. You can also offer **hooks**: steps whose default does nothing, overridden only when a subclass wants them.

## Command

[![Command class diagram. RemoteControl, the invoker, holds zero or more Commands and only calls execute or undo. LightOnCommand implements Command, holds a reference to its receiver Light and calls light.on. The Client creates the command and wires it to the receiver.](assets/columns/dp-atlas/command.svg)](assets/columns/dp-atlas/command.svg)

- **Intent**: wrap a request in an object, so it can be passed as an argument, queued, logged and undone.
- **Use when**: GUI buttons and menus (the Palace's `CommandPattern.py`: each button on a remote control maps to a command object); undo/redo; job queues (serialise the work and hand it to a background worker); macros (a command containing a list of commands, which is Command plus Composite). In ACA I used Command to let a JSON script drive the screen: sixteen kinds of Command and one dict as the factory; the story is in [Driving the screen from one JSON file](post:col-aca-3-command).
- **Smell it cures**: whoever issues a request calls the receiver's concrete method directly, so nothing can be deferred, logged or undone.
- **When not to**: you only need to call a function later. A function, a `lambda` or `functools.partial` is already a command; storing `(function, args)` is enough to queue it. Command objects are needed when you need `undo()`, serialisation, or a description (for logs or permission checks).
- **Note**: the `Invoker` in the Palace's Course 6 shows an undo stack in which `Increment.undo()` is the inverse operation (subtract it back), which only works when the operation is reversible. The other way is for a command to store the old value on itself in `execute()`, and then one command object must not be reused: the text is A, `SetText('B')` runs and stores A, the same object runs again and stores B, A is overwritten, and undo can no longer get back to A. So the undo stack needs a new command instance each time. When an operation cannot be reversed, store a snapshot with Memento instead (the combinations section of the [look-alike patterns](post:col-dpa-6-lookalikes) episode).

## Chain of Responsibility

[![Chain of Responsibility class diagram. Client hands a request to the first Handler. Handler is abstract and holds the next handler through an association to its own type, zero or one. HandlerA and HandlerB handle the request if they can, otherwise pass it to the next.](assets/columns/dp-atlas/chain.svg)](assets/columns/dp-atlas/chain.svg)

- **Intent**: give several objects a chance to handle a request by linking them into a chain; the request travels along the chain until someone handles it. The sender does not need to know who handled it in the end.
- **Use when**: support or approval tiers (a team lead approves small amounts, a manager large ones); event bubbling (a UI event travels from child to parent until someone stops it); trying several parsers or several authentication methods in turn. The Palace's `BehavioralPatterns - ChainOfResponsibilityPattern.py` is the GoF prototype: `ConcreteHandlerA` handles `"A"` and passes everything else to its successor.
- **There is one in the language**: exception handling itself is a chain of responsibility. An exception travels up the call stack until some level's `except` handles it.
- **Smell it cures**: the sender has a huge `if` deciding whom to hand the request to, and the list of handlers changes.
- **When not to**: the handlers and their order are fixed; a list of functions and a loop (`for h in handlers: if h(req): break`) is enough. Also decide what happens when **nobody** handles the request, or it silently falls off the end of the chain.
- **Note**: the GoF version is "stop once one handler has handled it". Web-framework middleware is a different variant: **every layer handles** the request, then calls the next one, and can act again on the way back, which is closer to Decorator. The [look-alike patterns](post:col-dpa-6-lookalikes) episode puts the three side by side.

## Observer

[![Observer class diagram. Subject holds zero or more Observers by aggregation and offers attach, detach and notify. Observer is an interface with only update. Thermostat extends Subject and owns the state. Display implements Observer and, in the pull model, holds a reference to the subject to read its state when notified.](assets/columns/dp-atlas/observer.svg)](assets/columns/dp-atlas/observer.svg)

- **Intent**: define a one-to-many dependency so that when one object changes, all its dependants are notified.
- **Use when**: a data change must update several views; a configuration change must reach several modules; spreadsheet cells.
- **Smell it cures**: the observed object hard-codes `display.refresh(); logger.log(); cache.invalidate()`, and every new party interested in the change means editing the observed object.
- **When not to**: there is one fixed receiver; call it directly. In Python an observer need not be a class; a list of callbacks is a list of observers (the 11 files of the Palace's Course 5 are one Observer evolving from classes to callbacks and then to a DSL; the story is in [One function, one dictionary](post:col-dpp-4-drivers)).
- **Push vs pull**: push puts the changed data in the `update(data)` arguments; pull only says "something changed" and the observer reads back what it needs (in the diagram `Display` holds `subject`). Push is simpler but its interface grows with the data; pull lets observers read what they need but they must hold a reference to the subject.
- **Lifetime is where Observer goes wrong most often**, and each language goes wrong differently:
  - **Python / C# (garbage collected)**: the subject holds strong references to its observers, so they are never collected. Forgetting to unsubscribe is a memory leak (the lapsed listener). C# `event`s are the most common source. Python can use `weakref`, but note that a **bound method** (`obj.method`) is a new object every time you access it, so putting one into a `WeakSet` makes it disappear at once; use `weakref.WeakMethod`.
  - **C++ (no GC)**: the failure runs the other way. The observer is destroyed while the subject still holds its pointer, and the next notification goes through a dangling pointer. A common fix is for the subject to hold `std::weak_ptr`, `lock()` it when notifying, and drop it if that fails.
  - **Changing the list during notification**: an observer that unsubscribes itself inside `update()` modifies the list being iterated. The Palace's `ObserverPattern2 - SmartUnregistry.py` iterates over a copy, `self._observers[:]`, which is the standard fix.
- **Note**: do not rely on notification order; and an observer that modifies the subject inside `update()` triggers cascading notifications, possibly an infinite loop.

## Mediator

[![Mediator class diagram. Colleagues do not reference each other; each holds a reference to the Mediator interface and calls notify to report events. ChatRoom implements Mediator, knows every member by aggregation and decides who receives what.](assets/columns/dp-atlas/mediator.svg)](assets/columns/dp-atlas/mediator.svg)

- **Intent**: encapsulate how a set of objects interact in one object, so they need not reference each other; many-to-many becomes many-to-one.
- **Use when**: linked widgets in a dialog (tick this, grey out that, clear the other); a chat room (the Palace's `MediatorPattern.py`: users do not message each other directly but go through the mediator); the control tower and aircraft analogy.
- **Smell it cures**: n components holding references to each other, approaching n² connections; changing one component's behaviour means reading all the others.
- **When not to**: the interaction is simple, or it is just one-to-many broadcasting (that is Observer). The biggest risk is that the mediator becomes a **god object**: move every rule into it and it becomes the hardest thing to change.
- **Note**: compared with Facade the direction differs (see the [structural](post:col-dpa-3-structural) episode); compared with an Event Bus, a Mediator **knows the business rules** and who each colleague is, while an Event Bus just routes by topic without understanding the content. I have a misnamed one of my own in ACA: the main window's button-unlocking rules sit in a class called a Proxy that is really doing a Mediator's job; see [How four sections learn that one of them changed](post:col-aca-2-fsm-bus).

## Memento

[![Memento class diagram. Originator creates a Memento holding a snapshot of its own state and can restore from one. Caretaker keeps a history of zero or more Mementos by aggregation but never reads their contents; only the Originator looks inside.](assets/columns/dp-atlas/memento.svg)](assets/columns/dp-atlas/memento.svg)

- **Intent**: capture an object's internal state and keep it outside the object without breaking encapsulation, so the object can be restored later.
- **Use when**: undo in an editor, game saves and replays, checkpoints before a transaction, "discard changes" on a form.
- **Smell it cures**: to support undo, fields that were private are all made public so that an external undo manager can read and write them.
- **When not to**: the state is large and changes often (a full snapshot per step eats memory; consider storing differences, or reversible Commands); the state is already immutable data, in which case keeping the old reference is the snapshot.
- **Note**: GoF stresses two interfaces: **narrow** for the Caretaker (it can store but not look inside) and **wide** for the Originator. Python has no access control, so this usually rests on convention (leading underscores) or on making the Memento an opaque object. The Palace's `Unpopular - MementoPattern.py` puts the `Caretaker` inside the `Originator`; in the GoF shape the Caretaker lives **outside** (an editor's undo manager, say), and the Originator neither knows nor cares where its history is kept, which is what lets one object be managed by different undo strategies.

## Iterator

[![Iterator class diagram using Python protocol names. Iterable declares __iter__ returning an Iterator; Iterator declares __next__, which raises StopIteration at the end. BookCollection implements Iterable and creates a BookIterator; BookIterator implements Iterator and holds a reference to the collection plus its own position.](assets/columns/dp-atlas/iterator.svg)](assets/columns/dp-atlas/iterator.svg)

- **Intent**: access the elements of a collection in order without exposing its internal structure.
- **It already lives in the language**: Python's `for` is `__iter__`/`__next__` underneath (the Palace's `Unpopular - IteratorPattern.py` writes exactly that protocol by hand); C# has `IEnumerable` and `yield return`; C++ has STL iterators. Today you almost never "implement the Iterator pattern"; you **implement the language's iteration protocol**.
- **Use when**: a custom data structure (a tree, a graph, paginated API results) should be walkable with `for`; you want to offer different traversal orders (pre-order, post-order, breadth-first).
- **When not to**: hand-writing a whole iterator class. A Python generator function is almost always shorter:

```python
def __iter__(self):
    yield from self.books          # replaces the whole BookIterator class
```

- **Note**: modifying a collection while iterating over it. A Python dict raises `RuntimeError: dictionary changed size during iteration`; a list raises nothing but skips or repeats elements. In C++ it can invalidate the iterator, which is undefined behaviour.

## Visitor

[![Visitor class diagram. Element declares accept(v: Visitor). Car and Bike implement it by calling the visit method for their own type, visit_car(self) or visit_bike(self). Visitor declares one visit method per element type, and Mechanic and Insurance implement Visitor. Adding an operation means adding a visitor; adding an element type means changing every visitor.](assets/columns/dp-atlas/visitor.svg)](assets/columns/dp-atlas/visitor.svg)

- **Intent**: add new operations to a stable type hierarchy without modifying the element classes.
- **The core is double dispatch**: the code that runs depends on both **the element's type** and **the visitor's type**. Single-dispatch languages (Python, Java, C#, C++) choose a method by the type of one object per call, so it takes two calls:

[![UML sequence diagram of Visitor double dispatch. The client calls car.accept(m). Inside accept, car calls m.visit_car(self), so the method that finally runs depends on both the element type (first dispatch, on accept) and the visitor type (second dispatch, on visit_car). The visitor returns, then accept returns.](assets/columns/dp-atlas/visitor-seq.svg)](assets/columns/dp-atlas/visitor-seq.svg)

- **Use when**: syntax trees in compilers and interpreters (type checking, optimisation and code generation are different operations over the same tree); exporting a document model (one document to HTML, PDF and plain text).
- **Smell it cures**: every new operation means adding a method to a dozen node classes; or one huge `if isinstance(node, A) … elif isinstance(node, B) …`.
- **When not to**: the element types are still growing. This is the **expression problem**: with a class hierarchy, adding types is easy and adding operations is hard; with Visitor it is the reverse, and adding a type means changing every visitor. Decide which side is more stable first.
- **Lightweight Python alternatives**: `functools.singledispatch` dispatches on the type of the first argument; the `match` statement (3.10+) can match on type directly. The standard library's `ast.NodeVisitor` takes yet another route: it finds the method with `getattr(self, "visit_" + class name)`, which is reflection, not double dispatch.
- **Note**: in the Palace's `VisitorPattern.py` every element calls the same `visit(element)` and the visitor then inspects `element.__class__.__name__`. That is single dispatch, missing Visitor's crucial step. In the GoF shape `Car.accept(v)` calls `v.visit_car(self)`, so the type information is settled by the first dispatch.

## Interpreter

[![Interpreter class diagram. Client builds an abstract syntax tree of Expressions and calls interpret with a Context. Literal is a terminal expression; And is a non-terminal expression that owns one or more operands by composition and combines their results.](assets/columns/dp-atlas/interpreter.svg)](assets/columns/dp-atlas/interpreter.svg)

- **Intent**: define a representation for a simple language's grammar and use it to interpret sentences, with one class per grammar rule.
- **Use when**: permission rules, filters, alert rules and other "small languages users can combine"; calculators and simple query syntaxes. Structurally it is a Composite whose nodes gain `interpret(ctx)`. The Specification in the [beyond GoF](post:col-dpa-5-beyond) episode can be seen as its specialisation for business rules.
- **Smell it cures**: rules hard-coded in the program, so every new combination of conditions the business wants means a code change and a redeploy.
- **When not to**: once the grammar gets complicated (operator precedence, parentheses, error messages), one class per rule gets out of hand; use a parser instead (a parser generator or an existing expression library). And do **not** take the shortcut of running user input through `eval()`; that hands them the whole of Python.

## Summary of this episode

| Pattern | Tell it apart in one line | Lightweight Python form |
|:--|:--|:--|
| Strategy | The caller picks an algorithm | Pass a function; a dict of functions |
| State | The object swaps behaviour by its own state | A transition-table dict |
| Template Method | Parent fixes the skeleton, subclasses fill steps | Pass the steps as arguments |
| Command | A request becomes an object | A function, `partial`, `(function, args)` |
| Chain of Responsibility | Pass along the chain; stop when handled | A list of functions + a loop |
| Observer | One-to-many notification | A list of callbacks |
| Mediator | Many-to-many becomes many-to-one | One coordinating function |
| Memento | A snapshot without breaking encapsulation | Keep the old reference to immutable data |
| Iterator | Traverse without exposing structure | A generator with `yield` |
| Visitor | Double dispatch; add operations to a stable hierarchy | `singledispatch`, `match` |
| Interpreter | One class per grammar rule | A small dict of rules, or an existing parser |

The next episode leaves GoF behind: at a real application's boundary (databases, events, external services), a different set of patterns turns up most often.

**References**: Gamma et al., *Design Patterns* (1994), chapter 5; Philip Wadler, "The Expression Problem" (1998, mailing-list post); the Python documentation for `functools.singledispatch`, `weakref` and `ast.NodeVisitor`.
