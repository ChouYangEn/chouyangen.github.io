A pattern is rarely misused by picking the wrong one. Three other ways are more common: too early, too many, and readable only by the author.

The first four episodes covered why patterns exist, how to read the principles, how a language shapes an implementation, and when a function is enough. This one closes the series with what actually goes wrong once they are in a codebase that many people work on and that will be changed for years, and how to bring those problems out in code review.

## What over-engineering looks like

In the table of smells in [the three-kinds-of-done episode](post:col-dpp-1-three-levels), the last row was "speculative generality". In code it takes a few fixed forms:

| Form | How to recognise it | The change it claims to guard against | The one question to ask |
|:--|:--|:--|:--|
| An interface with one implementation | `IFoo` and `Foo` come as a pair, with no second implementation and no fake in the tests | The implementation will be swapped one day | What is the second implementation? When? |
| A factory that makes one thing | `FooFactory.create()` contains the single line `return Foo()` | Construction will get complicated one day | What breaks if it is constructed directly now? |
| A layer that only passes things on | A method does one thing: call the same-named method one layer down | The layers will differ one day | What does this layer keep out? (Fowler calls it Middle Man) |
| A parameter nobody passes a second value for | Flags, options, strategy parameters, and every call site passes the same one | There will be other uses one day | Delete it; which test breaks? |
| A Singleton used to hide a global | `X.instance()` everywhere, and nobody uses it because "there may be only one" | None; it is just convenient | What happens if it is passed in as a parameter? |
| Everything driven by config | Changing behaviour means editing three YAML files, and nobody knows the legal values | Adjusting without changing code | Who edits these settings? How many times so far? |

Each has legitimate uses on its own. The trouble is that the "one day" never came, while the indirection is paid for daily by everyone who reads the code.

My own project has a list like this. ACA wrote its framework first: a delayed-event manager, a generic factory, an object pool, seven per-section checkbox event classes, none of them used by production code when I later took stock. They caused no bugs; what they caused is that everyone reading the code first has to decide "is this in use". Every component of the automation framework runs, but not one of ACA's own windows was registered with it, so its value to the product was zero ([the ACA retrospective](post:col-aca-6-retro)).

It is hard to spot because in review, over-engineering looks like care. Code with one layer fewer looks rougher; code with one more looks more professional. To bring the problem out, put the burden of proof in the right place: not "why not add it", but "what does adding it guard against".

## Pattern-itis

Just after learning a batch of patterns, there is a period of seeing places for them everywhere. That is normal and part of learning; the only problem is that it happens in a production codebase.

Symptoms:

- Classes are named after the pattern rather than what they do: `OrderStrategyFactoryManager`. The name tells you how it is done, not what is being done.
- A design discussion decides which pattern to use first, then goes back to look for the problem it solves.
- One requirement brings in two or three patterns at once, because "they are often used together anyway".
- Nobody can say where the version without it would break.

There is one remedy, and it is boring: before starting, write one sentence. **"This layer exists so that when ___ changes, ___ does not have to. That kind of change has already happened ___ times."** If all three blanks can be filled, the last one in particular with something other than zero, use it. If not, write the most direct version first. The Rule of Three in [the principles episode](post:col-dpp-2-principles) is another way of saying the same thing.

My own notes, DesignPatternPalace, are themselves an example to treat with care. Every file there was written in order to write out a pattern: the problem was set up for the pattern, not the other way round. For practice that is the right way to do it, but that direction (pattern first, problem afterwards) is exactly what must not be carried into work.

## Testability: a pattern is a seam, not a goal

In *Working Effectively with Legacy Code*, Michael Feathers uses the word seam: a place where you can alter behaviour without editing the code at that place. Tests need seams in order to swap out what is slow, nondeterministic or has side effects.

Many patterns happen to be seams, and that is the main way they help at level two (working safely and reliably). But the order has to be right: first ask what has to be swapped out to test this behaviour, and only then decide whether to add a layer. Using a pattern does not make code testable by itself, and some patterns seal a seam shut.

```python
from datetime import datetime, timezone, timedelta

class Clock:                       # version one: a global singleton
    _instance = None
    def __new__(cls):
        if cls._instance is None:
            cls._instance = super().__new__(cls)
        return cls._instance
    def now(self):
        return datetime.now(timezone.utc)

def is_expired(token):
    return Clock().now() >= token["expires_at"]      # the dependency is hidden inside the function
```

To test "does it count as expired at exactly the expiry instant", you have to make `Clock().now()` return a chosen time: patch the class, or give it a setter only tests use. Either way the test now knows the implementation's internals. And a singleton's state survives across tests; one test changes it and the next test's result depends on execution order.

```python
def is_expired(token, now):                           # version two: "now" as a parameter
    return now >= token["expires_at"]

def test_expires_exactly_at_the_deadline():
    t0 = datetime(2026, 1, 1, tzinfo=timezone.utc)
    token = {"expires_at": t0 + timedelta(minutes=5)}
    assert not is_expired(token, t0)
    assert is_expired(token, t0 + timedelta(minutes=5))
```

The second version uses no pattern at all, and its seam is the cleanest: the dependency is in the signature and the test needs no tooling. "What time is it" is decided once by the outermost caller and passed down.

[The object-lifetime episode](post:col-dpp-3-lifetime) covered when a Singleton dies; its more common cost is here: it takes the dependency out of the signature. Reading `is_expired(token)` does not reveal that it reads a clock, and so does not reveal that the same input can give different results.

The opposite direction goes wrong too. Tests for over-decoupled code look like this: build five mocks, set what each returns, call one method, verify the mocks were called in a certain order. That test checks "the code is written the way I wrote it", not "the behaviour is right". Refactor the internals (behaviour entirely unchanged) and every test breaks. When mock setup in a test is longer than the assertions, the boundaries have usually been cut too fine; go back, merge a few things, and test through a more outward interface.

Testing notes per pattern:

| Pattern | What is easy to test | What to watch |
|:--|:--|:--|
| Strategy / passing functions | Each strategy on its own; pass a fake at the point of use | Are there rules every strategy should obey? If so, write one shared test suite and run every implementation through it |
| Observer / events | The publisher: subscribe a fake handler and check what arrives | "What state the whole system ends up in after the event" needs separate tests; keep handler order out of assertions unless order is part of the spec |
| State / transition table | Can be enumerated | In the class version illegal transitions are scattered and easily missed |
| Command | Test execute and undo as a pair: do, undo, and the state must be as before | Undo depends on the state at execution time; out-of-order cases |
| Factory | Hardly needs testing by itself | If a factory needs many tests, the construction logic is too complicated, and that is the problem |
| Singleton | — | Must be reset between tests; cannot run in parallel |

[![Where the seam is: version one hides it inside the function, version two puts it in the signature](assets/posts/col-dpp-5-practice/ink-seam.en.svg)](assets/posts/col-dpp-5-practice/ink-seam.en.svg)

## Problems that only appear at run time

The cost of indirection was only one sentence in "Three kinds of done". Here it is broken down into what you actually meet:

- **Call stacks get longer and less informative.** Above the failing line sit ten frames of `invoke`, `dispatch`, `handle`. Event-driven code especially: the stack says "the bus called this", not who emitted it or why. Events need to carry their origin, or every debugging session is archaeology.
- **"Go to definition" stops at the interface.** To learn which implementation actually runs, you have to find where things are assembled. If assembly is scattered, or resolved by name at run time by a container, the question has an answer only when the program is running.
- **Errors move from compile time to start-up, then to run time.** A dependency-injection container with one registration missing is discovered at start-up (with luck) or on first use (without). A typo in a table-driven rule is discovered when execution reaches that rule. Each time a decision is deferred, you have to restore the checking the compiler used to do: validate the wiring at start-up, validate the whole table at load time.
- **Event cascades.** A's handler emits B, and B's handler changes state A is in the middle of using. Within a single thread that is already enough to go wrong; no concurrency required. The symptom is "this value changed between these two lines, and all there is in between is one `emit`".
- **Notifying while holding a lock.** The subject holds a lock to protect its subscriber list and calls handlers inside it; a handler calls back into another method of the subject that wants the same lock. This is Observer's classic deadlock under multithreading. Every notification snippet in "When an object dies" copies the list before traversing it; in a multithreaded version, the copy happens inside the lock and the calls outside it.
- **Order dependence gets hidden.** Two handlers subscribe to one event, and one comes to depend, unnoticed, on the other running first. Nothing happens until someone rearranges the order of module imports.

None of these is a reason "not to use it". They are what to be ready for once you have. A design assessed only for the flexibility it brings, and not for the above, has been half assessed.

## Whether the team can read it

This section is my own position: if other people cannot take over your work, something is wrong, and the problem lies in the code not reaching level three, not in the people taking it over.

The quality of a design has to count the people who read it. The same structure of Visitor with double dispatch is a clear idiom in a team where everyone has written a compiler, and in another team a black box nobody dares touch. Same code, different outcome.

This position comes from two prices I paid myself. The first is in [The Best Implementation Is Not the Most Perfect One](post:tradeoff-not-perfection): I wrote something I found elegant, a colleague who wanted to change one small behaviour first had to understand three layers of abstraction before daring to touch it, and in the end people either came to ask me or went around my design and wrote their own copy.

The second is ACA, which I wrote alone: eleven months later, the notes written for coding agents needed eight caveats to explain its events and state machines, and finding who emits and who listens still took grep ([the ACA retrospective](post:col-aca-6-retro)). The team includes your later self.

So when a team cannot absorb a pattern, I switch to something simpler that they can follow, even if it is less elegant on paper, and keep the original version in my notes until the team and the need are both there. What gets accommodated is the form of expression; correctness, security and keeping data intact are not accommodated.

Concretely:

- **Comment the intent, not the structure.** "This is the Strategy pattern" is useless; the class diagram speaks for itself. What is useful: "Shipping rules are added every quarter, so they are split into functions that can be added independently; to add one, add a row to `SHIPPING` and a test." That one sentence says why the indirection exists, which change it guards against, and how the next person should use it.
- **Name things in the domain's words.** `ShippingRule` is better than `ShippingStrategy`. Pattern names belong in design discussions and comments, where people exchange designs; in identifiers they only leak the implementation technique into every call site. Conventional suffixes (`Factory`, `Builder`, `Adapter`) are the exception, since readers already expect them.
- **Consistency matters more than optimality.** A codebase with three solutions to one kind of problem (events here, callbacks there, inheritance somewhere else) is reasonable in each instance, and together forces a reader to re-evaluate at every stop. Before introducing a new approach, check whether the existing one really falls short.
- **Introducing a pattern is a decision; keep a record.** It need not be long: context, options considered, decision, cost. Six months later, when someone asks "why is this layer here, and can it go", the answer should be found, not guessed.
- **Use a newcomer as the yardstick.** How well an extension point is designed shows in whether a new joiner can add a new kind without asking anyone. If so, the pattern is doing its job. If not, it only makes things comfortable for its author.

## Removing a pattern is refactoring too

Patterns are usually described as where a refactoring ends. They can also be where it starts. Fowler's refactorings include Inline Class, Collapse Hierarchy and Remove Middle Man, and Joshua Kerievsky's *Refactoring to Patterns* has one named Inline Singleton. Those exist because predictions go wrong: what was expected to change did not, and a structure with no work to do was left behind.

When to remove one:

- The extension point has existed for long enough and has only ever had one implementation.
- Every change in this area means changing the interface and its sole implementation together.
- A newcomer asks "what is this layer for" and nobody has anything more specific to say than "just in case".

Adding it was a bet placed with too little information; now that you know the direction will not change, withdraw the bet. [One function, one dictionary](post:col-dpp-4-drivers) said that upgrading from a function to a class is cheap; the other half belongs here: the sooner a wrong guess is noticed, the cheaper it is to remove, because few depend on it yet.

To persuade a team to remove one, I would bring countable things: how long it has existed, how many implementations it has, how many files each change touched over the past year, then try the removal once on a branch so everyone can see what is lost and whether any test breaks. That is a suggested practice; no such count was made in this series. Not every decision should wait, either: data formats, external interfaces and cross-service protocols are expensive to change and deserve thought up front; the internal structure of a process, given tests, is cheap to change and can wait until there is enough information.

## Seven questions to ask in review

The five episodes, gathered into things that can be asked directly in a code review:

1. **Which kind of change does this indirection guard against? How many times has it happened?** ("Three kinds of done", "Principles are not a checklist")
2. **What is the most direct version without it? Where does that break?** ("One function, one dictionary")
3. **Is each reference here ownership or acquaintance? Who disappears first?** ("When an object dies")
4. **Where do things that are subscribed, registered or put into a collection get taken out again?** ("When an object dies")
5. **To test this behaviour, what has to be swapped out? Can it be?** (This episode)
6. **When it fails, do the stack and the logs show who triggered it?** (This episode)
7. **How many places must the next person change to add a kind? How will they know which?** (Level three of "Three kinds of done")

For none of them is the model answer the name of a pattern.

## Back to the three levels

"Three kinds of done" said the same feature can be done in three ways: it works, it works safely and reliably, it works without breaking the team. After five episodes, where design patterns sit among those levels can be stated more exactly:

- At **it works**, they are superfluous and sometimes in the way.
- At **safely and reliably**, their contribution is seams and ownership: making things replaceable for testing, and giving "who is responsible for releasing this" a definite answer. But they do not handle failure for you; that is separate work.
- At **without breaking the team**, their contribution is twofold: gathering knowledge that will change into one place, and giving the team a shared vocabulary. This is also the only level at which they can do damage: gathering it into the wrong place, or a vocabulary only one person understands.

So the answer to "do I need to understand design patterns" is yes, and well enough to decide **not** to use one. Those who only know how to use them over-engineer; those who do not know them step on every kind of coupling afresh. A sufficient understanding is this: on seeing a structure, being able to say which piece of knowledge it removed, which level of indirection it added, who is responsible for its lifetime in this language, and whether this team can afford it now.

For looking up "which pattern to consult in a given situation", or telling two look-alike patterns apart, the parallel [design-pattern atlas](post:col-dpa-1-map) is arranged for that purpose.

[![After five parts: where design patterns sit in the three levels](assets/posts/col-dpp-5-practice/ink-pattern-three-levels.en.svg)](assets/posts/col-dpp-5-practice/ink-pattern-three-levels.en.svg)

## Limits

- There are no measurements in this series: no defect rates, no development speed, no performance figures. Every claim of "easier to maintain" is an inference built on countable things such as "how many places a change touches" and "how many jumps a reader makes", not an experimental result.
- The DesignPatternPalace cited here is a set of Python study notes, each file demonstrating with printed output, never tested by production load or maintenance by many hands. Its role in this series is a record of "how I understood this at the time".
- The section on whether the team can read it is a position, not a provable conclusion. The two experiences cited come from two other articles on this site and are not quantified; for different teams at different stages the reasonable answer differs.
- The multithreading parts (notifying under a lock, Singleton initialisation) describe only the shape of the problem; every example in this series is single-threaded.
