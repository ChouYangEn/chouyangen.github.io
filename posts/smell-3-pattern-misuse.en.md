This is the last piece in the bad-smell series. The opener, [Bad Smells and Negative Patterns](post:smell-and-debt-tools), was about seeing smells and telling deliberate debt from bad code, and [Habits That Drag a Team Down](post:smell-2-team-habits) was about workflow; this one moves to the technical side: more advanced syntax and architecture, and design patterns used for the wrong reasons.

These negative patterns have one odd property: they are often written not because someone did not understand, but because they *did* and wanted to use it. Design patterns themselves are fine; the problem is timing. Every pattern puts a go-between between the caller and the implementation, so the caller can know less, such as which concrete class is in use (why patterns exist is the subject of [Three kinds of done](post:col-dpp-1-three-levels), the first piece in my design-pattern series). The go-between only pays if those things really will change later.

The snippets are small generic examples, not from any particular project; items 4 and 7 are in C# (DI is built into ASP.NET Core), the rest in Python.

## 1. A Factory and a Strategy for a single implementation

```python
class ExporterFactory:
    @staticmethod
    def create(kind):
        if kind == "csv":
            return CsvExporter()
        raise ValueError(kind)

class CsvExporter(Exporter):
    def export(self, rows): ...
```

**Why it is negative**: it pays three costs for a requirement that does not exist yet: another class, another level of indirection, another call path to follow. The reader has to understand the abstraction before finding there is one thing behind it. `Exporter` is a Strategy interface, and it too has a single implementation.

**When it is reasonable**: there are already two or more implementations and the choice is made at run time from data (the user picks a format, say).

**Simpler**: write one function, `export_csv(rows)`. When a second format arrives, a dictionary `{"csv": export_csv, "json": export_json}` is enough.

```python
def export_csv(rows):
    ...

# When a second format arrives:
EXPORTERS = {"csv": export_csv, "json": export_json}

def export(kind, rows):
    try:
        exporter = EXPORTERS[kind]
    except KeyError:
        raise ValueError(f"unknown format: {kind}")
    return exporter(rows)
```

Adding a format is one more line in the dict. A dict of functions is itself a lightweight Strategy, just without classes; what this item warns against is wrapping a choice that does not exist yet in classes. Only when each format needs its own settings, state or lifecycle is it worth moving to classes.

## 2. A Singleton used as a global variable

```python
class Config:
    _instance = None
    @classmethod
    def get(cls):
        if cls._instance is None:
            cls._instance = cls()
        return cls._instance

def price_with_tax(p):
    return p * (1 + Config.get().tax_rate)
```

**Why it is negative**: the signature says `price_with_tax` needs a number, but it quietly depends on global state. Tests must change the global and remember to restore it; change the order of execution and results can differ.

**When it is reasonable**: there really can be only one, and it is stateless or read-only, such as one logger per process.

**Simpler**: pass the value in: `price_with_tax(p, tax_rate)`. If you need a set of settings, build it once at the entry point and pass it down.

```python
def price_with_tax(p, tax_rate):
    return p * (1 + tax_rate)

def main():
    config = load_config("config.toml")  # read once, at the entry point
    app = App(tax_rate=config.tax_rate)
    app.run()

# Tests pass the value in; no globals to touch:
assert price_with_tax(100, 0.25) == 125
```

What the function needs is visible in its signature, and tests just pass values in instead of changing a global and restoring it afterwards.

## 3. Deep inheritance, and inheriting to reuse code

```python
class Base: ...
class Account(Base): ...
class SavingsAccount(Account): ...
class StudentSavingsAccount(SavingsAccount): ...
class StudentSavingsAccountV2(StudentSavingsAccount): ...
```

**Why it is negative**: to understand one method at the bottom you read up through four files, and every level can override behaviour. Change the top and everything below is affected. Inheritance says "is a kind of", not "I would like to borrow its code".

**When it is reasonable**: a true "is a kind of" relationship, shallow (one or two levels), with a stable base.

**Simpler**: composition. Make the varying part (say, the interest rule) an object or function passed in.

```python
def flat_rate(rate):
    return lambda balance: balance * rate

def student_rate(balance):
    return balance * (0.02 if balance < 100_000 else 0.01)

class Account:
    def __init__(self, balance, rate_rule):
        self.balance = balance
        self.rate_rule = rate_rule

    def interest(self):
        return self.rate_rule(self.balance)

savings = Account(50_000, flat_rate(0.01))
student = Account(50_000, student_rate)
```

A new kind of account is usually just one more rule function, not another subclass further down; to see how an account computes interest, look at which rule was passed in.

## 4. Interfaces wrapped layer on layer

`class UserService(IUserRepository repo)` below is C#'s primary-constructor syntax: the parentheses hold the constructor's parameters.

```csharp
public interface IUserService { User? Get(int id); }

public class UserService(IUserRepository repo) : IUserService
{
    public User? Get(int id) => repo.Get(id);
}

public interface IUserRepository { User? Get(int id); }

public class UserRepository(IUserDao dao) : IUserRepository
{
    public User? Get(int id) => dao.Get(id);
}
```

**Why it is negative**: each layer just forwards to the next and adds no knowledge. Debugging passes through five files to reach the line that does the work, and adding a field touches every layer.

**When it is reasonable**: a layer genuinely needs to be replaceable, for instance swapping the data source in tests, or having two storage backends. Interfaces belong at the seams that will change, not beside every class.

**Simpler**: keep one real boundary where data is accessed and call directly elsewhere.

```csharp
// The one boundary: where the database is actually touched
public class UserRepository(DbConnection db)
{
    public Task<User?> GetAsync(int id) =>
        db.QuerySingleOrDefaultAsync<User>("SELECT Id, Name, Email FROM Users WHERE Id = @id", new { id });
}

// Everything else uses it directly, with no Service layer forwarding calls
public static class ProfilePage
{
    public static async Task<string> RenderAsync(UserRepository users, int id) =>
        await users.GetAsync(id) is { } user ? Render(user) : NotFound();  // Render and NotFound are small helpers of the page
}
```

Extract an interface from `UserRepository` only when a test really needs to swap the data source. With only one or two callers, those few lines are all you change then; the callers show which methods the interface needs, so there is nothing to guess.

## 5. An event bus instead of a plain call

```python
# orders/service.py
def create_order(cart):
    order = save_order(cart)
    bus.publish("order_created", order)   # what happens next? You cannot tell from here
    return order

# inventory/handlers.py
@bus.subscribe("order_created")
def reserve_stock(order): ...

# mail/handlers.py
@bus.subscribe("order_created")
def send_mail(order): ...

# points/handlers.py  (added by someone six months later)
@bus.subscribe("order_created")
def add_points(order): ...
```

**Why it is negative**: creating an order used to be a sequence of steps with an order and different weights; now it is split into handlers that know nothing of each other. That costs three things:

- **The flow is invisible.** From `create_order` you cannot see what happens after an order is created; you search the project for `"order_created"`. When `add_points` appears six months later, whoever owns `create_order` will not know.
- **Ordering and failure become implicit.** If stock cannot be reserved, does the order still stand? Is the mail still sent? The answer depends on how the bus is implemented (synchronous or not, registration order or not, whether exceptions are swallowed), not on any line of business code.
- **A string becomes the interface.** A typo in the event name or a renamed payload field raises no error on either side; you find out at run time that nobody received it.

**When it is reasonable**: the sender really should not know the receivers, as in a plugin system or integration across services (usually with a message queue). The conditions: receivers come and go, each one's failure must not affect the sender, and "fire and forget" is genuinely the requirement. A simple test: if the sender should fail or roll back when some receiver fails, that receiver should not be an event; it should be a call.

**Simpler**: call things directly, and keep the steps, their order and their failure handling in one function.

```python
def create_order(cart):
    with db.transaction():         # saving the order and reserving stock share one transaction
        order = save_order(cart)
        reserve_stock(order)       # raises if stock is short; everything rolls back, no order is left
    try:
        send_mail(order)           # sent only after the commit; if it fails, the order stands; retry later
    except MailError:
        log.warning("mail failed for order %s", order.id)
        retry_queue.add(order.id)
    return order
```

What happens after an order is created is all in this one function, and which failures roll the whole order back and which can be retried later is written out in plain sight. The mail sits outside the transaction so that no mail goes out while the order could still be rolled back. Once a plugin or another team really needs to hook in, publish an event at the end of the flow, and let it carry only things that do not decide whether the order stands (notifications, statistics); the core steps stay direct calls.

## 6. Over-clever syntax and metaprogramming

```python
class Model(metaclass=AutoFields):
    pass

# fields are generated dynamically from the class name and table;
# the editor cannot find the definition, the type checker cannot follow it
user.display_name_or_email()
```

Or a five-level chained comprehension, nested ternaries, `getattr` assembling method names.

**Why it is negative**: the writer finds it concise, but the reader must first reverse-engineer the magic rule. Tooling (go to definition, type checks, search) fails too, and error messages point at generated code.

**When it is reasonable**: framework or library level, reused in many places, with clear documentation and tests, so users need not read the implementation.

**Simpler**: explicit code, even if it is a few lines longer. If a syntax trick needs a comment to be understood, that is a warning worth stopping on: what did the brevity buy?

```python
@dataclass
class User:
    id: int
    name: str
    email: str
    display_name: str | None = None

    def display_name_or_email(self) -> str:
        return self.display_name or self.email
```

A few more lines of fields buy you go-to-definition, a type checker that understands the code, and search that finds things. Built-in mechanisms everyone recognises, like `dataclass`, are far cheaper than a homemade metaclass.

## 7. Dependency Injection EVERYWHERE

First, two things to keep apart. **Dependency injection is a practice**: a class receives what it needs through its constructor instead of calling `new` itself or reaching for a global (the Singleton in item 2 is the counter-example). **A DI container is a tool**: it remembers that "whoever asks for `IUserRepository` gets `UserRepository`" and builds the whole chain of objects for you. This item is not saying dependency injection is bad. It is about "inject everything": every class gets an interface, everything goes into the container, and you end up with this:

```csharp
public class ReportService(
    IUserRepository users, IOrderRepository orders, IPricingService pricing,
    ITaxCalculator tax, IExchangeRates rates, IReportFormatter formatter,
    ILogger<ReportService> logger)
{
    // ...
}

// Program.cs: every class gets an interface, then a registration line each
builder.Services.AddScoped<IUserRepository, UserRepository>();
builder.Services.AddScoped<IOrderRepository, OrderRepository>();
builder.Services.AddScoped<IPricingService, PricingService>();
builder.Services.AddScoped<ITaxCalculator, TaxCalculator>();
// ...and twenty-odd more lines
```

**Why it is negative**:

- **The warning is silenced.** A constructor that needs seven things says the class does too much. If you had to `new` it yourself, seven parameters would hurt enough to make you split it; with a container, one more dependency is just one more parameter and one more registration, nobody feels it, and the class keeps growing.
- **The dependencies are invisible.** To find out which implementation `ReportService` actually receives, you go through the registrations; a missing registration or a mismatched lifetime fails at run time, not at compile time.
- **Interfaces exist only to be injected.** `IPricingService` and `ITaxCalculator` each have exactly one implementation and exist only "so they can be registered". It is the same problem as item 4: another level of indirection with nothing that will ever be swapped.

**When it is reasonable**: dependency injection as a practice is almost always worth it. A container suits large applications: many components, some that genuinely need to be swappable (such as the data source in tests), and lifetimes (one per request, one per process) that need managing in one place. Frameworks such as ASP.NET Core ship with a container; follow the convention there.

**Simpler**: two cases.

Where no framework is needed, such as small tools and background jobs, `new` things at the entry point and pass them in. The dependencies are all visible and no container is needed:

```csharp
// Program.cs: the whole program's dependencies are wired up here
var connectionString = Environment.GetEnvironmentVariable("DATABASE_URL")
    ?? throw new InvalidOperationException("DATABASE_URL is not set");

await using var db = new SqlConnection(connectionString);
var orders = new SqlOrderRepository(db);
var prices = new PriceCalculator(db);
var report = new MonthlyReport(orders, prices);

await report.BuildAsync(new DateOnly(2026, 11, 1));
```

Already inside ASP.NET Core, keep the container, but do two things: split classes that have grown too big, and give an interface only to what will really be swapped:

```csharp
// The old ReportService split into two classes that each do one thing, with two or three dependencies each
public class MonthlyReport(IOrderRepository orders, PriceCalculator prices)
{
    public async Task<ReportData> BuildAsync(DateOnly month)
    {
        // ...
    }
}

public class ReportExporter(IReportFormatter formatter, ILogger<ReportExporter> logger)
{
    public async Task ExportAsync(ReportData data, Stream output)
    {
        // ...
    }
}

// Classes with a single implementation are registered as concrete types, no interface first
builder.Services.AddScoped<PriceCalculator>();
builder.Services.AddScoped<MonthlyReport>();
builder.Services.AddScoped<ReportExporter>();
// Only what really gets swapped has an interface: tests replace the data source with a fake
builder.Services.AddScoped<IOrderRepository, SqlOrderRepository>();
```

My own test: take the container away and build the class yourself with `new`. Does it hurt? If it does, the problem is the class, not whether to use a container.

## Wrap-up

Here are all seven side by side:

| Item | What it costs | Ask first | Simpler direction |
|---|---|---|---|
| 1. Factory for one implementation | Another class, another level of indirection | How many implementations are there today? | A function, later a dict |
| 2. Singleton as a global | Dependencies hidden inside functions; tests touch globals | Does the signature show what it needs? | Pass it in as a parameter |
| 3. Deep inheritance | Reading one method means reading four levels up | Is it really "is a kind of"? | Composition: pass in the part that varies |
| 4. Interfaces layer on layer | Every layer just forwards; a new field touches them all | Which layer will really be swapped? | Keep one data boundary |
| 5. Event bus instead of a call | Flow, ordering and failure all invisible | If a receiver fails, should the sender fail too? | Call directly, spell out failure handling |
| 6. Over-clever syntax | Readers and tools must decode the magic first | Can you read it without a comment? | Explicit code, built-in mechanisms |
| 7. Inject everything | Oversized classes stop hurting; dependencies vanish from view | Would building it with `new` hurt? | Wire by hand, or split the class |

Looking back, the seven fall roughly into two groups.

**The first is abstraction ahead of need** (1, 3, 4, 7): classes, levels and interfaces added for "it might change later", where the later often never comes. The figure below goes, from bottom to top, from a direct call to a dict, to interface plus classes, to a DI container; each step up needs a requirement that has already appeared.

[![Abstraction before need: every step up needs a signal, not 'it might change'](assets/posts/smell-3-pattern-misuse/ink-abstraction-ladder.en.svg)](assets/posts/smell-3-pattern-misuse/ink-abstraction-ladder.en.svg)

**The second is hiding what should be visible** (2, 5, 6; item 7 is both: the interfaces are premature abstraction, and the container hides the dependencies): state hidden in a Singleton, flow hidden in events, rules hidden in metaprogramming. The code gets shorter and looks more loosely coupled, but what it depends on, what happens next and where a field comes from all disappear from the code.

Both end the same way: the reader cannot see what the code actually does. The next person to open the file has to jump through more files, go through the registrations once more or search for a string once more to learn where this line goes.

So my own test is two questions before adding any layer:

- **What does this layer buy?** How many genuinely different implementations are there today, and which thing is actually going to change? If I cannot answer, I write the direct version and wait for the second requirement to show its shape.
- **What does it hide?** After adding it, can a reader still see the dependencies, the flow and the failure handling? If not, there needs to be a good enough reason, such as plugins that genuinely need loose coupling, or a framework that manages things this way by design.

This also ties back to deliberate debt from the series opener: the direct version is a readable, bounded simplification that can be abstracted later when it is really needed; premature abstraction and hidden flow are complexity nobody has asked for yet, which everyone is already paying for.

The three pieces look at one thing: the opener uses tools to find where code smells, the team-habits piece at how smells grow out of the workflow, this one at overused techniques. The yardstick is the same: was a simplification or layer looked at, chosen and its reason written down, and can a reader still see what it does?
