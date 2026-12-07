This series is an atlas, not a tutorial. A tutorial starts from the pattern: "this is Observer, and this is its shape." An atlas goes the other way. It starts from the pain in front of you ("changing one class means notifying five places", "the constructor takes eight arguments", "the same `if` on state is repeated in every method"), tells you which page to turn to, what that page's pattern will cost you, and when you should not use it at all.

The other series running alongside this one is about the thinking behind patterns: why decouple, how memory and object lifetimes in different languages shape a design, when a single function is enough. This series does one thing: **map situations to patterns, then tell look-alike patterns apart**.

## How to read the atlas

What the six episodes cover:

| Ep. | Contents | Turn to it when |
|:--|:--|:--|
| 1 (this one) | Notation, the master decision flow, a symptom index | You don't know where to start |
| 2 | Creational: Factory Method, Abstract Factory, Builder, Prototype, Singleton (and DI), Object Pool | The pain is in which object to create and how |
| 3 | Structural: Adapter, Bridge, Composite, Decorator, Facade, Flyweight, Proxy | The pain is in mismatched interfaces, or how objects are composed or wrapped |
| 4 | Behavioural: all 11 from GoF | The pain is in varying behaviour, passing requests, or how objects talk |
| 5 | Beyond GoF: Event Bus, Repository, Unit of Work, Specification, Null Object, Retry and Circuit Breaker, Middleware | The pain is at the application boundary: data, events, external services |
| 6 | Telling look-alikes apart, and combining patterns | Two patterns both seem to fit |

Every pattern entry has the same shape, so they can be compared:

- **Intent**: one sentence on what it solves.
- **Use when**: concrete situations, as close as possible to ones you will actually meet.
- **Smell it cures**: the code smell that disappears once it is in place. No smell, no need.
- **When not to**: the simpler alternative (often a function, a dict, or one more parameter).
- **Structure**: one minimal UML class diagram, with only the participants and relationships that matter.

The examples follow my own notes repo, [DesignPatternPalace](https://github.com/ChouYangEn/DesignPatternPalace/tree/LearningBranch/pack) (Python), where it has one. A few of the examples there are simplified and differ from the GoF definition (the notes' `FactoryPattern.py`, for instance, is a Simple Factory rather than a Factory Method). Where that happens I say exactly what the difference is, because those gaps are precisely what gets probed in interviews and code reviews.

## What a pattern is, and is not

A design pattern is **a recurring problem plus a named solution with known costs**. Three things matter:

1. **The name is a communication tool.** Writing "use Strategy here" in a review is faster than "extract this logic behind an interface and let the caller inject an implementation", and the reader immediately knows what cost you are taking on.
2. **It describes relationships, not code.** The same Observer is a list of callbacks in Python, an `event` in C#, and perhaps a set of `std::function` in C++. The class diagrams in this atlas draw only the relationships; the language is just spelling.
3. **Every pattern has a cost.** One more level of indirection, a few more classes, one more concept a reader must understand first. It only pays off when the pain of not having it is larger than the cost of having it.

The most cited classification comes from GoF (Gamma, Helm, Johnson and Vlissides, *Design Patterns*, 1994): 23 patterns grouped by **purpose** into 5 creational, 7 structural and 11 behavioural. Fewer people remember the second axis, **scope**:

| Scope | Meaning | GoF patterns in it |
|:--|:--|:--|
| Class | Relationships set up through inheritance, fixed at compile time | Factory Method, Adapter (class form), Interpreter, Template Method |
| Object | Relationships set up through composition, changeable at run time | All the others |

That table is itself design advice: only 4 of the 23 rely on inheritance; the rest rely on holding another object. GoF states the principle in its opening chapter: favour object composition over class inheritance. In episode 6 this axis is the cut that separates Template Method from Strategy.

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

Two rules of thumb are often confused when deciding whether to step up to a full pattern. Keep them apart:

- **Rule of Three**: abstract on the third occurrence. Write it once, tolerate the copy the second time, and only on the third can you see what is genuinely shared and what is coincidence (Fowler quotes Don Roberts on this in *Refactoring*). It answers **when** to abstract.
- **Boy Scout Rule**: leave the campground a little cleaner than you found it (popularised by Robert C. Martin). It is about tidying **each time you pass through**, which is a different question from whether to introduce a pattern.

Every entry in this series has a "when not to" so that question zero is more than a slogan.

## Reading the diagrams

The atlas uses two kinds of diagram: **UML class diagrams** (to see relationships) and **flowcharts** (to make decisions). A few places use UML sequence and state diagrams, explained where they appear. The notation follows the standards strictly, because an arrow drawn the wrong way round means the opposite thing.

[![Notation key. Top: six UML class relationships; generalization is a solid line with a hollow triangle at the parent, realization a dashed line with a hollow triangle, composition a filled diamond at the owner, aggregation a hollow diamond at the owner, association a solid line, dependency a dashed line with an open arrow pointing at what is used. Middle: the class box, italic for abstract and underline for static. Bottom: the four flowchart shapes, terminator, process, decision and predefined process.](assets/columns/dp-atlas/legend.en.svg)](assets/columns/dp-atlas/legend.en.svg)

The points most often drawn wrong, and most often asked about:

- **The triangle always sits at the parent (or interface).** The arrow reads "I am a kind of that", pointing from the subclass to the parent.
- **Solid vs dashed triangle**: inheriting a class (you get its implementation) is solid; implementing an interface (you only promise behaviour) is dashed. In Python, subclassing an `ABC` used purely as an interface, or satisfying a `Protocol`, is the latter: what you promise is the method signatures, not inherited code.
- **The diamond sits at the whole.** `Car ◆—— Engine` reads "Car owns Engine". Filled (composition) means the part's lifetime follows the whole: delete the whole and the part goes too. Hollow (aggregation) means the part can exist on its own, even belong to something else at the same time.
- **Association vs dependency**: association is holding a reference long-term (usually a field); dependency is brief use (a parameter, a local variable, something created inside a method). The dependency arrow points at what is used. `«create»` is a kind of dependency meaning "this creates it".
- **Italics**: an italic class name means an abstract class; an italic method means an abstract method. Underline means a static member (belonging to the class itself, not to an instance).

The flowcharts use the ISO 5807 shapes: the rounded **terminator** (start, end), the rectangular **process**, the diamond **decision** (always exactly two exits, yes and no), and the **predefined process** with double side lines, meaning "this step is defined elsewhere", which in this series means "turn to a pattern or another episode".

## The master decision flow

[![Master decision flowchart. Start from "a design pain shows up" and ask five questions in order. If a function, dict or parameter solves it, use no pattern yet; pain in which object to create goes to creational, episode 2; mismatched interfaces or composition goes to structural, episode 3; varying behaviour, who handles a request or how objects talk goes to behavioural, episode 4; data access, cross-module events or failing services goes to episode 5; otherwise it is probably a problem of layers and module boundaries.](assets/columns/dp-atlas/flow-master.en.svg)](assets/columns/dp-atlas/flow-master.en.svg)

The rule for this chart (and every flowchart in later episodes) is **stop at the first yes**. The order of the questions is deliberate: the most specific, least ambiguous signals are asked first. Click any diagram to open it at full size.

Two warnings for using it:

1. **One pain can belong to two families.** "We need undo", for example: turning operations into objects is Command (behavioural), keeping state snapshots is Memento (behavioural), and they are often used together. The flowchart gives you a first candidate; episode 6 deals with "both fit" and how to combine.
2. **The last box is not a failure.** Some pains are not cured by any pattern: module boundaries drawn in the wrong place, missing layers, a data model that is itself wrong. Forcing a pattern onto those only hides the problem deeper.

## Symptom index

The flowchart is for walking from the top; this table is for when you can already name the symptom. The left column is phrased the way you would say it in a code review.

| The symptom you see | Look first at | Ep. | Simpler alternative |
|:--|:--|:--|:--|
| A long `if/elif` picks an algorithm by kind, and kinds keep being added | Strategy | 4 | A dict of functions |
| The same `if self.state == …` in every method | State | 4 | A transition table (dict) |
| Several subclasses copy one procedure and change two middle steps | Template Method | 4 | Pass those two steps in as arguments |
| Undo/redo, queueing, or a log of what was done | Command (+ Memento) | 4 | Store `(function, args)` |
| Changing one object means manually notifying more and more places | Observer | 4 | A list of callbacks |
| UI widgets reference one another; change one, touch all | Mediator | 4 | One coordinating function |
| `isinstance(node, Folder)` all over code that walks a tree | Composite | 3 | — |
| A stable type hierarchy that keeps getting new operations | Visitor | 4 | `functools.singledispatch` |
| Eight constructor arguments, half optional, with cross-field checks | Builder | 2 | Keyword arguments + `dataclass` |
| `new ConcreteX()` in 20 places; swapping it means 20 edits | Factory Method / DI | 2 | One factory function |
| A whole set of components must change together (dark/light, MySQL/Postgres) | Abstract Factory | 2 | — |
| A global variable renamed `XxxManager.getInstance()` | DI instead of Singleton | 2 | One module-level instance |
| A third-party SDK's interface does not fit your code | Adapter | 3 | A conversion function |
| Doing one thing means touching six subsystems in order | Facade | 3 | One function |
| Lazy loading, permission checks or caching without changing the class | Proxy | 3 | `functools.cache` |
| Subclass count multiplies as features × platforms | Bridge or Decorator | 3 | — |
| Masses of similar small objects eat memory | Flyweight | 3 | `sys.intern`, a cache |
| `if x is None` checks everywhere | Null Object | 5 | `Optional` plus one check |
| SQL scattered through business logic; tests need a database | Repository | 5 | One query module |
| Several writes must succeed or fail together | Unit of Work | 5 | The ORM session / transaction |
| Combinations of filter conditions keep multiplying | Specification | 5 | Predicate functions |
| One external service fails and the whole system stalls | Retry + Circuit Breaker | 5 | A timeout |
| Module A emits an event and should not know that B, C and D listen | Event Bus | 5 | A function and a dict |

The right-hand column is not filler. This series' position is: **if the right column solves it, don't use the middle one.** The middle column earns its place on the day the right column stops coping: too many kinds for a dict to manage, a need for a group of related behaviours rather than one function, or a team that needs a name everyone recognises.

## Next

The next episode starts with the creational family. The first thing to pull apart is the three names most often blurred together: Simple Factory, Factory Method and Abstract Factory.

**References**: Gamma, Helm, Johnson, Vlissides, *Design Patterns: Elements of Reusable Object-Oriented Software* (Addison-Wesley, 1994); Martin Fowler, *Refactoring* (2nd ed., 2018); OMG, *Unified Modeling Language* 2.5.1 (2017); ISO 5807:1985 (flowchart symbols).
