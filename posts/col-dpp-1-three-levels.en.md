In my design-pattern notes, [DesignPatternPalace](https://github.com/ChouYangEn/DesignPatternPalace), the Singleton in lesson one is 15 lines. By lesson five, a single pattern, Observer, takes 11 files, the longest of them 194 lines.

The pattern did not get harder. What changed is the question I was asking of it. Lesson one asks "how do I make it run". Lesson five asks "what if a subscriber no longer wants to listen", "who manages these subscriptions", "what if notifications come too often".

That gap is what this series is about. It is not a pattern tutorial. I learned those implementations from other people, they are everywhere online, and copying them out again would add nothing. What I want to write about is something else: **why an engineer cannot get by without understanding them**, and, once you do, when to use one and when not to.

## Three kinds of "done"

The same feature can be done in three ways:

| Level | The question | What it looks like when it breaks | What holds it up |
|:--|:--|:--|:--|
| It works | Given the right input, does the right result come out | The feature is wrong | Being able to program |
| It works safely and reliably | What happens when the input is wrong, an external service is down, a resource is not released | Breaks occasionally, breaks silently, breaks unrecoverably | Boundaries, error handling, testability |
| It works without breaking the team | When the next person changes it, will something else break | Every feature touches five files, nobody dares touch it, only the author can read it | Structure: who knows about whom, and who is allowed not to |

These are not three phases done in order. They are three questions the same code has to answer at once. But they need different abilities: the first is syntax and algorithms, the second is imagination about failure, the third is imagination about **change**. Design patterns live almost entirely at the third level and occasionally help at the second.

That is also why someone who has only worked at the first level finds patterns superfluous: at "it works", they are.

[![Three questions the same code has to answer at once](assets/posts/col-dpp-1-three-levels/ink-three-levels.en.svg)](assets/posts/col-dpp-1-three-levels/ink-three-levels.en.svg)

## A function that works

```python
import smtplib

def checkout(order):
    if order["type"] == "normal":
        total = order["price"] * order["qty"]
    elif order["type"] == "vip":
        total = order["price"] * order["qty"] * 0.9
    elif order["type"] == "staff":
        total = order["price"] * order["qty"] * 0.7
    with smtplib.SMTP("mail.internal") as s:
        s.sendmail("shop@example.com", order["email"], f"total: {total}")
    return total
```

All three member types are priced correctly and the mail goes out. Level one passes.

Ask it the level-two questions:

- When `type` is a fourth value, no branch is taken and `total` is never assigned. The program connects to the mail server first, and only raises `UnboundLocalError` on the line that builds the message. The error points at sending mail, not at the real cause: "unknown member type".
- When the mail server is unreachable, the whole checkout fails. The amount was computed correctly, but the caller never gets it.
- To test "VIPs get 10% off", you first need a mail server, or you patch `smtplib`.

Ask it the level-three questions:

- Adding a member type means editing this function. If reports, refunds and invoices each have their own copy of the same `if` chain, that is four places to edit, and missing one produces no error at all.
- Changing how the notification is sent (a push message, a queue) also means editing this function. It has two unrelated reasons to be modified.
- Whether the discount is 0.9 or 0.85 is a business decision, yet it sits where only an engineer can change it.

## Smells are symptoms; coupling is the disease

Every complaint above has a name. Kent Beck and Martin Fowler called them code smells in *Refactoring*. The word "smell" matters: it is a surface indication telling you to look further down, not a verdict. Code that smells is not necessarily wrong, and code that does not smell is not necessarily fine.

| Smell | What you see | What usually lies underneath |
|:--|:--|:--|
| Repeated Switches | The same `if type == …` chain in several places | The knowledge of "which kinds exist" is scattered |
| Shotgun Surgery | One requirement touches many files | One decision has been spread across many modules |
| Divergent Change | One file is changed for several unrelated reasons | One module holds too many decisions |
| Feature Envy | A function uses another object's data more than its own | The behaviour is in the wrong place |
| Global Data | State anyone can read and write | Any two pieces of code can affect each other through it |
| Message Chains | `a.b().c().d()` | The caller knows the whole internal structure |
| Speculative Generality | Unused parameters, interfaces with one implementation | A cost was paid for a change that has not happened |

Remember the last row: over-engineering is itself a smell. The fifth episode of this series is entirely about it.

What lies under a smell is **coupling**. The definition can be plain: A is coupled to B when A, in order to work, has to **know** something about B. When that something changes, A has to change with it.

So instead of asking "how much coupling is there", ask "what does A know":

| What A knows about B | Example | When that knowledge changes |
|:--|:--|:--|
| Which concrete type it is | `smtplib.SMTP(...)` | Swapping the implementation means editing A |
| How to build it | Which constructor arguments, in what order | A change in construction means editing A |
| Which kinds exist | That `if type == …` chain | Adding one means editing A |
| Whom to notify | After computing the amount, directly calling mail, stock, loyalty points | One more party to notify means editing A |
| The order and timing of calls | `open()` must come before `send()` | A wrong order only blows up at run time |
| What the data looks like | Reading `order["price"]` directly | Renaming a field means editing A |
| When it is still alive | Whether the thing a reference points to still exists | The whole of episode three |

(Textbooks grade coupling as content, common, control, data coupling and so on. That classification is correct; "what does it know" is used here because it is a question you can ask directly in a code review.)

Coupling can never be zero. Two pieces of code that know nothing of each other are two unrelated programs. The job is to make each piece of knowledge known in **exactly one place**, and the right one.

## What a pattern is: a named way of "not having to know"

Read the table above backwards and you have most of the pattern catalogue:

| What A should not have to know | The usual move | The pattern names |
|:--|:--|:--|
| Which concrete type | Pass the behaviour in as a parameter | Strategy, dependency injection |
| How to build it | Hand construction to someone else | Factory, Builder |
| Which kinds exist | Look it up in a table, or make each kind responsible for itself | Polymorphism, Registry |
| Whom to notify | Only say "this happened"; whoever cares subscribes | Observer, Event Bus |
| Order and timing | Put the order in one place | Template Method, Facade |
| Internal structure | Wrap it | Facade, Adapter |

Every pattern is a trade: **one piece of knowledge removed, one level of indirection added.** Indirection is not free. With one more level, a reader has to jump once more to learn which code actually runs; the call stack is one frame deeper when debugging; "find all the code that will execute" turns from a search into an inference.

So a pattern is not "the better way to write it". It is "a price worth paying when this piece of knowledge really will change". That conditional is the spine of the whole series.

[![Every pattern is a trade: remove one piece of knowledge, pay one layer of indirection](assets/posts/col-dpp-1-three-levels/ink-knowledge-trade.en.svg)](assets/posts/col-dpp-1-three-levels/ink-knowledge-trade.en.svg)

## One revision: no pattern class used

```python
DISCOUNT = {"normal": 1.0, "vip": 0.9, "staff": 0.7}

def price_of(order):
    return order["price"] * order["qty"] * DISCOUNT[order["type"]]

def checkout(order, notify):
    total = price_of(order)
    notify(order["email"], f"total: {total}")
    return total
```

```python
def test_vip_gets_ten_percent_off():
    sent = []
    order = {"type": "vip", "price": 100, "qty": 2, "email": "a@example.com"}
    assert checkout(order, lambda to, msg: sent.append((to, msg))) == 180
    assert sent == [("a@example.com", "total: 180.0")]
```

Against the earlier complaints:

- An unknown member type is now `KeyError: 'x'`, raised on the lookup line, with the offending value in the message. (Level two.)
- The test needs no mail server; it passes a lambda that records its arguments. (Level two.)
- Adding a member type is one more row in the table. Reports that need the same discounts call `price_of`. (Level three.)
- Changing the notification mechanism changes not one character of `checkout`. (Level three.)

There is the idea of Strategy here (`notify` is a replaceable behaviour) and the idea of a Registry (`DISCOUNT` is the single list of kinds), but there is no `class`, let alone a name like `NotifierStrategy`. **A pattern is an idea, not a class diagram.** In a language where functions are first-class, many patterns shrink to a parameter or a table. Episode four takes that all the way.

What is still unsolved should be said too: checkout still fails when the mail server is down. That is not a structural problem. It is a product decision, "does a failed email mean a failed checkout", and no number of patterns will answer it for you.

## The value of the names themselves

If a pattern so often shrinks to a parameter, why learn the names?

Because a name lets two people exchange an entire design in one sentence. One file in my notes is not code. `pack/Course 2/比較.txt` does one thing: it tells Template Method and Facade apart. Both are "one entry point that calls several steps", and the code looks alike. The difference the note records: Template Method "defines the skeleton of the algorithm" and "enforces the flow", with subclasses only adjusting a few steps; Facade "does not enforce an order", it merely folds a complicated subsystem into a simple interface and "does not change the subsystem's behaviour".

That difference cannot be seen in the shape of the code. It is in the **intent**. When I say "this is a Template Method", I am also saying "the order is fixed and you should not change it". The person taking over receives not just a structure but a constraint. That is a level-three tool: it manages knowledge between people, not between objects.

Conversely, a misused name is worse than none. Calling a global variable a Singleton does not make it a design.

## How the series runs

1. This episode: three levels, smells, coupling, why patterns exist.
2. [Principles](post:col-dpp-2-principles): what SOLID and the Open-Closed Principle actually say, how the Rule of Three differs from the Boy Scout Rule, decoupling techniques, the MVC family, and one acronym that often gets misread.
3. [When an object dies](post:col-dpp-3-lifetime): Python, C++ and C# release objects differently, so the same pattern breaks in a different place in each.
4. [One function, one dictionary](post:col-dpp-4-drivers): event-driven, data-driven and function-driven designs, and when not to use a pattern.
5. [Problems in practice](post:col-dpp-5-practice): over-engineering, testability, and whether the team can read it.

There is also a parallel series, the "atlas", which draws each pattern as a diagram, arranges them into a map of "which one to consult in which situation", and compares the patterns that look alike. That series answers "which one". This one answers "why, and whether".

## Limits

- DesignPatternPalace is a set of study notes, not a production system, and all of it is Python. When this series cites it, it cites "how I understood this at the time", not "this is fine in production".
- The examples in this episode are teaching-sized. A real checkout has transactions, idempotency and decimal money; none of that is touched here.
- "Three levels" is my way of organising things, not an industry-standard grading.

## What a senior engineer would ask

**Aren't smells subjective?**
Yes, and the original authors positioned them that way: heuristics, not metrics. What can be made objective is the consequence: how many files one requirement touched, how many copies of one piece of logic exist. "Which files are always changed together" in the version history is more accurate than anyone's nose.

**Aren't patterns just patches for missing language features?**
Partly. In his 1996 talk "Design Patterns in Dynamic Languages", Peter Norvig counted that 16 of the 23 GoF patterns become simpler, or invisible, in dynamic languages. The `notify` parameter above is an example. But "invisible" is not "absent": passing behaviour as a parameter is still making the decision Strategy makes, only without writing a class. The problem did not go away; the solution got cheaper.

**Should one level be finished before the next?**
No. Level-three questions can usually be answered late (the Rule of Three in episode two is about exactly that), but many level-two questions cannot be retrofitted: idempotency that was never written in, resources never released, error messages never kept. So level two comes first.

**Then why not get the structure right from the start?**
Because at the start you do not know which piece of knowledge will change. A structure built on a guess is foresight when the guess is right and an obstacle everyone has to walk around when it is wrong, and the odds of being wrong are not small. That is where the [next episode](post:col-dpp-2-principles) begins.
