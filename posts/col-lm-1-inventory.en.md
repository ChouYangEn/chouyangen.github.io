In July 2026, in a lab at National Taiwan University, I took over a legacy system nobody dared touch. It computes the university's paper and patent statistics; a dozen or so reports come out of its process every year, and the people who read them are the university president and senior leadership.

Soon after I took over, my supervisor and I discussed internally whether all of it, ten years of accumulated legacy, could be dealt with within one year. My judgement at the time was that it could not, so I decided to start with what mattered most.

This series is about what came after that judgement. I did not treat it as one rewrite to be finished in one go. I treated it as three questions, answered one at a time:

1. **Which part goes first?** This chapter. There was too much, so how did I order it, and how did I turn "not doing this" into a written decision as well?
2. **How do the reports stay correct while things are being replaced?** [Chapter two](post:col-lm-2-oracle). How the old flow was frozen, where reference answers came from, and why nothing switches during delivery week.
3. **How does the old code actually retire?** [Chapter three](post:col-lm-3-spec). How one colleague's program went from loading the old system's DLLs to being a plugin on the platform, step by step, until six report workflows were switched over with not one cell different between old and new.

The three chapters are enough to know how the whole thing was done. For the technical detail there are two deep dives: [how eighty thousand rules were ported verbatim into Python](post:col-lm-4-rule-core), and [why unlisting, freezing and deleting are three different things](post:col-lm-6-strangler-order).

Three things before I start. First, I am a research assistant; what gets done on this line, in what order, and how it is accepted are my decisions, and much of the code and documentation was implemented with AI coding agents.

Second, I do not name colleagues: they are colleague A, colleague B and so on; host and database names are left out too. Third, I keep only the few numbers that matter most, and they come from the slide decks, decision records and commits of the time.

## 1. What I took over

First, how big it was, because every later decision was forced by that size.

The main character is a legacy bibliometrics system: a desktop program in C# and VB, about 165,000 lines in a little over a thousand files and close to 30 projects, with 42 analyses on its screens.

Its oldest piece is a rule parser handwritten in 2007, and its database structure was designed in 2016. It has almost no tests and no documentation.

It does not stand alone. Around it there were:

- An authority dictionary that librarians have maintained by hand for twenty years. Authority control means this: one university appears in paper address fields in dozens of spellings, and all of them must map to one standard code; attributing every paper to the right institution in a report depends on this dictionary.
- A desktop matching tool I had written in Python the year before, a little over forty thousand lines ([another series](post:col-aca-1-why) is about it).
- A web-based data management system, also in C#.
- A report production line: 15 reports a year, and between fetching the data and printing the Word document there are 45 points where a person has to act, downloading files, importing into a database, correcting records one by one.

And people? The platform project team was four people (me and three colleagues), each on one main line, with tasks assigned by me.

Mine is the platform: in the same month I took over, I started building an internal research data platform (we call it pyDMS; [another series](post:col-dp-1-workflow) is about it) that turns these hand-relayed report flows into workflows on a web page, where progress is visible and a run can be resumed. "The platform" below always means this one; when legacy code moves, this is where it moves to.

The hard part was not the size. It was three things stacked together: **no tests** to tell me whether I had broken something; **no documentation** to tell me what depends on what; and computations that only run on one particular machine, operated by one particular person, and that drop and rebuild whole tables while they run.

Nobody dares touch something like that.

## 2. Why I judged a year was not enough

Soon after I took over, an internal discussion turned to whether all ten years of legacy could be dealt with within one year.

It was a spoken discussion with no written record, so I give only what I remember: my judgement was that it could not be done in a year, so I decided to start with what mattered most. The judgement and the decision were my own.

That judgement was not bargaining. This is how the sums looked in my head at the time:

- **Volume.** The main program alone is well over a hundred thousand lines, with three more systems beside it and a production line of 45 manual steps.
- **Nothing to check against.** Without tests, nothing could tell me that the new code computes the same thing as the old. A wrong bibliometric number raises no error; the report still prints, with numbers that are quietly wrong.
- **The reports will not wait.** Fifteen a year, each with a fixed due month. During the year of my rewrite, the old flow would still have to deliver every month.
- **People.** All four people on the team were already fully booked; nobody could put their reports down to accompany a rewrite.

So what I proposed was not "no" but another way of doing it: **all of it gets done, but in different time slots.**

Start with what most people use and what can least afford to break; make every step deliver something, so my supervisor can see we really are moving towards the new; and if any step goes wrong, stepping back still leaves a working system.

The same question came back once more in another form, and this time there is a record. In September my supervisor asked for the database tied to the old system to be "redone entirely".

I began by admitting his reasons hold: the structure was designed ten years ago for C#, the same paper identifier has two different types in two tables, and every query has to pad zeros to make them match; keeping it means paying interest forever. But the reasons against redoing it in one go hold as well: those databases are read at the same time by the old system, by reports already in production, and by colleagues' Excel flows.

Change the structure and what breaks is not a program but a report, and nobody finds out until the due date.

In the decision record of the time I wrote this sentence:

> Changing the database structure before that proof exists is betting this year's reports for the president.

"That proof" means a way to show that old and new compute the same thing. At the time there was none. So I split the database redesign into five steps: read only first, then move the computation out and check it against the old answers, then write back by inserting only, then run old and new in parallel for one full period, and only then stop the old. Every step is a place where we can stop and still have something to hand over.

Looking back, both times I gave the same answer: not "we won't", but "we won't gamble".

## 3. Before doing anything: knowing what I had

Before ordering anything I had to know what was actually in my hands. For the first two weeks I changed no analysis code at all. I only took inventory.

I read along two lines at once. One followed the main flow from the program's entry point: start, pick a mode, submit, run, output; about seven files gave me the skeleton.

The other read no logic at all: it parsed the project settings and counted who is depended on by the most projects. The first line told me how the system moves, the second where I must not move carelessly.

[![A layered dependency graph: analysis programs on top, services in the middle, shared libraries at the bottom, with lines showing only who references whom; the shared library at the bottom right, depended on by the most projects, is the foundation of the whole system](assets/posts/col-lm-1-inventory/dep-graph.webp)](assets/posts/col-lm-1-inventory/dep-graph.webp)

*The dependency graph from the first week of inventory. The shared library at the bottom right, depended on by the most projects, was originally named after a person; here it has a role name.*

The most glaring cell in that picture is the shared library everyone stands on: 13 of 17 settings files reference it, pinned to 5 different versions.

Halfway through, I found something more urgent. The newest project files pointed at several source files that were not in version control; they existed only in the working directory of one computer, 7 source files and 3 resource files in all.

The in-house packages were the same: on one machine only. The day that computer failed, this system could never be built again.

So my first real action was not writing code. It was **rescuing the only copies**: committing those files to version control and tagging the state for handover.

Only then did I clear the noise: over fourteen hundred files that the compiler generates automatically had been committed by mistake, and I stopped tracking them while leaving the files on disk and the history untouched.

Why not rewrite the history and make the repository clean? Because every existing branch and remote would stop matching, and this old system was about to serve as the "reference answer": I would be using its output to check whether the new code is right. Being able to go back mattered more than a small repository.

The inventory documents were produced with AI assistance, so I checked them item by item against the source: the number of analyses is the number actually registered on a screen, not the number of files in a folder.

The checking turned up problems beyond the documents, such as an analysis that had been written but never put on a screen. I changed none of them; I only wrote them down. The old analysis logic was written by my predecessors, and until I had a way to prove "still correct after the change", I was not going to touch it.

## 4. How to order it: who uses it, and which month is it due

With the inventory done, my first ordering was an engineer's ordering: **start with the most independent, cheapest part.** A single analysis touches the least, so it moves first; the foundation everything depends on moves last.

Following that order, I did two things in July.

The first was getting the old system to emit its own reference answers. While tracing the main flow I found an ancient command-line interface still alive inside the old system, and it rewrote the plan: instead of rewriting everything from the screens down, first make the old system run without its screens, take its output as the answer, then write a Python version and check it.

This later became the verification backbone of the whole series; [chapter two](post:col-lm-2-oracle) goes into it.

The second was counting what there was to port. The screens of the three analysis modules offer about 278 tickable options, each written on its own. Copying 278 items would mean writing the old system's repetition all over again.

I went back to the source and split every option into three things: how it fetches, how it computes, and which table it reads. Split that way, they turned out to be just 9 parameterised operations (count, list, proportion, rank, average and so on), plus a list of exceptions that did not fit.

I had first built a taxonomy, layered too finely, and removed it myself two days later.

[![About 278 on-screen options, each split into how it fetches, how it computes and which table it reads, converge into 9 parameterised operations; graph analyses are listed as exceptions, and below is the implementation status of the time: only the computation modules and one verified slice exist as code](assets/posts/col-lm-3-spec/nine-ops.en.svg)](assets/posts/col-lm-3-spec/nine-ops.en.svg)

*278 options folded into 9 operations. It is a specification, not code.*

In the deck at the end of July my verdict on myself was: the inventory is still incomplete, but within limited time, move quickly in small modules and make reasonable progress.

Reading it now, there is already some unease in that sentence: I was working carefully, without being sure it was the part most worth working on.

Then, in early August, I drew a different picture, and it overturned that ordering.

That picture was not about code. It was about **people**: for each part, how many people actually use it. The result was plain.

The 42 analyses I had spent a month preparing the ground for are there for assistants who cannot write SQL, and they are rarely used; what somebody uses every month, each with a due date, is the reports.

The engineer's ordering asks "which part is easiest to port". But what my supervisor wants, and what the university wants, is for the reports not to stop. So I replaced the whole order:

[![Priority map: tier one, the annual reports, goes first because the most people use them and the due months are fixed; tier two is authority control and data preparation upstream of the reports; tier three, the general analysis modules, is rarely used, so its specification is frozen and set aside; tier four, redesigning the database, comes last and only once its conditions are met; a few reports are explicitly left on their current process](assets/posts/col-lm-1-inventory/priority-map.en.svg)](assets/posts/col-lm-1-inventory/priority-map.en.svg)

*The ordering I ended up using: by "how many people use it and which month it is due", not by "which part is easiest to port".*

The new order puts three report lines first: the ESI reports, the WOS reports (both are university reports due in fixed months every year), then the institution-name authority table used for NTU Ranking. Only after those three come the analysis modules.

In the plan I noted explicitly that this order **conflicts with the technical dependency order, and deliberately so**. Technically the bottom layer should come first; by need, the report due soonest comes first.

I own the cost too. Of what I did in July, the reference-answer tool got only its first slice through, and not one of the 9 operations in the specification became code. The analysis modules were marked "being handed over, specification frozen" and then set aside.

That month was not wasted: the whole verification method survived. But had I drawn the usage picture a month earlier, the order would have been better.

That was my first lesson here: **ask who uses it before asking how to move it.**

## 5. Writing down "not doing this" as a decision

The hardest part of ordering is not deciding what goes first. It is daring to write down "not now". What is not written down does not go away; it becomes the part everyone privately assumes "somebody must be handling".

So I gave every "not doing this" its own black and white:

- Of the 15 reports, a few groups are explicitly marked "no rush to bring onto the platform; keep the current process".
- My own desktop matching tool was inventoried item by item into 55 features, 16 of them marked "not ported".
- The database redesign was written up as a decision record that "states the direction and conditions only; no work starts under this record".

I also fitted myself with a brake. In early October I looked back and admitted that I really do drift sometimes, building mechanisms for a later stage while the current stage only asks for "each feature usable on its own".

Since then, before adding any mechanism I ask myself a few questions, the most important being: **if I don't build it, will one of the 15 reports fail to come out?** If I cannot answer, it waits.

By December this idea had become a rule on the platform: a feature counts as "in use" only if the handover slide decks mention it, and everything else is first marked "to be removed". Under that rule sixty-odd features and five workflows were marked at once.

A mark is only a mark: nothing is hidden, nothing is blocked, not a line of code is deleted. Its use is to let "things nobody uses" surface on their own, and to give anyone still using one the chance to speak up.

## 6. Looking back: a year really was not enough

This chapter started with the judgement that a year was not enough, and I can check it against what actually happened.

First, the part the order got right. After the switch to reports first, the two ESI reports ran to completion on the platform in mid-September and the colleague responsible for acceptance confirmed the figures; October was a delivery month, six report features on the platform were promoted to released, and that period's reports went out as usual.

Then, time. The last stage of the report line alone (computing the figures and printing the reports), from the first time a colleague's program was taken into the platform to all six workflows being switched, took three months; that is the story of [chapter three](post:col-lm-3-spec).

The first two stages of those same workflows have, as I write, not yet been run by anyone on the new path. Of the five steps of the database redesign, the fourth has not started. At the early-October count, 8 of the 15 reports had not been started.

So, looking back, all of it within a year really could not be done. I do not count that as failure.

In November I wrote in another decision record that in industry, too, nobody really fixes all of the legacy. What can be done is to get the most important lines standing firmly first, and to give everything else a status, an order, and someone who knows where it is.

One limit I should state plainly: my only evidence that the order was right is that every period's reports went out as usual, plus the comparison results in the next two chapters. Whether following the technical order would in fact have been faster, I have no way to run as a controlled experiment.

The order was set. The next question is more practical: what I am replacing is a system that is producing reports right now, so while I replace it, how do I know the numbers in those reports have not quietly changed? [The next chapter](post:col-lm-2-oracle) is about that.
