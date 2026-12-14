Programs constantly need to "make" an object: an order, a database connection, a screen widget; objects are built from classes (a class is an object's blueprint). Creational patterns answer one question: **who holds the decision about which concrete class gets made?** Writing `Foo()` hard-codes that decision at the call site. Creational patterns move it: to a subclass (Factory Method), to a swappable factory object (Abstract Factory), to a step-by-step assembler (Builder), to a sample object (Prototype), or they collapse it to exactly one (Singleton).

Moving it means the caller no longer needs to know the concrete class; the cost is one more level of indirection, and "who actually created this object?" now takes some tracing.

## Decision flow

[![Creational decision flowchart. Starting from "I need to create objects", ask six questions in order. A whole family of matching objects that change together: Abstract Factory. Many parameters or steps, or staged assembly with validation: Builder. A subclass or plugin decides the concrete class: Factory Method. Copying an existing object is cheaper than building: Prototype. Expensive objects reused in batches: Object Pool. Truly one for the whole program: one instance plus dependency injection, Singleton only as a last resort. Otherwise call the constructor or a factory function.](assets/columns/dp-atlas/flow-creational.en.svg)](assets/columns/dp-atlas/flow-creational.en.svg)

Abstract Factory is asked before Factory Method because "a whole set must change together" is the narrower, easier-to-confirm signal; if only one product varies, you do not need a family. Discount the "many parameters or steps" box in Python: when there are many parameters but no need for staged assembly, try a `dataclass` with keyword arguments first (see the Builder entry below).

## First, pull three names apart: Simple Factory, Factory Method, Abstract Factory

These three are the most often confused. The difference is **where the decision lives**:

| | Where the decision lives | Adding a new product means changing | One of the GoF 23? |
|:--|:--|:--|:--|
| Simple Factory | An `if/elif` (or a dict) in one function or static method | That function | No, a common idiom |
| Factory Method | A subclass overrides a method that creates the object | Adding a subclass | Yes |
| Abstract Factory | A factory object that creates a whole set of related products | Adding a factory (a new family); a new product kind changes every factory | Yes |

In my notes, the Palace (Python exercises I wrote while learning patterns; see the [overview episode](post:col-dpa-1-map)), the animal factory I called a Factory Method is really a Simple Factory: `AnimalFactory.get_animal('dog')` uses `if/elif` to return a `Dog` or a `Cat`. In most cases that is the right choice; only the name was wrong. The `AbstractFactoryPattern.py` next to it has `create_dog()` and `create_cat()`, but only one concrete factory and no abstract interface. The point of Abstract Factory is "several factories behind one interface; swap the factory and you swap the whole set", and the entry below draws the difference.

## Factory Method

[![Factory Method class diagram. The abstract Creator declares the abstract method factoryMethod returning Product and calls it inside someOperation. ConcreteCreator extends Creator, overrides factoryMethod and creates ConcreteProduct, which implements the Product interface.](assets/columns/dp-atlas/factory-method.svg)](assets/columns/dp-atlas/factory-method.svg)

- **Intent**: the parent class defines a procedure and calls a method when it needs an object; subclasses decide which concrete class that method creates.
- **Use when**: a framework has written the procedure and lets the user's subclass choose a component (a document framework where `Application.create_document()` is overridden by `DrawingApp` and `TextApp`); a plugin architecture whose core only knows the interface.
- **Smell it cures**: the parent's procedure hard-codes `ConcreteProduct()`, so every variant copies the whole procedure just to change one line of construction.
- **When not to**: without the "parent procedure + subclass variants" structure you do not need it. Classes are objects in Python, so passing the class in (`def run(make=Product)`) is usually enough; to pick a class by name, a dict or a Simple Factory will do.
- **Note**: Python's `@classmethod` alternative constructors (`datetime.fromtimestamp()`, `dict.fromkeys()`) are often called factory methods, but they are named constructors, not the GoF Factory Method: they do not let a subclass decide what is created. Factory Method is also one of the few GoF patterns built on **inheritance**, and it usually lives inside a Template Method (the parent fixes the procedure and subclasses fill in steps; see the [behavioural](post:col-dpa-4-behavioral) episode); `someOperation` in the diagram is that skeleton.

## Abstract Factory

[![Abstract Factory class diagram. Client depends only on the AbstractFactory interface and on the ProductA and ProductB interfaces. Factory1 creates A1 and B1, Factory2 creates A2 and B2, so each concrete factory produces one matching product family.](assets/columns/dp-atlas/abstract-factory.svg)](assets/columns/dp-atlas/abstract-factory.svg)

- **Intent**: provide one interface that creates a set of related objects without naming their concrete classes; swapping the factory swaps the whole set.
- **Use when**: UI themes (buttons, scrollbars and dialogs must share one look); one application supporting two databases or two cloud providers, where connection, query and transaction objects must come as a set; swapping the whole set for fakes in tests.
- **Smell it cures**: `if theme == "dark": DarkButton() else: LightButton()` all over the code, with the same `if` repeated for every kind of widget; worse, someone misses one and a dark button ends up next to a light scrollbar.
- **When not to**: only one product varies (that is Factory Method, or a function); the family never switches at run time and is fixed at deployment (a config value plus a module import may be enough).
- **Cost**: the drawback GoF itself names: **adding a family is easy, adding a product kind is hard**. The interface gains a `createC()` and every concrete factory must change. If your product kinds are still in flux, hold off. A program usually needs only one instance of a concrete factory, which is why it often appears together with Singleton; in a program with DI, let the composition point create one factory and inject it.

## Builder

[![Builder class diagram. Director holds a Builder by aggregation and calls buildPartA and buildPartB in a fixed order. ConcreteBuilder implements the Builder interface, assembles a Product step by step and returns it from getResult; getResult is not on the Builder interface because different builders may produce different product types.](assets/columns/dp-atlas/builder.svg)](assets/columns/dp-atlas/builder.svg)

There are two schools of Builder; keep them apart:

| | GoF Builder | "Fluent" Builder (Bloch, *Effective Java*) |
|:--|:--|:--|
| Solves | One assembly process, several representations (GoF's example: one RTF reader converting to plain text, TeX or a UI widget) | Too many constructor parameters, many optional (the telescoping constructor) |
| Director? | Yes; it fixes the order of steps | Usually not; the caller chains `.set_x().set_y().build()` |
| Needed in Python? | Occasionally | Mostly not: keyword arguments with defaults already solve it |

The Palace's `BuilderPattern.py` (`CarBuilder().set_wheels(4).set_color("Black").build()`) is the second kind.

- **Intent**: separate the construction of a complex object from its representation, so construction can happen in steps and be validated once at the end.
- **Use when**: things assembled step by step (SQL queries, HTTP requests, documents, test data); objects that are immutable once built but need many steps to assemble; constraints across fields that can only be checked once everything is set (validate in `build()`).
- **Smell it cures**: an eight-argument constructor with half the arguments `None`; or a half-built object patched up by a series of setters, with the in-between state visible to others.
- **When not to**: in Python, `@dataclass` with keyword arguments, defaults and a `__post_init__` check already covers most "too many parameters" cases. A separate class is only worth it when you truly need steps, or one process producing different representations.

```python
@dataclass(frozen=True)
class Car:
    wheels: int = 4
    color: str = "red"
    engine: str = "V6"
    def __post_init__(self):
        if self.wheels not in (3, 4, 6):
            raise ValueError("wheels")

car = Car(color="black", engine="V8")   # already named, optional and validated
```

## Prototype

[![Prototype class diagram. Client holds a reference to the Prototype interface and calls clone. ConcretePrototype1 and ConcretePrototype2 implement clone by returning a copy of themselves, so the Client never needs to name a concrete class.](assets/columns/dp-atlas/prototype.svg)](assets/columns/dp-atlas/prototype.svg)

- **Intent**: create new objects by copying an existing sample rather than constructing from a class.
- **Use when**: construction is expensive (reading files, parsing configuration, long initialisation) and most fields are the same; the "kind" is only known at run time (a game spawning a crowd of monsters from samples a designer tuned); you do not want a parallel factory hierarchy for every product.
- **Smell it cures**: lots of nearly identical objects, each running the full initialisation again, or a long block of field settings copied and pasted.
- **When not to**: construction is already cheap, or the object holds resources that cannot be copied.
- **Note**: the Palace's `PrototypePattern.py` uses `copy.deepcopy(self)`. It is the quickest start, but know where it stops. A deep copy recursively copies everything, including parts you actually wanted to share, and fails outright on resources that cannot be copied (an object holding a `threading.Lock` makes `deepcopy` raise `TypeError`). To control which fields are copied, implement `__copy__`/`__deepcopy__`; for immutable data where you just want "copy with a few fields changed", `dataclasses.replace(obj, color="blue")` is more direct. The idiomatic C++ form is a virtual `clone()` returning `std::unique_ptr<Base>`, because only the object itself knows its concrete type.

## Singleton, and dependency injection

[![Two class diagrams compared. (a) Singleton: Config has a private constructor, a static instance and a static getInstance method returning the one instance; OrderService and Report call it directly. (b) Dependency injection: OrderService and Report hold only a reference to a Config interface; a CompositionRoot creates one AppConfig and passes the same instance to both.](assets/columns/dp-atlas/singleton-di.svg)](assets/columns/dp-atlas/singleton-di.svg)

- **Intent**: ensure a class has only one instance, and provide a global point of access to it.
- **Cost**: "only one instance" is often a reasonable requirement; the trouble is the "global access point":
  - **Dependencies are hidden.** `OrderService`'s constructor does not reveal that it needs configuration; you only find out by reading every method.
  - **Tests contaminate each other.** The singleton's state survives across tests; one test changes it and the next test's result changes.
  - **Lifetime is hard to control.** When is it created, when released, what if two threads reach it for the first time together.
- **Alternative**: diagram (b). At the program's composition root (usually `main`), create **one** instance and pass it as a parameter to whoever needs it. "Only one" is guaranteed by whoever assembles the program, not enforced by the class. A singleton lifetime in a DI container (ASP.NET Core's `AddSingleton`, for example) means "one per container", not a global access point; they are different things.
- **When it is acceptable**: something that truly must be unique, is used everywhere, and holds no state that would affect tests. The most common Python form is **one module-level instance**: a module is executed once on first import (later imports get it from `sys.modules`), so `config = load_config()` in a module is already unique, and the dependency at least shows up in an `import`. `logging.getLogger(name)` is another example: the same name always returns the same logger.
- **Note**: the Singleton in my notes returns the same instance from `__new__`, a common Python idiom with two details to know. First, `__init__` still runs on every `Singleton()` call, so if `__init__` resets fields, the second call wipes the state. Second, another thread can slip in between the `_instance is None` check and the assignment, so it needs a lock under multithreading.

## Object Pool

Not one of the GoF 23, but very common wherever resources are involved.

[![Object Pool class diagram. Client acquires a Connection from ConnectionPool and must release it back. ConnectionPool holds a bounded set of reusable connections by aggregation, zero to max, and waits or fails when none is idle.](assets/columns/dp-atlas/object-pool.svg)](assets/columns/dp-atlas/object-pool.svg)

- **Intent**: reuse a set of objects that are expensive to create, instead of throwing each away after use and building a new one next time.
- **Use when**: database connections, threads, large buffers, the bullets and particles a game spawns and discards in bulk.
- **Smell it cures**: profiling shows time going into repeatedly creating and destroying the same expensive object; or an external resource has a hard limit (the database allows 100 connections).
- **When not to**: the objects are cheap. In a garbage-collected language allocating a small object is already cheap, and a hand-written pool adds "forgot to release" bugs; when games pool bullets and particles, the reason is usually avoiding GC pauses, not allocation speed. Don't do it before measuring. Most of the time the pool should come from a library: database drivers, SQLAlchemy's engine and HTTP client sessions all pool connections; your job is to set the limits, not to write one.
- **Note**: two bugs everyone hits. **Forgetting to release**: always wrap use in `try/finally` or a context manager (the Palace's `ObjectPoolPattern.py` shows acquire and release; in real use the release belongs in `finally`). **Dirty objects**: reset state before returning an object (a connection with an open transaction, a buffer not cleared), or the next user receives the previous user's data.

## Summary of this episode

| Pattern | Tell it apart in one line | Most common alternative |
|:--|:--|:--|
| Simple Factory | One function decides what to create | It is the alternative |
| Factory Method | A subclass decides what to create | Pass the class as a parameter |
| Abstract Factory | Swap the factory, swap the whole set | A config value + a module |
| Builder | Assemble in steps, validate at the end | `dataclass` + keyword arguments |
| Prototype | Copy from a sample | `dataclasses.replace` |
| Singleton | The class itself guarantees one | Create one at the composition root, inject it |
| Object Pool | Release after use, reuse | The library's built-in pool |

Next is the structural family: when everything you need already exists, the problem becomes how to connect it, wrap it and compose it.

**References**: Gamma et al., *Design Patterns* (1994), chapter 3; Joshua Bloch, *Effective Java* (3rd ed., 2018), Item 2; the Python documentation for `copy`, `dataclasses` and `logging`.
