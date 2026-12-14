The [previous episode](post:col-dpp-1-three-levels) concluded that a pattern removes one piece of knowledge and adds one level of indirection, and that the trade only pays when that knowledge really will change.

So how do you know which piece will change? Principles are earlier engineers' rules of thumb for that question. The trouble is that they are often memorised as a checklist and then applied to every class. This episode takes apart the most-cited ones: what each was originally saying, how far it applies, and whom to listen to when two of them disagree.

## SOLID: five principles, one sentence each

| | Principle | In one sentence | The commonest misreading |
|:--|:--|:--|:--|
| S | Single Responsibility (SRP) | A module should have only one reason to change | "A class should do one thing", followed by a hundred three-line classes |
| O | Open-Closed (OCP) | Add new behaviour by adding code, not by modifying code that already runs | Everything must be extensible |
| L | Liskov Substitution (LSP) | Wherever the supertype is used, substituting a subtype leaves the program correct | Matching method signatures are enough |
| I | Interface Segregation (ISP) | Do not force a client to depend on methods it does not use | One interface per method |
| D | Dependency Inversion (DIP) | High-level policy does not depend on low-level detail; both depend on abstractions | Every class gets an interface |

A few points that need to be stated precisely:

- **The "reason" in SRP is a person.** Robert C. Martin later rephrased it as "a module should be responsible to one actor". The `checkout` of the last episode was modified both because "the membership scheme changed" (the business) and because "the notification mechanism changed" (the platform). That is the violation. "It does two things" is not the test; "it changes for two groups of people" is.
- **LSP is about behaviour, not types.** Barbara Liskov and Jeannette Wing's 1994 definition is behavioural subtyping: a subtype may not demand more (preconditions cannot be strengthened), may not promise less (postconditions cannot be weakened), and may not break the supertype's invariants. A read-only list that inherits from `list` and raises in `append` passes the type checker, and breaks every caller that believed it had a `list`.
- **What DIP inverts is who owns the interface.** The point is not whether an interface exists but that it is shaped by what the high level needs, with the low level conforming. Last episode's `notify(to, msg)` has the shape `checkout` needs, not the shape `smtplib` offers.

## The Open-Closed Principle: you cannot be closed against every change

OCP has two versions. Bertrand Meyer's original relies on inheritance: once published, a module is not changed; to change it, inherit from it. Robert C. Martin later recast it into the version now in circulation: depend on abstractions, and add implementations through polymorphism.

One thing is easy to miss in both versions: no program can be closed against every change, so the designer must choose which kind of change to be closed against. Choose wrongly and the abstraction is pure cost.

Take a report exporter:

```python
from typing import Protocol

class Exporter(Protocol):
    def export(self, rows: list[dict]) -> str: ...

class CsvExporter:
    def export(self, rows):
        return "\n".join(",".join(str(v) for v in r.values()) for r in rows)

class JsonExporter:
    def export(self, rows):
        import json
        return json.dumps(rows)

def report(rows: list[dict], exporter: Exporter) -> str:
    return exporter.export(rows)
```

A new format is a new class; `report` does not move. In the direction of "new formats" it is closed.

But if the next requirement is not a new format but "every format also needs a `content_type()`", every class has to be opened and edited. In the direction of "new operations" it is wide open.

The code is not wrong; this is a structural dilemma: organise code by kind, and adding kinds is cheap while adding operations is expensive; organise it by operation (one function that `match`es over all kinds), and adding operations is cheap while adding kinds is expensive. Philip Wadler named it the expression problem in 1998. The Visitor pattern flips the axis: adding an operation becomes cheap (write one more visitor), at the price that adding a kind means editing every visitor. (The Visitor in my notes only reaches the smallest shape; it has not reached the step of "one visit method per kind", and that step is exactly where a full Visitor pays its price.)

So before applying OCP, answer this: **what will there be more of here, kinds or operations?** When you cannot answer, the honest move is not to close anything yet.

Incidentally, closing the same direction does not require classes:

```python
import json
from typing import Callable

EXPORTERS: dict[str, Callable[[list[dict]], str]] = {
    "csv": lambda rows: "\n".join(",".join(str(v) for v in r.values()) for r in rows),
    "json": json.dumps,
}

def report(rows: list[dict], fmt: str) -> str:
    return EXPORTERS[fmt](rows)
```

A new format is a new row in the table, and `report` still does not move. This satisfies OCP just as well, because OCP is about where a change lands, and prescribes no syntax.

## The Rule of Three and the Boy Scout Rule: two different rules

These two are often mentioned together because both concern "when to tidy code". They answer different questions.

**The Rule of Three** comes from Don Roberts, quoted by Martin Fowler in *Refactoring*: the first time you do something, you just do it; the second time you do something similar, you wince at the duplication but do it anyway; the third time, you refactor.

It answers: **when should duplication be extracted.** The reason is information. Two examples are not enough to tell which parts are truly common and which only happen to match; an abstraction drawn through two points tends to be stuffed with parameters and flags once the third example arrives. Sandi Metz put it more bluntly in 2016: duplication is far cheaper than the wrong abstraction. Once people depend on a wrong abstraction, removing it costs more than never extracting would have.

I made one decision by this rule on the research data platform. When the human-review page first appeared, I only left a reserved slot in the shared SDK, noting where it first appeared and how many more cases were needed, without defining an interface; only when the same shape appeared a third time, with five features growing a "hand to a person what the program dare not decide" step within two weeks, did it become a formal interface. The cost is recorded in that episode too: until then five copies were written separately, each missing one thing, and one of them treated an unreadable progress file as empty and wiped everyone's review progress ([the human-review episode](post:col-dp-8-human-check)). The Rule of Three assumes you can see all three copies, so on the second copy I note in both places where the other one is.

**The Boy Scout Rule** is Robert C. Martin borrowing the scouts' campsite rule: leave the campground cleaner than you found it. In code: check it in a little cleaner than you checked it out.

It answers: **who cleans up, and when.** Everyone, a little, each time they pass through: rename a vague name, split an overlong function, delete code nobody uses. It needs no scheduling and should never grow into a ticket of its own.

| | Rule of Three | Boy Scout Rule |
|:--|:--|:--|
| The question answered | When to abstract | When to clean |
| Trigger | The same structure appears a third time | Every time you pass through |
| Size of the action | May change the structure | Small; does not change the structure |
| Guards against | Abstracting too early | Slow decay |

The two do not conflict, but watch for one misuse: taking the Boy Scout Rule as licence to "extract any duplication you happen to see". That does, in the name of cleaning, what the Rule of Three says should not be done yet. Incidental cleaning should make the code easier to read, not add a layer to it.

The Rule of Three has an exception too. If what is duplicated is **a rule that must not go wrong** (a permission check, rounding of money, input sanitising), fold it into one copy the second time, or put it in a single place from the first. The reason has nothing to do with line counts: two copies drift apart, and the difference is the vulnerability.

There is also a name collision: C++ has a Rule of Three that says something entirely different (if you write any one of the destructor, copy constructor or copy assignment operator, you usually need all three; since C++11, with moves, it became the Rule of Five, alongside the "better to write none" Rule of Zero). That rule is about object lifetime, and the [next episode](post:col-dpp-3-lifetime) runs into it.

## Decoupling techniques: what each removes and what it costs

The last episode said coupling is "A knows something about B". Decoupling techniques can be laid out by which kind of knowledge they remove:

| Technique | A no longer needs to know | A still has to know | Cost |
|:--|:--|:--|:--|
| Interface / Protocol | The concrete type | The method signatures and their semantics | One more contract to maintain |
| Dependency injection (via constructor or parameter) | How to build it, where to get it | What it needs | Responsibility for assembly moves up; somewhere, things still have to be wired |
| Callback / higher-order function | What happens next | When to call and what to pass | The flow can no longer be read top to bottom |
| Events (publish/subscribe) | Who is listening, and how many | The event's name and contents | "What happens after this is emitted" takes a search to find out |
| Message queue | Whether the other side is up, and on which machine | The message format | Asynchrony: ordering, redelivery and duplicates all need handling |
| Data (config files, tables) | The content of the rules | The format of the rules | Errors move from when you write the code to when it runs |
| Facade / adapter layer | The other side's internals and vocabulary | Your own vocabulary | One more layer to keep in step with the other side's versions |

Going down the table, A knows less and less, and "what will actually happen" becomes harder and harder to read straight off the code. No row is the best. For two classes in the same file, changed together and tested together, a direct call is the best degree of decoupling: none.

[![Decoupling techniques as a ladder: lower rungs know less, and the flow gets harder to read](assets/posts/col-dpp-2-principles/ink-decoupling-ladder.en.svg)](assets/posts/col-dpp-2-principles/ink-decoupling-ladder.en.svg)

## MVC and its relatives

MVC was proposed by Trygve Reenskaug in 1979 at Xerox PARC, for Smalltalk. The knowledge it separates is this: **domain data should not know how it is displayed.** Every later variant reassigns "where view state lives" and "who pushes model changes onto the screen".

| Architecture | Where view logic lives | How the View updates | Does the View know the Model | The easily tested part |
|:--|:--|:--|:--|:--|
| Original MVC (Smalltalk) | The Controller handles input | The View observes the Model directly (Observer) | Yes | Model |
| Server-side MVC (Rails, ASP.NET MVC; Django calls it MTV) | The Controller handles one request | Regenerated per request; no ongoing observation | Reads it through a template | Model, Controller |
| MVP | Presenter | The Presenter sets it through a View interface | No; it only passively takes what the Presenter sets | Presenter (with a fake View) |
| MVVM | ViewModel | Data binding | No, only the ViewModel | ViewModel (no UI needed at all) |
| Unidirectional data flow (Flux, Redux, Elm's MVU) | A reducer / update function | The state changes and the whole View is recomputed | It only receives state | Pure functions |

Several points that are often confused:

- The "MVC" of server-side frameworks is not the MVC of Smalltalk. A request comes in, a page is produced, it ends; no living View is observing the Model, so the Observer relationship at the heart of the original does not exist. What is borrowed is the division of "three kinds of responsibility kept apart".
- MVP and MVVM differ in the update mechanism: in MVP the Presenter **commands** the View to change, in MVVM the View **binds** to the ViewModel and follows it. On a platform with a binding mechanism MVVM is the economical one; forcing it onto a platform without one produces a home-made binding system that is hard to debug.
- These architectures are **compositions** of patterns, not another kind of pattern. In the original MVC the View observing the Model is Observer, the relationship of View and Controller is Strategy, and nested Views are Composite. That analysis is the GoF book's own.
- The commonest practical problem is that all the logic flows into whichever layer is most convenient, yielding a huge Controller or a huge ViewModel. The architecture provides three drawers and does not say how much each may hold.

[![The MVC family: each variant redistributes where view state lives and who pushes changes to the view](assets/posts/col-dpp-2-principles/ink-mvc-family.en.svg)](assets/posts/col-dpp-2-principles/ink-mvc-family.en.svg)

A side note: "MVCC" occasionally comes up in architecture discussions. The accepted meaning of the acronym is Multi-Version Concurrency Control, the database technique that keeps reads and writes from blocking each other, used by PostgreSQL and MySQL's InnoDB; it is not a variant of MVC. I have not found a UI architecture called MVCC, so when I hear it, I first ask which one is meant.

## When principles disagree

- **OCP versus YAGNI.** OCP says to leave extension points; YAGNI (You Aren't Gonna Need It) says not to build what is not needed now. The Rule of Three referees between them: until there are three actual examples, listen to YAGNI.
- **DRY versus decoupling.** Extracting code shared by two modules into a third couples both of them to it. If the two pieces merely happen to look alike today and will change for different reasons, extracting them manufactures coupling. DRY originally says "every piece of **knowledge** has a single representation", not "every piece of **text** appears once".
- **SRP versus readability.** The finer the split, the simpler each piece, and the more a reader has to reassemble in their head.

## Limits

- The historical attributions in this episode (years, originators) follow the commonly cited literature; I did not go back and reread each original paper.
- Definitions of the MVC variants differ between communities; the table is what I take to be the most common reading.
- "No UI architecture called MVCC could be found" is my conclusion after looking, not proof that none exists.

## Next

Up to here, every discussion has assumed the objects stay around. But when does the object an Observer subscribed to disappear? Is the reference a Command holds still valid? Who releases what a Factory produced? Python, C++ and C# answer these differently, and the answers directly change how a pattern should be written. The [next episode](post:col-dpp-3-lifetime).
