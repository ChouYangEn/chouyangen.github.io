This series is about rotten code. Engineers have a name for code that gets messier with every change until nobody dares touch it: a "mountain of shit" (屎山, *shi shan*). In private I call this series my "crap code series"; the formal name is Map of the Mess: marking, one by one, the ways of writing that slide a project into a mess, so people know where the mines are buried. This is an opinion piece: the examples are generic rewrites, and many are things I have written, or nearly written, myself, but this piece contains none of my real code.

It looks at the same material as another series, [Bad Smells and Negative Patterns](post:smell-and-debt-tools). That series is lists and judgement tools: how to spot a smell, how to tell deliberate debt apart, team habits, misused design patterns. This series asks only why to explain architecture through counter-examples, and how a pit grows step by step. The five pits below all appear in the lists over there; here I do not cover detection, only causes.

Why write it backwards? Because I have explained architecture the right way round so many times that I have started to feel a little uneasy about it.

## Architecture draws the boundary of creativity

Here is how I understand architecture and design patterns now: they are not there to dictate every line of code, but to **draw a range inside which people can mess around without worry**.

When module boundaries are clear, however you write inside a module cannot blow up anyone else; when the direction of dependencies is fixed, you can swap out the lower layer without the upper layer knowing; when data going in and out has a contract, you can compute however you like in the middle.

Architecture governs up to the boundary. Inside it is "reasonable code", and there is no need to keep abstracting layer upon layer. This is also something I learned in [The Best Implementation Is Not the Most Perfect One](post:tradeoff-not-perfection): if a function and a dictionary are enough, there is no need to write an event bus. Architecture drawn too tight is a disease of its own.

But here is the problem: "inside the boundary you can mess around without worry" is often taken to mean "anything goes".

## So why write bad code

Because a boundary described only from the front never becomes clear.

Say "modules should be highly cohesive and loosely coupled" and nobody objects, and nobody learns from it how to write tomorrow's code. But point at a piece of code and say "this, three months from now, will turn into that", and everyone gets it. A positive principle is one blurry line; negative cases are concrete pits outside the line, one by one. My hypothesis: mark enough pits and the line surfaces on its own.

This is what I call reverse convergence: instead of defining what perfect looks like, collect the ways of writing that clearly do not work and close in from the outside, squeezing out roughly where the space of "reasonable code" lies. On one side of the diagram are the pits of drawing too tight, on the other the pits of letting go too loose; this piece marks only the five on the too-loose side, and cannot yet draw the line in the middle.

[![Converging from both sides: the pits close in on where "reasonable code" lies](assets/posts/col-scrap-1-reverse/ink-boundary.en.svg)](assets/posts/col-scrap-1-reverse/ink-boundary.en.svg)

## Five pits first

This is only the opening, so I picked the five that most easily grow out of a "this will do for now" mindset.

### 1. The god function: one function does everything

It starts as a plain `handle_order()` that reads the parameters, looks up data and calculates a discount. Later it has to send an email, so that goes in; it has to write a log, so that goes in; one customer needs a special case, so one more `if`. Six months on it is three hundred lines, with six responsibilities and a dozen flag parameters.

Why it slides toward a mess is simple: **every addition is the cheapest choice at the time**. Splitting something out means thinking up names, thinking up an interface, changing the callers; stuffing it in just means finding a place to insert a block. Each step looks reasonable on its own; added up, you have something nobody dares touch.

### 2. Copy and paste, then each copy grows up on its own

The same validation logic is copied to a second API, then to the admin back end, then to a batch script. At the moment of copying it is perfectly right; the trouble comes later: one copy changes its rule for a new requirement, now three copies have three different rules, and nobody knows which one is right.

Duplication itself is not necessarily bad. In [Vertical First, Then Horizontal](post:vertical-then-horizontal) (build a feature end to end first, and extract the shared part only after two or three repeats) I even encourage you to copy once first. What is bad is **that after copying, nobody remembers they were once the same thing**. The moment they diverge, it turns from debt that can be repaid later into debt that grows interest by itself.

### 3. Invisible global state

A `cache = {}` at the top of a module, a `config` object imported everywhere, a Singleton anyone can change. The upside is convenience: whoever needs it just reaches for it.

The cost is that every function's behaviour quietly gains an input that is not in its parameters. A test has to set up the global state before it can run, two tests running together contaminate each other, and change the execution order and the result changes. Worst of all, the place where the bug shows up and the place where the state was actually broken can be ten files apart.

### 4. Coupling where everything knows everything

A UI component reads database column names directly; the billing module knows which queue the notification module uses internally; two modules import each other. Change one file and you always have to change three others, and it is always the same three.

In [Three kinds of done](post:col-dpp-1-three-levels), the opening piece of my design-pattern series, I wrote that coupling is "A has to know something about B in order to work". What marks this pit is that the knowing goes too far, and it is knowledge that **did not need to be known**. At first it was just reaching for the quick way; in the end nothing anywhere in the system can be moved.

### 5. Swallowing errors

`except: pass`, an empty `catch {}`, or failing and returning an empty value so the caller has to guess. At the time of writing, the reasons are plentiful: "this is unlikely to fail", "just get it running first".

This pit is especially treacherous because it **does not make the code ugly**; it makes the code look clean and steady. Until one day half the data is missing, and you trace back from the report to a `pass` written three years ago that says nothing. The other pits make changes expensive; this one makes problems invisible.

## How this differs from "deliberate technical debt"

Someone is bound to ask by now: in [Leaving Technical Debt on Purpose](post:tech-debt-deliberate) I said it is fine to leave things for later, so do these pits count?

I still think so, but let me put it more firmly: **technical debt is not an excuse to leave rubbish on purpose and say you will fix it in the future.** Deliberate debt has three conditions: it was chosen, it was written down, and there is a time to repay it. For the five pits above, if you saw it, chose it and wrote down "extract it when a third place needs it", that is debt. If it is only because there was no time, nobody wanted to touch it, and it still runs, then it is not debt; it is a mountain of mess that has not collapsed yet.

So this series sits between two older pieces:

- One side is "do not chase perfection" from "The Best Implementation Is Not the Most Perfect One": architecture drawn too tight, abstracting for needs that have not appeared, is also a disease.
- The other side is "debt is not an excuse" from "Leaving Technical Debt on Purpose": letting go too loose, dressing up every bit of laziness as "deal with it later", always ends in repaying at a higher price.

I still agree with both, but each says only half, so the pits on both sides need marking, to find a path that can be walked in between. This piece marks the "too loose" side; the "too tight" side (for example, three layers of Strategy for one `if`) is already covered, seven kinds of it, in the bad-smell series piece [Misusing Advanced Syntax and Design Patterns](post:smell-3-pattern-misuse).

## What comes next

This series has only this one piece so far. The plan is one pit per piece, written more concretely: what it looks like at first, at what point it starts to turn, what signals let you see it earlier (some tools catch it, some you can only catch by reading), and when it is actually acceptable.

I do not intend to produce a list of banned things; that would lead straight back to chasing perfection. Every pit has a situation in which it reasonably exists; what I want to make clear is that when you stand at the edge of a pit, you know it, and you chose it.
