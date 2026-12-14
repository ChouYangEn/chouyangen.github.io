Programming keeps running into the same troubles: payment methods keep being added and the `if` chain grows; one object changes and more places need telling; building an object takes eight arguments. The named solution to each is a design pattern; the 23 most cited come from a 1994 book by four authors, known as GoF (the Gang of Four). This series is an atlas for looking them up: start from the symptom, find the page, see what that pattern costs and when not to use it.

A tutorial starts from the pattern ("this is Observer, and this is its shape"), so you have to guess the name before you can look it up. This atlas goes the other way, and every entry carries an extra column, "when not to", with a simpler alternative, often just a function or a dict. Most of the pits I have fallen into were patterns used too early and too heavily; that story is in [The best implementation is not the most perfect one](post:tradeoff-not-perfection). Why patterns exist and when they are not worth it is the job of a parallel series, [Why design patterns matter](post:col-dpp-1-three-levels); this one only does the lookup.

The examples come from my notes, [DesignPatternPalace](https://github.com/ChouYangEn/DesignPatternPalace/tree/LearningBranch/pack) ("the Palace" below): Python exercises I wrote one pattern at a time around when I started planning architecture myself, in folders by lesson (Course 1, Course 2 and so on; "Course N" below means lesson N), not a production system. This series came from rereading them; where the notes differ from the GoF intent (I called a Simple Factory a Factory Method, for instance), I say so.

## How to read the atlas

What the six episodes cover:

| Episode | Contents | Turn to it when |
|:--|:--|:--|
| This one | The master decision flow, a symptom index, notation | You don't know where to start |
| [Creational](post:col-dpa-2-creational) | Factory Method, Abstract Factory, Builder, Prototype, Singleton (and DI), Object Pool | The pain is in which object to create and how |
| [Structural](post:col-dpa-3-structural) | Adapter, Bridge, Composite, Decorator, Facade, Flyweight, Proxy | The pain is in mismatched interfaces, or how objects are composed or wrapped |
| [Behavioural](post:col-dpa-4-behavioral) | All 11 from GoF | The pain is in varying behaviour, passing requests, or how objects talk |
| [Beyond GoF](post:col-dpa-5-beyond) | Event Bus, Repository, Unit of Work, Specification, Null Object, Retry and Circuit Breaker, Middleware | The pain is at the application boundary: data, events, external services |
| [Look-alike patterns](post:col-dpa-6-lookalikes) | Telling look-alikes apart, and combining patterns | Two patterns both seem to fit |

Every pattern entry has the same shape, so they can be compared:

- **Intent**: one sentence on what it solves.
- **Use when**: concrete situations, as close as possible to ones you will actually meet.
- **Smell it cures**: the code smell (a sign that the code still runs but is getting more painful to change) that disappears once it is in place. No smell, no need.
- **When not to**: the simpler alternative (often a function, a dict, or one more parameter).
- **Structure**: one minimal UML class diagram, with only the participants and relationships that matter.

This atlas is a reference to look things up in; it does not hold the stories of my own decisions on work projects. Those are elsewhere: the [ACA series](post:col-aca-1-why) records the first time I deliberately combined an FSM with an event bus, Command, and Composite with Strategy in one desktop tool, and [what looks over-designed a year later](post:col-aca-6-retro); on the research data platform, the human-review page was [extracted into one shared page only on the third case](post:col-dp-8-human-check).

## What a pattern is, and is not

A design pattern is **a recurring problem plus a named solution with known costs**. Three things matter:

1. **The name is a communication tool.** "Use Strategy here" in a review is faster than "extract this logic behind an interface and let the caller inject an implementation", and the reader knows the cost at once.
2. **It describes relationships.** The same Observer is a list of callbacks in Python and an `event` in C#. The class diagrams in this atlas draw only the relationships; the language is just spelling.
3. **Every pattern has a cost.** One more level of indirection, a few more classes, one more concept a reader must understand first. It only pays off when the pain of not having it is larger than the cost of having it.

GoF (Gamma, Helm, Johnson and Vlissides, *Design Patterns*, 1994) groups 23 patterns by **purpose** into 5 creational, 7 structural and 11 behavioural. Fewer people remember the second axis, **scope**:

| Scope | Meaning | GoF patterns in it |
|:--|:--|:--|
| Class | Relationships set up through inheritance, fixed at compile time | Factory Method, Adapter (class form), Interpreter, Template Method |
| Object | Relationships set up through composition, changeable at run time | All the others |

GoF places only 4 in class scope (Adapter comes in both forms); the rest rely on holding another object. So even the people who catalogued these patterns chose composition most of the time, and GoF states the principle in its opening chapter: favour object composition over class inheritance. When the [look-alike patterns](post:col-dpa-6-lookalikes) episode separates Template Method from Strategy, "inheritance or composition" is one row of the comparison table.

## Question zero: do you need a pattern at all

Every flowchart in the series starts with the same box: **would one function, one dict or one more parameter solve it?**

Functions are first-class in Python, so the "object" part of many patterns can simply be dropped:

```python
# Strategy: no interface and no classes, just pass a function
def checkout(amount, pay=pay_by_card):
    return pay(amount)

# picking a strategy by name: a dict is a dispatch table
PAYMENTS = {"card": pay_by_card, "paypal": pay_by_paypal}
checkout(100, PAYMENTS[method])
```

To decide whether to step up to a full pattern, I use the Rule of Three (Fowler quotes Don Roberts on it in *Refactoring*): write it once, tolerate the copy the second time, and only on the third can you see what is genuinely shared. The human-review page above waited for its third case for exactly this reason.

## The master decision flow

[![Master decision flowchart. Start from "a design pain shows up" and ask five questions in order. If a function, dict or parameter solves it, use no pattern yet; pain in which object to create goes to creational, episode 2; mismatched interfaces or composition goes to structural, episode 3; varying behaviour, who handles a request or how objects talk goes to behavioural, episode 4; data access, cross-module events or failing services goes to episode 5; otherwise it is probably a problem of layers and module boundaries.](assets/columns/dp-atlas/flow-master.en.svg)](assets/columns/dp-atlas/flow-master.en.svg)

The five questions in the chart, in order:

1. Would a function, a dict or a parameter solve it? If so, no pattern yet.
2. Is the pain in which object to create? Turn to creational.
3. Is it in mismatched interfaces, or how objects are composed or wrapped? Turn to structural.
4. Is it in varying behaviour, who handles a request, or how objects talk? Turn to behavioural.
5. Is it in data access, cross-module events, or failing external services? Turn to beyond GoF.

The rule is **stop at the first yes**. The order roughly starts from the signals easiest to confirm; the first few questions in the behavioural chart often all get a yes, and that episode explains what to do then. Click any diagram to open it at full size; the notation is explained at the end.

Two warnings for using it:

1. **One pain can map to two patterns.** "We need undo", for example: Command turns operations into objects, Memento keeps state snapshots, and they are often used together. The flowchart gives a first candidate; the [look-alike patterns](post:col-dpa-6-lookalikes) episode deals with "both fit" and combinations.
2. **Reaching the last box usually means the problem is not in the code structure.** Some pains are not cured by any pattern: module boundaries drawn in the wrong place, missing layers, a data model that is itself wrong. Forcing a pattern onto those only hides the problem deeper.

## Symptom index

When you can name the symptom, look it up here. The left column is the complaint you hear in a code review (colleagues checking each other's code), the middle column the matching pattern, the right column the simpler way.

| The symptom you see | Look first at | Episode | Simpler alternative |
|:--|:--|:--|:--|
| A long `if/elif` picks an algorithm by kind, and kinds keep being added | Strategy | Behavioural | A dict of functions |
| The same `if self.state == …` in every method | State | Behavioural | A transition table (dict) |
| Several subclasses copy one procedure and change two middle steps | Template Method | Behavioural | Pass those two steps in as arguments |
| Undo/redo, queueing, or a log of what was done | Command (+ Memento) | Behavioural | Store `(function, args)` |
| Changing one object means manually notifying more and more places | Observer | Behavioural | A list of callbacks |
| UI widgets reference one another; change one, touch all | Mediator | Behavioural | One coordinating function |
| `isinstance(node, Folder)` all over code that walks a tree | Composite | Structural | — |
| A stable type hierarchy that keeps getting new operations | Visitor | Behavioural | `functools.singledispatch` |
| Eight constructor arguments, half optional, with cross-field checks | Builder | Creational | Keyword arguments + `dataclass` |
| `new ConcreteX()` in 20 places; swapping it means 20 edits | Factory Method / DI | Creational | One factory function |
| A whole set of components must change together (dark/light, MySQL/Postgres) | Abstract Factory | Creational | — |
| A global variable renamed `XxxManager.getInstance()` | DI instead of Singleton | Creational | One module-level instance |
| A third-party SDK's interface does not fit your code | Adapter | Structural | A conversion function |
| Doing one thing means touching six subsystems in order | Facade | Structural | One function |
| Lazy loading, permission checks or caching without changing the class | Proxy | Structural | `functools.cache` |
| Subclass count multiplies as features × platforms | Bridge or Decorator | Structural | — |
| Masses of similar small objects eat memory | Flyweight | Structural | `sys.intern`, a cache |
| `if x is None` checks everywhere | Null Object | Beyond GoF | `Optional` plus one check |
| SQL scattered through business logic; tests need a database | Repository | Beyond GoF | One query module |
| Several writes must succeed or fail together | Unit of Work | Beyond GoF | The ORM session / transaction |
| Combinations of filter conditions keep multiplying | Specification | Beyond GoF | Predicate functions |
| One external service fails and the whole system stalls | Retry + Circuit Breaker | Beyond GoF | A timeout |
| Module A emits an event and should not know that B, C and D listen | Event Bus | Beyond GoF | A function and a dict |

If the right column solves it, don't use the middle one. The middle column is for the day the right column stops coping: too many kinds for a dict to manage, a need for a group of related behaviours rather than one function, or a team that needs a name everyone recognises.

## Reading the diagrams

You can read this series without the diagrams; this section is for those who want to. There are two kinds: **UML class diagrams** (to see relationships) and **flowcharts** (to make decisions); the few sequence and state diagrams are explained where they appear. The notation follows the standards, because an arrow drawn the wrong way round means the opposite thing.

[![Notation key. Top: six UML class relationships; generalization is a solid line with a hollow triangle at the parent, realization a dashed line with a hollow triangle, composition a filled diamond at the owner, aggregation a hollow diamond at the owner, association a solid line, dependency a dashed line with an open arrow pointing at what is used. Middle: the class box, italic for abstract and underline for static. Bottom: the four flowchart shapes, terminator, process, decision and predefined process.](assets/columns/dp-atlas/legend.en.svg)](assets/columns/dp-atlas/legend.en.svg)

The points most often drawn wrong, and most often asked about:

- **The triangle always sits at the parent (or interface).** The arrow reads "I am a kind of that", pointing from the subclass to the parent.
- **Solid vs dashed triangle**: inheriting a class (you get its implementation) is solid; implementing an interface (you only promise behaviour) is dashed. In Python, subclassing an `ABC` used purely as an interface, or satisfying a `Protocol`, is the latter: what you promise is the method signatures, not inherited code.
- **The diamond sits at the whole.** `Car ◆—— Engine` reads "Car owns Engine". Filled (composition) means the part's lifetime follows the whole: delete the whole and the part goes too. Hollow (aggregation) means the part can exist on its own, even belong to something else at the same time.
- **Association vs dependency**: association is holding a reference long-term (usually a field); dependency is brief use (a parameter, a local variable), with the arrow pointing at what is used. Italics mean abstract; underline means a static member.

The flowcharts use the ISO 5807 shapes: rounded for start and end, a rectangle for a process, a diamond for a decision with exactly two exits (yes and no), and a box with double side lines for "turn to a pattern or another episode".

## Next

The next episode starts with the creational family. The first thing to pull apart is the three names most often blurred together: Simple Factory, Factory Method and Abstract Factory.

**References**: Gamma, Helm, Johnson, Vlissides, *Design Patterns: Elements of Reusable Object-Oriented Software* (Addison-Wesley, 1994); Martin Fowler, *Refactoring* (2nd ed., 2018); OMG, *Unified Modeling Language* 2.5.1 (2017); ISO 5807:1985 (flowchart symbols).
