Structural patterns deal with things that already exist: a library whose interface does not fit, a subsystem that is too complicated, a tree, a class you want to extend but must not change. They answer **how objects are connected, wrapped and composed**. The most intuitive example is a travel plug adapter: the socket does not change, the appliance does not change, and something sits in between.

This family is the easiest to confuse, because several of its class diagrams look almost identical: Adapter, Decorator and Proxy are all "one object wrapping another". You cannot tell them apart by the diagram; you have to look at the **intent**. After wrapping, has the outward interface changed? Is the purpose to convert, to add behaviour, or to control access? The [look-alike patterns](post:col-dpa-6-lookalikes) episode handles that question with a dedicated flowchart; this episode gets each one straight first.

## Decision flow

[![Structural decision flowchart. Starting from "I need to connect or wrap existing things", ask seven questions in order. The interface of an existing class does not match: Adapter. One simple entry to a whole subsystem: Facade. Same interface, controlled access: Proxy. Same interface, stackable added behaviour: Decorator. A part-whole tree treated uniformly: Composite. Two dimensions varying independently that would give m times n subclasses: Bridge. Masses of similar small objects eating memory: Flyweight. Otherwise hold a field and delegate.](assets/columns/dp-atlas/flow-structural.en.svg)](assets/columns/dp-atlas/flow-structural.en.svg)

## Adapter

[![Adapter (object adapter) class diagram. Client uses the Target interface. Adapter implements Target and holds a reference to Adaptee; its request translates the call into adaptee.specificRequest. Adaptee itself is unchanged.](assets/columns/dp-atlas/adapter.svg)](assets/columns/dp-atlas/adapter.svg)

- **Intent**: convert one class's interface into the interface the caller expects, so two sides that could not connect can work together.
- **Use when**: integrating a third-party SDK, a legacy system or another team's module that you cannot (or should not) change; unifying several providers (payments, SMS, cloud storage) behind one interface of your own.
- **Smell it cures**: third-party types and names scattered across the whole project; switching provider means editing dozens of files. In Domain-Driven Design (DDD, a way of dividing a program along business concepts), translating an external model into your own at the boundary is scaled up into a whole layer called an anti-corruption layer, and what it holds is a set of Adapters.
- **When not to**: it is used in one place and the difference is just parameter order; a conversion function is enough. Python is duck-typed, so often you need no declared Target interface: a small class with the right method names, or a lambda, will do.
- **Two forms**: the diagram shows an **object adapter** (it holds the adaptee; composition). The other is a **class adapter**, inheriting from both Target and Adaptee (C++ often uses private inheritance of the Adaptee), one of the few inheritance-based forms in GoF. The `CatAdapter(Dog)` in my notes, the Palace (Python exercises I wrote while learning patterns; see the [overview episode](post:col-dpa-1-map)), is easy to misread: what it inherits is the Target (here the Target happens to be a concrete class, `Dog`); it holds a `Cat` inside and turns `speak()` into `meow()`, and does not inherit the Adaptee, so it is still an object adapter. The `NewToOldAdapter` in Course 6, which turns a new API into the old interface, has the same shape.

## Bridge

[![Bridge class diagram. The abstract class Shape holds a reference to the implementor interface DrawingAPI by aggregation; Circle extends Shape; DrawingAPI1 and DrawingAPI2 implement DrawingAPI. The two hierarchies can vary independently.](assets/columns/dp-atlas/bridge.svg)](assets/columns/dp-atlas/bridge.svg)

- **Intent**: split "abstraction" and "implementation" into two independent hierarchies joined by composition, so each side can be extended on its own.
- **Use when**: two dimensions grow independently. Shapes × drawing back-ends (exactly the Palace's `BridgePattern.py`: a `Circle` holds a `DrawingAPI`); notification kinds (normal, urgent) × channels (email, SMS, push); game character behaviour × platform renderers.
- **Smell it cures**: subclasses multiply: `EmailUrgentNotification`, `SmsUrgentNotification`, `EmailNormalNotification`… and one more channel means n more classes.
- **When not to**: only one dimension varies (that is an ordinary interface plus implementations). And do not call every "holds an interface" a Bridge; its point is that **both sides are hierarchies and both grow**.
- **Versus Adapter**: timing. Bridge is **designed up front** so the two sides can vary independently; Adapter is **retrofitted** so that something existing with the wrong interface can connect. Structurally it also resembles Strategy (both hold an interface); the difference is that Strategy swaps one algorithm, often at run time, whereas Bridge's implementation side is a whole long-lived platform or back-end.

## Composite

[![Composite class diagram. Client uses only the Component interface. Leaf and Composite both implement Component. Composite owns zero or more child Components by composition, and its operation forwards to every child.](assets/columns/dp-atlas/composite.svg)](assets/columns/dp-atlas/composite.svg)

- **Intent**: compose objects into trees that represent part-whole hierarchies, so the caller treats a single object and a group through one interface.
- **Use when**: file systems (files and folders), UI widget trees, org charts, groups in a drawing tool, syntax trees, menus with submenus. In ACA (a desktop tool that maps messy institution names to standard ones) my matching rules are a Composite: arbitrarily nested AND/OR, each leaf being "compare these two columns with this algorithm"; the story is in [A rule is a tree](post:col-aca-4-rule-tree).
- **Smell it cures**: tree-walking code full of `if isinstance(node, Folder): for child in node.children: … else: …`, copied again for every new operation.
- **When not to**: the data is flat; or the depth is fixed (always "category → product"), where two nested loops are clearer than an interface.
- **Two trade-offs**:
  - **Transparency vs safety**: declare `add()`/`remove()` on Component (transparent: leaves and nodes share one interface, but calling `add()` on a leaf can only fail at run time), or only on Composite (safe: the type system blocks it, but callers sometimes have to check the type first)? GoF leans towards transparency; the diagram shows the safe version, and so does the Palace's `Unpopular - CompositePattern.py`, which puts `add()` only on `Composite`.
  - **Aggregation or composition**: GoF drew an aggregation (hollow diamond) from Composite to Component. If the parent manages its children's lifetime (delete a folder and its files go too), a filled-diamond composition is more precise, and that is what the diagram uses. If one child can hang under two parents, it is no longer a tree; watch out for cycles.

## Decorator

[![Decorator class diagram. Component is an interface implemented by ConcreteComponent and by the abstract Decorator. Decorator also holds exactly one wrapped Component by aggregation and forwards operation to it. DecoratorA and DecoratorB extend Decorator and add their own behaviour before or after forwarding. A decorator both is a Component and has a Component.](assets/columns/dp-atlas/decorator.svg)](assets/columns/dp-atlas/decorator.svg)

- **Intent**: attach responsibilities to an object dynamically, without changing its class; wrappers can be layered.
- **The structural key**: a Decorator **is** a Component (it implements the same interface) **and has** a Component. So a wrapped object can be wrapped again and the caller cannot tell.
- **Use when**: cross-cutting features need to be combined freely: logging, caching, retries, compression, encryption, permission checks. The classic example is Java I/O: `new BufferedInputStream(new GZIPInputStream(new FileInputStream(f)))`, where every layer is an `InputStream`.
- **Smell it cures**: stacking features through inheritance until the subclass count becomes the number of combinations: `LoggedCachedService`, `CachedRetriedService`… m features give up to 2^m combinations.
- **When not to**: the features are fixed and never combined (write them into the class); very deep stacks make debugging painful (a long chain of wrappers in every stack trace); and be careful wherever object identity matters, because the wrapped object is not the original: `isinstance(x, ConcreteComponent)` fails. **Order matters** as well: cache-then-retry behaves differently from retry-then-cache.
- **Python's `@decorator` is not the Decorator pattern**: `@deco` is syntax meaning "run `f = deco(f)` **at definition time**". It is very good at producing the Decorator pattern's effect (same call interface, behaviour added around it; remember `functools.wraps` to keep the original name and docstring), but it can also register a function (no wrapping at all), change the signature, or return something else entirely. My notes demonstrate it with `@add_greeting`, and what I wrote then was that Python decorators are essentially an application of the Decorator pattern; the more precise statement is that they are **often used to implement** the pattern, while the pattern itself is about wrapping objects layer by layer at run time.

## Facade

[![Facade class diagram. Client talks only to the facade Computer, whose start calls CPU, Memory and HardDrive in the subsystem package in order. The subsystem classes do not know the facade exists and can still be used directly.](assets/columns/dp-atlas/facade.svg)](assets/columns/dp-atlas/facade.svg)

- **Intent**: provide one simple, unified entry point to a complex subsystem.
- **Use when**: a common task calls several subsystems in order (the Palace's `FacadePattern.py`: `Computer.start_computer()` calls the CPU, memory and hard drive in turn); wrapping an awkward library into the three functions your team actually uses; giving a module a public entry file (a Python package whose `__init__.py` exports only a few names is a lightweight Facade).
- **Smell it cures**: every caller copies the same "A, then B, then C" sequence, and getting the order wrong causes bugs.
- **When not to**: the subsystem is already simple. Also keep it from growing into a **god object**: a Facade should only delegate; business logic does not belong in it.
- **Note**: a Facade **does not stop** anyone from using the subsystem directly; it just offers a convenient path. Its difference from Mediator is direction: Facade is one-way, and the subsystem does not know the Facade exists; Mediator is two-way, and colleagues know the mediator and actively notify it (GoF makes exactly this comparison).

## Flyweight

[![Flyweight class diagram. FlyweightFactory keeps a pool of Flyweights in a dict keyed by intrinsic state, and get returns the shared instance. ConcreteFlyweight stores only the shareable intrinsic state. The Client keeps the extrinsic state and passes it in when calling operation.](assets/columns/dp-atlas/flyweight.svg)](assets/columns/dp-atlas/flyweight.svg)

- **Intent**: let large numbers of similar fine-grained objects share their common part to save memory.
- **The key is splitting state**: **intrinsic** state can be shared and must be immutable (a glyph's shape, a tree's mesh and texture); **extrinsic** state differs per instance and is kept by the caller and passed in at use (a character's position on the page, a tree's coordinates on the map).
- **Use when**: GoF's example is a text editor in which each character is not a full object; every occurrence of a letter shares one glyph object. Ten thousand trees in a game sharing a few models; map tiles.
- **Smell it cures**: memory consumed by hundreds of thousands of small objects whose contents are almost the same.
- **When not to**: there are not many objects; or the shared part gets modified (shared mutable state makes a change in one place show up everywhere). Measure first.
- **Flyweights you meet every day**: Python's `sys.intern()` makes equal strings share one object. `__slots__` is a different memory saving (it removes the per-instance `__dict__`) and does not count as a Flyweight.

## Proxy

[![Proxy class diagram. Client depends on the Subject interface. RealSubject and Proxy both implement Subject. Proxy holds a reference to RealSubject and controls access to it: it may create it lazily, check permissions or cache results before forwarding request.](assets/columns/dp-atlas/proxy.svg)](assets/columns/dp-atlas/proxy.svg)

- **Intent**: provide a stand-in that controls access to another object through the same interface.
- **The four kinds GoF lists**: **remote proxy** (a local object representing a remote service, such as an RPC stub), **virtual proxy** (create an expensive object only when it is really needed; ORM lazy loading is one), **protection proxy** (check the caller's permissions), **smart reference** (count, lock or load on access). In practice add the most common one: the **caching proxy**.
- **Use when**: the `CachingProxy` in the Palace's Course 6 checks a cache before forwarding; images that load only when scrolled into view; rate-limiting calls to an external API.
- **Smell it cures**: "check permissions first / look in the cache first / make sure it is loaded first" copied into every caller.
- **When not to**: you only want to cache a pure function's result: `functools.cache`/`lru_cache` is one line.
- **Dynamic proxies in Python**: `__getattr__` can forward every undefined attribute to the wrapped object, saving a lot of forwarding methods (the Palace's `SmartAdapter` does this). The price is an unclear interface: the proxy exposes the wrapped object's **entire** interface, and type checkers cannot follow it.
- **Versus Decorator**: almost the same structure; the difference is intent and who assembles it. A Proxy usually **manages** the real object itself (it decides when to create it), and callers often do not know they hold a proxy. A Decorator's layers and their order are chosen by **whoever assembles** the stack, and the point is to add behaviour. The [look-alike patterns](post:col-dpa-6-lookalikes) episode has the full comparison.

## Summary of this episode

| Pattern | Outward interface | Wraps | Purpose |
|:--|:--|:--|:--|
| Adapter | **Different** from the wrapped one | One object | Convert the interface |
| Facade | New and simpler | A whole subsystem | Simplify use |
| Proxy | **Same** | One object | Control access |
| Decorator | **Same** | One object (stackable) | Add behaviour |
| Composite | Same (leaf and node) | Zero or more children | Treat a tree uniformly |
| Bridge | The abstraction's own | One implementor | Two dimensions vary independently |
| Flyweight | Same, but extrinsic state is passed in | — | Share to save memory |

Next is the behavioural family, the largest in GoF: 11 patterns about who does the work, how behaviour varies and how objects talk.

**References**: Gamma et al., *Design Patterns* (1994), chapter 4; Eric Evans, *Domain-Driven Design* (2003) (anti-corruption layer); the Python documentation for `functools` and `sys.intern`.
