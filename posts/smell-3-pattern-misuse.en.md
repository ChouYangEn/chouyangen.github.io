This is the third piece in the [bad-smell series](post:smell-and-debt-tools). The last one was about team workflow; this one moves to the technical side: more advanced syntax and architecture, and design patterns used for the wrong reasons.

These negative patterns have one odd property: they are often written not because someone did not understand, but because they *did* and wanted to use it. Design patterns themselves are fine (I wrote about why they exist in [the design-pattern column](post:col-dpp-1-three-levels)); the problem is timing. Every pattern removes one piece of knowledge and adds one level of indirection, and that only pays if the knowledge really will change.

Each item has the same shape: the counter-example, why it is a negative pattern, when it is reasonable, and a simpler alternative. The snippets are small generic examples, not from any particular project.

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

**Why it is negative**: it pays three costs for a requirement that does not exist yet: another class, another indirection, another call path to follow. The reader has to understand the abstraction before finding there is one thing behind it.

**When it is reasonable**: there are already two or more implementations and the choice is made at run time from data (the user picks a format, say).

**Simpler**: write one function, `export_csv(rows)`. When a second format arrives, a dictionary `{"csv": export_csv, "json": export_json}` is enough.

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
class Account:
    def __init__(self, rate_rule): self.rate_rule = rate_rule
```

## 4. Interfaces wrapped layer on layer

```ts
interface IUserService { get(id: string): User }
class UserService implements IUserService {
  constructor(private repo: IUserRepository) {}
  get(id: string) { return this.repo.get(id); }
}
class UserRepository implements IUserRepository {
  constructor(private dao: IUserDao) {}
  get(id: string) { return this.dao.get(id); }
}
```

**Why it is negative**: each layer just forwards to the next and adds no knowledge. Debugging passes through five files to reach the line that does the work, and adding a field touches every layer.

**When it is reasonable**: a layer genuinely needs to be replaceable, for instance swapping the data source in tests, or having two storage backends. Interfaces belong at the seams that will change, not beside every class.

**Simpler**: keep one real boundary where data is accessed and call directly elsewhere.

## 5. An event bus instead of a plain call

```python
bus.publish("order_created", order)      # who handles it? unknown
# in another file, another module:
@bus.subscribe("order_created")
def send_mail(order): ...
```

**Why it is negative**: a clear call became "send it out and whoever listens, listens". From the sender you cannot see what will happen; from the receiver you cannot see who triggers it; ordering, failure and retries become implicit. To learn what happens after an order is created you search the whole project for a string.

**When it is reasonable**: the sender really should not know the receivers (plugins, cross-module notifications), the receivers vary in number and kind, and their failure must not affect the sender.

**Simpler**: call `send_mail(order)` directly, so order and errors are plain to see. Keep events for the boundaries that need loose coupling.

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

## 7. A DI container everywhere

```ts
@Injectable()
class ReportService {
  constructor(
    @Inject(TOKEN_A) a: A, @Inject(TOKEN_B) b: B,
    @Inject(TOKEN_C) c: C, @Inject(TOKEN_D) d: D,
    @Inject(TOKEN_E) e: E, @Inject(TOKEN_F) f: F,
  ) {}
}
```

**Why it is negative**: dependency injection as a *practice* is good, but a container is a tool that hides dependencies in configuration or annotations. A constructor with six or seven parameters is a warning that the class does too much; the container removes the pain of that warning and so the problem stays.

**When it is reasonable**: a large application with many replaceable components, where lifetimes (per request, per process) need to be managed in one place.

**Simpler**: inject by hand: `new` things at the entry point and pass them in. The dependencies are all visible and no container is needed. If the parameter list becomes painful, split the class first.

## Wrap-up

[![Abstraction before need: every step up needs a signal, not 'it might change'](assets/posts/smell-3-pattern-misuse/ink-abstraction-ladder.en.svg)](assets/posts/smell-3-pattern-misuse/ink-abstraction-ladder.en.svg)

What these seven share is **abstraction ahead of need**: paying a cost for "it might change later", where the later often never comes. My own test is simple: how many genuinely different implementations does this layer have today, and which piece of knowledge is going to change? If I cannot answer, I write the direct version and wait for the second requirement to show its shape.

This also ties back to deliberate debt from the opener: the direct version is a simplification that is readable and bounded; premature abstraction is complexity nobody asked for yet.
