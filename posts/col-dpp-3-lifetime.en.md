A pattern's class diagram shows "who knows whom". It almost never shows two other things: **who owns whom**, and **who dies first**.

The GoF book came out in 1994 with examples in C++ and Smalltalk: one frees memory by hand, the other has garbage collection. The same diagram already carried different implementation duties in the two languages, but what got passed down is usually just the diagram.

This episode covers three languages: Python, C++ and C#. It compares not syntax but how objects are released, and how that makes the same pattern break in three different ways. The last row of the coupling table in the [first episode](post:col-dpp-1-three-levels) was "A knows when B is still alive"; this is that row unfolded.

My pattern notes are all Python. The C++ and C# snippets here were written for the comparison, and the end of the article says how they were verified.

## Three models of release

| | C++ | C# | Python (CPython) |
|:--|:--|:--|:--|
| What a variable holds | The object itself, a reference, or one of several pointers; you choose | A reference for reference types; a `struct` is a value | Always a reference to an object |
| Who decides when an object is released | The owner: leaving scope, or destruction of the smart pointer that owns it | The garbage collector, when it decides to run | The moment the reference count hits zero; cycles wait for the cycle collector |
| Is the timing deterministic | Yes | No | Yes when there are no cycles (a CPython implementation detail, not a language guarantee) |
| Non-memory resources (files, connections, locks) | RAII: released in the destructor | `IDisposable` with `using` | Context managers with `with` |
| A reference to an object that is already dead | Happens: a dangling pointer, undefined behaviour | Cannot happen: if it is referenced, it is alive | Cannot happen, same reason |
| So its problem is | Dying too early | Not dying when it should (a logical leak) | Not dying when it should |
| Reference cycles | `shared_ptr`s pointing at each other: never released | No problem; a tracing GC handles them | Reference counting cannot; the cycle collector does |
| A reference that does not extend lifetime | `weak_ptr`, raw pointer | `WeakReference<T>` | `weakref` |

How each language thinks about pointers:

- **C++** writes ownership into the type. `std::unique_ptr<T>` is the sole owner; it cannot be copied, only moved. `std::shared_ptr<T>` is shared ownership, released when the last one goes. `std::weak_ptr<T>` can see an object managed by `shared_ptr` without extending its life; to use it you `lock()` first, and failing to get one means it is already dead. A raw pointer `T*` or a reference `T&` in modern style means "I do not own this, and I am sure it outlives me". Nothing checks the second half for you.
- **C#** has no syntax for ownership. Every reference to a class instance is an equal, strong reference; as long as an object is reachable from a root (a static field, a live stack, a GC handle) it is alive. Memory needs no attention, but "releasing resources" runs on a separate track: `Dispose()` is called by you and is deterministic; a finalizer is called by the GC at an unknown time and is only a safety net.
- **Python** names are all references, and CPython uses reference counting, so without cycles an object is released the instant its last reference goes. That is convenient and easy to lean on: `__del__` is not guaranteed to be called at interpreter exit, and other implementations (PyPy, for one) do not use reference counting. For a resource that must be released, use `with`.

The difference in one sentence: **in C++ the risk is a reference outliving its object; in GC languages the risk is an object outliving what you think.** The first crashes. The second slowly eats memory and does work it should not be doing.

[![C++ risk: the reference outlives the object. GC risk: the object outlives what you assumed](assets/posts/col-dpp-3-lifetime/ink-release-models.en.svg)](assets/posts/col-dpp-3-lifetime/ink-release-models.en.svg)

## Observer: the one most likely to go wrong

Observer's structure is "the subject holds a list of observers". What kind of reference that list holds decides how it breaks.

### Python: a subscription keeps the object alive

```python
import gc, weakref

class Subject:
    def __init__(self):
        self._callbacks = []
    def subscribe(self, cb):
        self._callbacks.append(cb)
    def emit(self, value):
        for cb in list(self._callbacks):
            cb(value)

class Panel:
    def __init__(self, name):
        self.name = name
    def on_change(self, value):
        print(self.name, "got", value)

subject = Subject()
panel = Panel("A")
subject.subscribe(panel.on_change)   # the bound method strongly references panel
probe = weakref.ref(panel)
del panel
gc.collect()
print(probe() is not None)           # True: panel is still alive
subject.emit(1)                      # A got 1: a panel nobody wants still receives events
```

`panel.on_change` is a bound-method object holding `panel`. Put it in the list and `subject` owns `panel`. A panel the user believes is closed keeps handling every event in the background.

My notes contain an enlarged version of the same problem. `pack/Course5/BehavioralPatterns - ObserverPattern4 - ObserverDecorator1.py` centralises subscriptions in a module-level `manager = ObserverManager()`, which internally is `self._subscriptions = {}` keyed by **the observed object itself**. The note lists this as an advantage ("using the subject object itself (not an ID string) as the key makes the API more intuitive and easier to use"), and as an API it is. From the lifetime side: a manager that lives until the program ends strongly references every subject and every observer. Unless someone calls `unsubscribe`, neither side is ever collected. That note practises the design of the subscription interface and does not deal with lifetime; put into a long-running program, this is the first hole to fill.

The weak-reference version:

```python
class WeakSubject:
    def __init__(self):
        self._refs = []
    def subscribe(self, bound_method):
        self._refs.append(weakref.WeakMethod(bound_method))
    def emit(self, value):
        alive = []
        for ref in self._refs:
            cb = ref()
            if cb is not None:
                cb(value)
                alive.append(ref)
        self._refs = alive
```

Three pitfalls:

- It has to be `weakref.WeakMethod`. `weakref.ref(panel.on_change)` weakly references that temporary bound-method object, which dies on the next line, so the subscription never takes effect.
- Lambdas and plain functions cannot subscribe this way. `WeakMethod` accepts only bound methods; passing a lambda raises `TypeError`. Even with `weakref.ref`, a lambda nobody else holds is collected at once.
- A weak subscription **disappears silently**. That is its function and also its risk: an observer that should have stayed alive gets collected because nobody held it, with no error at all; it just stops receiving events.

So weak references are not the default answer. First ask whether the subject should own the observer. If it should (a handler that exists only to log, say), a strong reference is the right one.

### C++: the subscriber dies first

The classic C++ implementation stores raw pointers, `std::vector<Listener*>`. If an observer is destroyed without unsubscribing, the next notification is a virtual call on freed memory: undefined behaviour, a crash if you are lucky and continued execution if you are not.

`weak_ptr` turns "is it still alive" into a question that can be asked:

```cpp
struct Listener {
    virtual ~Listener() = default;
    virtual void on_change(int value) = 0;
};

class Subject {
    std::vector<std::weak_ptr<Listener>> listeners_;
public:
    void subscribe(std::weak_ptr<Listener> l) { listeners_.push_back(std::move(l)); }
    void emit(int value) {
        auto snapshot = listeners_;              // subscribing mid-notification cannot invalidate iterators
        for (auto& weak : snapshot)
            if (auto alive = weak.lock())        // a shared_ptr only if it is still alive
                alive->on_change(value);
        listeners_.erase(
            std::remove_if(listeners_.begin(), listeners_.end(),
                           [](const std::weak_ptr<Listener>& w) { return w.expired(); }),
            listeners_.end());
    }
};
```

The `shared_ptr` returned by `lock()` guarantees the object is not destroyed during that call, which is what makes it safer than "check, then use a raw pointer". The price is that observers must be managed by `shared_ptr`, a requirement that spreads through the whole design.

The other route leaves the observers' ownership alone and **makes the subscription itself an object**, whose destructor unsubscribes:

```cpp
class Signal {
    struct State {
        int next_id = 0;
        std::unordered_map<int, std::function<void(int)>> slots;
    };
    std::shared_ptr<State> state_ = std::make_shared<State>();
public:
    class Subscription {
        std::weak_ptr<State> state_;
        int id_ = 0;
    public:
        Subscription() = default;
        Subscription(std::weak_ptr<State> s, int id) : state_(std::move(s)), id_(id) {}
        Subscription(Subscription&& o) noexcept : state_(std::move(o.state_)), id_(o.id_) {}
        Subscription& operator=(Subscription&& o) noexcept {
            if (this != &o) { reset(); state_ = std::move(o.state_); id_ = o.id_; }
            return *this;
        }
        Subscription(const Subscription&) = delete;
        Subscription& operator=(const Subscription&) = delete;
        ~Subscription() { reset(); }
        void reset() {
            if (auto s = state_.lock()) s->slots.erase(id_);
            state_.reset();
        }
    };

    [[nodiscard]] Subscription connect(std::function<void(int)> fn) {
        int id = state_->next_id++;
        state_->slots.emplace(id, std::move(fn));
        return Subscription(state_, id);
    }
    void emit(int value) {
        auto snapshot = state_->slots;           // unsubscribing inside a callback is safe too
        for (auto& [id, fn] : snapshot) fn(value);
    }
};
```

The observer keeps a `Subscription` as a member, and the subscription vanishes when the observer is destroyed. It does not matter if the `Signal` dies first, because a `Subscription` only weakly references the internal state. This is RAII applied to a relationship rather than a resource. It is also an instance of the C++ Rule of Three/Five mentioned in the [previous episode](post:col-dpp-2-principles): having written a destructor, you have to decide what copying and moving mean, and here copying is forbidden and moving allowed. `scoped_connection` in Boost.Signals2 is the mature form of the same idea.

Note what it protects: if the callback captures something else with `[this]` or `[&]`, the lifetime of those things is still your responsibility.

### C#: events are the commonest source of leaks

```csharp
public sealed class Stock
{
    public event Action<decimal>? PriceChanged;
    public void Set(decimal price) => PriceChanged?.Invoke(price);
}

public sealed class Panel : IDisposable
{
    private readonly Stock _stock;
    private readonly string _name;

    public Panel(Stock stock, string name)
    {
        _stock = stock;
        _name = name;
        _stock.PriceChanged += OnPrice;   // Stock's delegate list now strongly references this Panel
    }

    private void OnPrice(decimal price) => Console.WriteLine($"{_name} got {price}");

    public void Dispose() => _stock.PriceChanged -= OnPrice;   // without this, the Panel lives as long as the Stock
}
```

`+=` adds a delegate to the publisher's list, and the delegate holds a reference to the subscriber. The direction is **publisher holds subscriber**. A long-lived publisher with a short-lived subscriber is a leak; if the publisher is a `static event`, the subscriber lives until the process ends. The GC is working perfectly. It is only following the rule: what is reachable is not collected.

It is the same problem as in Python, but the idiomatic C# fix differs: hang the unsubscription on `IDisposable`. The more general shape has the subscription return a token:

```csharp
public sealed class Signal<T>
{
    private readonly List<Action<T>> _handlers = new();

    public IDisposable Subscribe(Action<T> handler)
    {
        _handlers.Add(handler);
        return new Unsubscriber(() => _handlers.Remove(handler));
    }

    public void Emit(T value)
    {
        foreach (var handler in _handlers.ToArray())   // copy: a handler may unsubscribe
            handler(value);
    }

    private sealed class Unsubscriber : IDisposable
    {
        private Action? _dispose;
        public Unsubscriber(Action dispose) => _dispose = dispose;
        public void Dispose()
        {
            _dispose?.Invoke();
            _dispose = null;                            // Dispose may be called more than once
        }
    }
}
```

Usage is `using (signal.Subscribe(v => …)) { … }`; leaving the block unsubscribes. .NET's `IObservable<T>.Subscribe` returning `IDisposable` is this shape. It is the same design as the C++ `Subscription` above; the difference is when it fires. A C++ destructor is certain to run on leaving scope, while a C# `Dispose` needs someone to call it (`using` merely writes the `try/finally` for you). Forget it and nothing crashes; it just leaks.

This simplified version is not thread-safe. Used across threads, access to the list needs a lock or an immutable collection.

### All three must handle it: the list changes mid-notification

All three snippets copy the list before notifying, for the same reason: unsubscribing or subscribing inside a callback modifies the container being traversed. My notes show how this got learned. The Observer in lesson one (`pack/Course 1/BehavioralPatterns - ObserverPattern.py`) iterates `self._observers` directly; `pack/Course5/BehavioralPatterns - ObserverPattern2 - SmartUnregistry.py` in lesson five changes it to `self._observers[:]`, with the comment "copy the list to avoid mid-iteration modification problems".

What happens without the copy differs by language. Python raises nothing, but removing an element from a list during iteration makes the next element get skipped. C#'s `List<T>` throws `InvalidOperationException`. A C++ `vector`'s iterators are invalidated, which is undefined behaviour. One logic error: one language quietly does the wrong thing, one complains loudly, one guarantees nothing.

## Singleton: when it is born and when it dies

**Python.** The version in the notes (`pack/Course 1/CreationalPatterns - Singleton.py`) overrides `__new__`:

```python
class Singleton:
    _instance = None

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super().__new__(cls)
        return cls._instance
```

Two things to know. First, if the class has an `__init__`, every `Singleton()` runs `__init__` again on the same instance; write `self.items = []` in it and the earlier state is wiped. Second, another thread can get in between the check and the assignment, so guaranteeing a single construction takes a lock.

Python in fact has a ready-made singleton: **the module**. A module executes once on first `import`, and after that everyone gets the same one from `sys.modules`. State at module level plus a few functions is a Singleton supported by the language itself, with no tricks.

**C++.**

```cpp
class Config {
public:
    static Config& instance() {
        static Config cfg;       // since C++11: constructed on first pass, guaranteed thread-safe
        return cfg;
    }
    Config(const Config&) = delete;
    Config& operator=(const Config&) = delete;
    int port = 8080;
private:
    Config() = default;
};
```

C++11 solved the birth. The death remains: function-local statics are destroyed after `main` returns, in reverse order of construction. If another static object's destructor calls `Config::instance()` after `Config` has been destroyed, it receives a reference to an already-destructed object. This is a problem only C++ has: the Singleton's life has an end, and you do not fully control the order of endings.

**C#.**

```csharp
public sealed class Config
{
    private static readonly Lazy<Config> _instance = new(() => new Config());
    public static Config Instance => _instance.Value;   // Lazy<T> is thread-safe by default
    public int Port { get; } = 8080;
    private Config() { }
}
```

It is never collected: a static field is a GC root. That has an often-missed consequence: **nothing the Singleton references is ever collected either.** A cache on a singleton, or an event on a singleton, is the ideal starting point for the kind of leak in the previous section.

What the three languages share is not a lifetime problem but the fact that it is global state. That is a subject for episode five.

## Command: the references it holds

Command turns "a request" into an object that can be stored and executed later. "Stored" is a lifetime question: when it runs, are the things it captured still there? Should they be?

**GC languages: a command keeps things alive.** The undo stack in my notes (`pack/Course 6/Command + Memento(Undo) Stack/notion.py`) looks like this:

```python
class Invoker:
    def __init__(self):
        self._stack=[]

    def run(self, cmd:Command):
        cmd.execute()
        self._stack.append(cmd)

    def undo(self):
        self._stack.pop().undo()
```

As a demonstration of Command plus undo it is complete and correct. Put into a real editor, it has one more question to answer: `_stack` only grows. Each command holds its target and whatever undo needs, so those objects live as long as the undo history is long. That is why undo stacks in practice have a cap.

**C++: what the command holds dies first.**

```cpp
std::function<void()> make_greeter_bad(const std::string& name) {
    return [&name] { std::cout << "hi " << name << "\n"; };   // dangerous: captures a reference to the parameter
}

std::function<void()> make_greeter(std::string name) {
    return [name = std::move(name)] { std::cout << "hi " << name << "\n"; };  // the command owns its data
}
```

The first version compiles. After `make_greeter_bad(std::string("temp"))`, that temporary string is destroyed at the end of the full expression, and the returned command holds a dangling reference. The rule is simple: **a command that will outlive the current scope captures by value, or captures a `shared_ptr`/`weak_ptr`.** `[&]` is only for lambdas that finish executing on the spot.

**A closure captures the variable, not the value.** This holds in both C# and Python, and has bitten many people in both:

```csharp
var commands = new List<Action>();
for (int i = 0; i < 3; i++)
    commands.Add(() => Console.Write(i));
foreach (var c in commands) c();          // prints 333

commands.Clear();
for (int i = 0; i < 3; i++)
{
    int copy = i;
    commands.Add(() => Console.Write(copy));
}
foreach (var c in commands) c();          // prints 012
```

The `i` of a `for` loop is one variable shared by all three commands, and by the time they run it is 3. (The loop variable of `foreach` has been fresh per iteration since C# 5 and does not have this problem.) Python is the same: `[lambda: i for i in range(3)]` yields three functions that all return 2; it takes `lambda i=i: i` for each to remember its own.

When a request is turned into an object, decide explicitly whether it stores **the value at that time** or **the state later on**. Both have uses. Trouble comes from not deciding.

## Factory: the return type is a declaration of ownership

A Factory hides "how it is built". What it cannot hide, and should not, is **who the result belongs to**.

**C++** can write the answer into the type:

```cpp
struct Shape {
    virtual ~Shape() = default;      // deleted through a base pointer, so the destructor must be virtual
    virtual double area() const = 0;
};

std::unique_ptr<Shape> make_shape(const std::string& kind, double size) {
    if (kind == "circle") return std::make_unique<Circle>(size);
    if (kind == "square") return std::make_unique<Square>(size);
    return nullptr;
}
```

Returning `unique_ptr` means "it is yours now; you are responsible". A caller that wants sharing can assign it straight to a `shared_ptr`; the reverse is impossible, so a factory returning `unique_ptr` is the choice that ties the caller down least. Returning a raw `Shape*` says nothing: am I to `delete` it, or is it cached inside the factory and off limits? Only the documentation can tell. Also, without a virtual destructor in the base class, deleting a `Circle` through `unique_ptr<Shape>` is undefined behaviour.

**C#** needs no handover of memory, but resources do. If what a factory returns implements `IDisposable`, the convention is that the caller is responsible:

```csharp
public static class Exporters
{
    public static TextWriter Open(string path) => new StreamWriter(path);
}

using (var writer = Exporters.Open(path))
{
    writer.WriteLine("id,total");
}   // the file is closed here
```

That is only a convention; the type system does not enforce it, and it rests on analyzer warnings and code review. If the factory returns a shared instance (from a pool or a cache), a caller that `Dispose`s it is in the wrong. So such a factory's name and documentation must make clear whether it is Create (new, yours) or Get (shared, hands off).

**Python** has no type-level tool; ownership is expressed with a context manager. The object pool in the notes (`pack/Course 4/ObjectPoolPattern.py`) offers a pair of methods, `get_connection()` and `release_connection()`. The caller has to remember to give it back, and an exception in between means it never is. Tie "borrow" and "return" into one `with`:

```python
import queue
from contextlib import contextmanager

class ConnectionPool:
    def __init__(self, size):
        self._pool = queue.Queue(maxsize=size)
        for i in range(size):
            self._pool.put(f"conn-{i}")

    @contextmanager
    def connection(self):
        conn = self._pool.get()
        try:
            yield conn
        finally:
            self._pool.put(conn)      # returned even on an exception
```

These three are one design decision written in three languages: C++ uses a type, C# an interface plus convention, Python a protocol plus convention. The further right, the less the compiler helps and the more documentation and review have to make up.

## One comparison table

| Pattern | What bites in C++ | What bites in C# | What bites in Python |
|:--|:--|:--|:--|
| Observer | The observer dies first; the notification hits a dangling pointer | An event keeps the subscriber alive | A bound method keeps the subscriber alive; a weakly referenced lambda vanishes at once |
| Singleton | Destruction order at exit | It, and everything it holds, is never collected | `__init__` reruns; the module already is a singleton |
| Command | What was captured by reference dies first | Closures share the loop variable; history retains objects | Late-binding closures; history retains objects |
| Factory | Unclear who deletes; missing virtual destructor | Unclear who disposes | Without `with`, it depends on the caller remembering |
| Object pool | Holding the pointer after returning it | Holding the reference after returning it | Same; and forgetting to return |

The last row deserves one more sentence: an object pool is one of the few places in a GC language where "using an object that is no longer yours" appears. The object is not dead, but it has been lent to someone else. Memory safety is not lifetime correctness.

## So, before drawing a pattern

For every line in the class diagram, ask three more things:

1. Is this line ownership, or mere acquaintance? (UML does have notation: a filled diamond is ownership, a plain association is acquaintance. Most pattern tutorials do not draw it.)
2. Which end disappears first? How does the other end find out?
3. In this language, is the consequence of "forgetting to handle it" a crash, a leak, or quietly doing the wrong thing?

The answers change the code directly, as in every section above. That is also why translating a pattern implementation line by line from one language into another so often yields something with the right shape and a hole in its behaviour.

[![Before drawing a pattern, ask three things about every line in the class diagram](assets/posts/col-dpp-3-lifetime/ink-own-or-know.en.svg)](assets/posts/col-dpp-3-lifetime/ink-own-or-know.en.svg)

## What was verified and what was not

- The Python snippets in this episode were run on CPython 3.13; the output in the comments is the actual output.
- The C++ snippets were compiled with g++ 13 (`-std=c++17 -Wall -Wextra`) with AddressSanitizer and UndefinedBehaviorSanitizer and run, with no warnings and no reports. `make_greeter_bad` was only confirmed to compile; I did not execute the dangling version, since what undefined behaviour happens to do is not worth presenting as evidence.
- The C# snippets were compiled and run with the .NET 8 SDK, with nullable enabled and warnings treated as errors.
- Everything is toy-sized and single-threaded. No performance figure was measured, so this episode makes no claim about which is faster.
- "CPython releases immediately when there are no cycles" is implementation behaviour. I did not verify these snippets on PyPy or any other implementation.

## What a senior engineer would ask

**Wouldn't using `shared_ptr` everywhere remove the dangling problem?**
In exchange for three others. Two objects holding `shared_ptr`s to each other are never released, and no collector will rescue you. Ownership becomes unclear: everyone owns it, so no one knows when it dies, and RAII's determinism is lost. And the count itself is an atomic operation, which is not free on a hot path. `shared_ptr` belongs where there really are several owners; elsewhere, `unique_ptr` plus non-owning references.

**In a GC language, is ownership not a concern?**
Ownership of memory is not; everything else is: who is responsible for `Dispose`, who unsubscribes, whose an object is once it has been put into a long-lived collection. The GC automated "free the memory". It did not automate "this object's work is finished".

**If CPython is reference-counted and releases at once, why bother with `with`?**
Three reasons. Once an object is in a cycle, its release time is no longer deterministic. An exception's traceback holds stack frames, and with them local variables, so objects live longer than you expect. And it is an implementation detail that stops holding under a different interpreter. `with` states an intent; reference counting just happens to help.

**Should weak events be the default?**
No. They turn "forgot to unsubscribe" from a leak into a silent failure, and the latter is harder to notice. Where they fit is specific: the publisher far outlives the subscriber, and the subscriber has no natural moment to unsubscribe. Where there is a clear ending (a window closes, a request ends, a `with` block exits), explicit unsubscription is easier to debug.

**Rust puts all of this into the type system. Why is it not covered?**
Because these three are the languages this series set out to compare. But the direction is the same: every section here ends at "write ownership down where it can be seen", and Rust hands the enforcement of that to the compiler.

## Next

Half the fixes in this episode did not use a class: a callback, a `Subscribe` that returns an unsubscribe token, a `with`. The [next episode](post:col-dpp-4-drivers) makes that its subject: event-driven, data-driven and function-driven ways of organising a program, and when one function plus one dictionary is enough.
