When a bibliometric number is computed wrongly, nothing raises an error.

The report still prints; its numbers are just quietly wrong, and the people reading these reports are the university president and senior leadership. So before replacing any part of the old system I had to answer one question: while things are being replaced, how do I know the reports are not broken?

This is chapter two of "Taking over a legacy system nobody dares touch". [The previous chapter](post:col-lm-1-inventory) was about ordering: there was too much to finish in a year, so reports came first.

This chapter is about the four rules that followed: the old flow is frozen but still runs, reference answers are found first, the definition of "the same" is fixed in advance, and nothing switches during delivery week. In the last section I turn the same ruler on something I wrote myself.

One line of background for anyone who skipped the previous chapter: the old system is a C# and VB bibliometrics program of about 165,000 lines with almost no tests; the new platform is the research data platform I was building at the same time (internally called pyDMS), which turns hand-relayed report flows into resumable workflows on a web page.

## 1. Freezing: the old flow is untouched, but can run at any time

My first rule sounds passive: **leave the old flow alone for now.**

At that point a report could come out along two paths. One was the old flow: the one my colleagues already knew, heavy on manual steps, but delivering every period. The other was the new flow: the one I was connecting on the platform, one step at a time.

In every progress deck I put the two paths side by side, and the left side always carried the same line: "old flow: frozen, unchanged, still runs as usual".

Freezing means two things here.

The first is **not changing it**. The easiest mistake to make when the new one is half built is to "fix" the old one in passing, and end up with two things nobody has verified. Only an old flow that is left exactly as it was can keep serving as the way back.

With the agents I work with I put it more bluntly: experiment as you like in the parts still under development, but anything that feeds the final report stage has to be handled properly; report generation must not break again.

The second is **that it still runs**. This is the insurance for the whole effort: on any day the new flow fails to connect or fails verification, the report goes out through the old flow.

I wrote it explicitly on the deck: the dates on that progress table are when "the new technology is connected", not when the report is delivered. Report delivery is never delayed by my progress.

[![A status table of fifteen reports by six stages: each row is a report, each column one of understand the flow, connect to the new flow, port to Python, connect the module, trial run and handover, confirm the numbers; in late October the two ESI reports have all six cells done, the three WOS reports have reached the fourth, and the rest have not started](assets/posts/col-lm-6-strangler-order/ink-report-stages.en.svg)](assets/posts/col-lm-6-strangler-order/ink-report-stages.en.svg)

*The table I tracked progress with: one row per report, one column per stage. Every cell means "how far the new flow is connected", not "whether the report was delivered"; the reports were delivered as usual all along.*

My supervisor's own wording pointed the same way. In October, when he divided the production line into three stages with a colleague responsible for each, what he said was: if the new way does not work, use the previous method.

On the platform side I made "status" a field in code instead of something people remember. Every feature must declare its stage (in development, in testing, internal trial, released, frozen and so on) or it cannot register.

Anything marked frozen is collected automatically into a "frozen area" in the sidebar with its original location printed next to it; a frozen workflow cannot start a new run.

The reason for a freeze has to be written down too, along with **what would unfreeze it**. For example, one workflow runs two reports together; I froze it in September because it turns "change one flow" into "three flows move at once", and the condition for unfreezing is that the other two are each settled first.

A freeze without a written condition is something nobody can tell apart from abandonment a few months later.

There is one more thing that is easy to mix up with freezing, and I keep it separate on purpose: **"to be removed"**. Freezing says "how far along it is"; to be removed says "whether it should go".

A feature can be a released version and marked to be removed at the same time; a marked feature is not hidden and still runs, it just carries a small badge. The benefit shows in chapter three: when old code retires, all I have to do is put a label on it, not touch it.

## 2. Where reference answers come from

The old flow was kept. But keeping it is not enough; I have to be able to **check the new against it**. The problem: where are the answers in a system with no tests?

Over time I found three sources.

**The first: make the old system produce them itself.** This was July. Back then there was only one way to verify: a person clicks through the screens, exports Excel and compares by eye.

Reading the source, I confirmed one thing: the core of an analysis does not depend on the screens. So I wrote a separate, small command-line tool without any screen, going through the same run entry point the screens use, and writing the result to a file. Not a line of the old analysis code was changed; once changed, it would no longer be "the old system's answer".

[![Three-way verification: the old system's screens, the old system's command line and the newly written Python command line, compared pair by pair; first confirm the command line has not drifted, then run the large automated comparison, and finish with manual spot checks](assets/posts/col-lm-2-oracle/ink-three-way.en.svg)](assets/posts/col-lm-2-oracle/ink-three-way.en.svg)

*The verification design of the time. The order cannot be reversed: confirm the command line matches the screens first, or the differences found automatically cannot be attributed to either side.*

Then the comparison itself. Old and new read the same configuration, each computes, and after alignment they are compared cell by cell.

What worried me most here was not a red light but a **false green**: a setting the new side has not implemented yet, silently ignored, so that the run looks like a pass. So I split the outcome into five statuses; "not done yet" and "done wrong" are different things, recorded separately, and neither counts as a pass.

What counts as "equal" is fixed too: text must be identical; integers must be identical (50.0 and 50 are equal, 50 and 51 are not); only when both sides are decimals is a tiny tolerance allowed.

[![One configuration is given to both the old system and the Python rewrite, each produces its result, and the two are compared cell by cell; only a cell-for-cell match on both sides passes, while done wrong, not done yet, no baseline file and run error are all not green](assets/posts/col-lm-2-oracle/two-way.en.svg)](assets/posts/col-lm-2-oracle/two-way.en.svg)

*One configuration, run on both sides. Only "both sides match cell for cell" is green; the other four statuses are not.*

To be honest, this got only its first slice through at the time: 4 metrics by 10 years, 40 cells in all. The analysis modules were later set aside (the previous chapter says why), but the idea stayed, and every later replacement used the same move: the same input, one run on each side, compared cell by cell.

**The second: the old system's output for every period was already sitting in the database.** In October, when I ported the rule engine for authority control (mapping differently spelled institution addresses to standard codes), I realised the answers did not need to be generated at all: the old system's decisions for every period are stored.

I ran the Python port on the same period: out of more than 810,000 addresses, old and new differed in only 46, and each one has a traceable cause. The detail is in the [deep dive](post:col-lm-4-rule-core).

**The third: the reports delivered in the past.** The report line has no ready-made answers in a database, but it has reference reports produced earlier with C#.

In early October the WOS reports from the platform were compared cell by cell with the reference reports: at school level, 0 cells differed; at department level there were differences, each traced to its cause, such as units that had been merged into another unit, or the reference report filling in 0 when it found no data.

While looking for answers I learnt to ask one more question: **can this answer itself be trusted?**

Some of the old system's historical outputs were contaminated by known errors. So the comparison cases on the platform come in two standards. One is called "faithful": the expected value is the original system's real output, confirmed not to be contaminated by a known problem. The other is called "regression": simply an output frozen on some day, which can only prove "nothing changed since", not "it was right to begin with".

Both are useful, but they must not be mixed up. It goes the other way too: when an old answer is shown to be off, I update the current output to be the new reference answer and note why it was replaced.

By mid-December the platform had 32 such cases across 27 packages, 9 of them faithful. The design of this mechanism is in [another series](post:col-dp-9-parity).

## 3. The definition of "the same", fixed in advance

With answers in hand, what "the same" means still has to be agreed first. If that discussion waits until the day a difference shows up, every difference becomes an argument.

In the September decision record about redesigning the database I wrote the criteria down in advance; all three must hold:

1. For the same period's data, the outputs of the old and new lines are **identical row by row**. Compared with a tool, not by eye.
2. The Word reports printed downstream from the two outputs are **identical page by page**.
3. Every mismatch **has a stated cause**, and that cause is "the old one was wrong", not "we don't know".

The third matters most to me. In the record I left myself a reminder: a difference is not an error, but a difference that cannot be explained must be treated as one. The most dangerous thing in a migration is not breaking; it is quietly appearing not to have broken.

Working backwards from that criterion gives a few rules that sound a little counter-intuitive:

- **No tidying in passing.** While porting, misaligned whitespace, inconsistent capitalisation and oddly named columns are all off limits. Touch them and the ruler "old and new identical row by row" stops working.
- **Known errors are ported too.** The old system's rule engine handles a time range in a way that is wrong. I ported it as it is and built the fix as a separate switch, off by default. First prove it matches the old one, then use the switch to become better than it, with the way back always available.
- **Three steps.** Step one: move everything, with its original meaning, changing no logic. Step two: only then merge what is duplicated. Step three: only then refactor. The order cannot be skipped.
- **The number of checks cannot go down.** Every package has its own automated checks. After a refactor the count may only rise; the expected files used for comparison may not be edited by hand, and are updated only when the difference has a written reason.

These rules are also rules for the AI coding agents. An agent is very capable, but its most natural reaction is exactly to "tidy in passing". Only with "the same" fixed in writing does it know which things are not its to decide.

## 4. Cutting from the tail, not from the head

With answers and criteria in place, the next question is where to cut.

A report production line has roughly three stages: the front fetches data; the middle builds the database, imports and does authority control; the back computes the figures and prints the reports. The instinct is to replace from the head, following the direction of the data.

I chose the opposite: **cut from the tail.** There is one reason: "old and new compute the same thing" can only be verified while the old one is still alive.

If I replaced the import at the very front first, every number after it would change with it, and the old system could never again serve as the answer; that would be dismantling the ruler first. Replace the last stage first, and the data ahead of it is still produced by the old system as usual; the same input, computed once by each, can be compared.

So in October the progress picture read: the front and middle stages all run on the old path, and the back stage is already connected for five reports.

The database side follows the same order: read only first, then move the computation out and check against the answers, then write back by inserting only, then old and new in parallel for a full period, and only then stop the old. Every step can be stopped at; if any step goes wrong, stepping back gives a working system, with no separate recovery plan needed.

## 5. No switching during delivery week

The last rule has nothing to do with code and everything to do with the calendar.

By early October I had had enough of one thing: the report programs of two colleagues were copied into the platform and rewritten on my side, and every time they updated theirs I had to merge again. My words at the time were "I'm sick of fixing their code for them".

I had already worked out the better way to connect, and the plan was written: let them maintain the code in their own repos, and have the platform pull it.

But I marked that plan "written, not started". October is a delivery month, and that period's reports had to be produced for real with the features already on the platform. The risk of switching paths should not be loaded onto delivery week.

So in October I did one thing only: make the existing path solid. The new version's output went into a separate folder while the old flow kept producing and delivering as usual; the colleague responsible for acceptance compared old and new one by one and switched only after confirming the new version was usable.

In that period six report features on the platform were promoted to released. The plan to switch paths was scheduled only after the reports had gone out, and that is chapter three.

The same caution applies to every "first time". Verification always happens in an isolated test environment: a separate service, an identity that can only read the database, data in a temporary area.

As for the step that really writes to the database, on the new path it has still never really written. My intention is to verify it on a copied test database first: the first real write on the new path had better not happen in a production period.

## 6. The same ruler, turned on myself

It would be unfair to use these rules only on old code other people wrote. At the end of October they measured me.

For "mapping an address to an institution" the platform had two routes at the time. One was the old system's rule engine, which I had ported verbatim.

The other was something I had built the year before in my own desktop tool: following the old system's practice of flattening the dictionary into a tree table, extracted into Python, with matching that tolerates spelling errors added on top. The second was my own work, and of course I hoped it was the better one.

I asked an agent to write a decision report, with one requirement stated up front: be fair, do not lean towards me; where my design is poor, say so severely.

The report's conclusion: the old system's approach is right as engineering and has semantic problems of its own, but the route that gets more wrong is mine; of the extra matches my route produced, over ninety percent matched an institution with a different name.

So I froze my own route and wrote down three conditions for unfreezing it; the main line switched to the verbatim rule core, and my tolerant matching was demoted to "suggestions only, never a hit". The full story is in the [other deep dive](post:col-lm-6-strangler-order).

Admitting that my design lost to a program nearly twenty years old was not pleasant. But it was also what convinced me the method is reliable: it does not look at who wrote something, only at whether it matches.

## The method of this chapter, in one picture

[![Five steps for replacing one old part with a new one: the old part is frozen but still runs; the new part sits beside it; the same input runs once on each side and is compared cell by cell; the switch avoids delivery week and keeps a rollback switch; the old part is only marked to be removed, not deleted. If any step goes wrong, step back to the previous one](assets/posts/col-lm-2-oracle/lifecycle.en.svg)](assets/posts/col-lm-2-oracle/lifecycle.en.svg)

*Every replacement takes these five steps. Actual deletion is a sixth, and a separate decision.*

The method has blind spots, and I know of three. First, a cell-by-cell comparison only proves the new matches the old, not that the old was right; where the old system computes wrongly, the new one is wrong with it.

Second, for one kind of report figure, as far as my records go, there has been no number-by-number comparison "against the C# old system, same period, same parameters", because no such old output exists to compare with; it was checked against my colleague's Python port.

Third, coexistence has a cost: during the stretch when one job had two or three entry points, colleagues asked me "which one am I supposed to click?"

That is the rules. [The next chapter](post:col-lm-3-spec) applies them to a real report line: how colleague A's program went from loading the old system's DLLs to being a plugin on the platform, one step at a time.
