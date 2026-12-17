The research data platform I run is an internal platform that moves the unit's report scripts, once run by people handing work from one to the next, onto the web; the development team and a few more colleagues use it, and it has to produce 15 fixed reports a year. Inside it is a workflow subsystem that chains several features and manual steps into one production line. In the 34 days from early September to early October 2026 that subsystem grew by 97 commits, 7 flows and 12 kinds of checker; in the same period, the first two segments of those flows were not run by anyone, not once. The problem was a surplus of capacity: one person with a few coding agents can land a mechanism the day it is thought of. "Can't get to it" used to be a natural brake, and it is gone.

This post is about the brake I designed for myself on 2026-10-08: three questions before adding any platform mechanism, and if two cannot be answered, it is not built. It is a rule written in a document, with no code enforcing it. The rule dates from October; this post was written up in December, so it also covers the first time it was applied, two months later. First how it was derived, then what it stopped and what it did not.

## The shape of the drift: right direction, wrong time

Looking back at those 34 days, every mechanism had a reason on its own. Put together there was one problem: the roadmap said "stage one only requires each feature to work on its own, no chaining", and I was doing the chaining that a later stage asks for. I wrote the evidence down as three items, each with how it was counted:

- **Evidence one (volume).** In those 34 days, 97 commits touched the workflow directory (I counted with `git log` in the repo), with 7 flows and 12 kinds of checker (the decision record's count; that was the number then, and by December there are 16). In the same period, the first two segments of the journal-paper report line (segments A and B below) had not been run by anyone, and 8 of the 15 annual reports had not started.
- **Evidence two (density).** One day in mid-September, a record with twelve decisions landed in a single day. "A flow runs to the end without a browser open" and "a clear status while waiting for a person" were forced by real data; the "confirmation node" (a step inserted between two automatic steps that waits for a person to tick it) had not a single real-data case, and it made the automation rate lower than the previous version, which that record itself admits.
- **Evidence three (direction).** A week later a switch was added: the first step of the form may choose which segments of a flow to skip, and the three lines skip A and B by default. That uses a mechanism to route around the fact that nobody had run A or B, instead of filling that fact in. When mechanisms start patching holes in the facts, that is the drift.

For code abstractions, I had held the line: the same platform has had an "extract an interface only at the third case" decision since August, and the panel interface is still sitting in a reserved slot (named, not yet implemented). What was missing was the same rule on the mechanism side.

## What is usually done, and what I did

The usual answers are a roadmap plus self-discipline, or YAGNI as a slogan on the wall, or code review where someone else says no. I had the first two and neither held; as for the third, in a setup of one person plus a crowd of agents there is no "someone else". An agent never asks "should this be built now"; it only asks "how".

What I did was turn "should this be built now" into three **noun questions**. An adjective answer ("it will be cleaner", "easier to extend later") cannot be falsified; a noun answer (which run, which file, who sent it) can be looked up. When you cannot answer, you can see it yourself, without anyone pointing.

## The three questions and the verdict

[![Three questions before adding a mechanism: all three answered means build it, two means the smallest version marked experimental, one or none means do not build](assets/posts/mechanism-brake-three-questions/ink-brake-flow.en.svg)](assets/posts/mechanism-brake-three-questions/ink-brake-flow.en.svg)

Before adding a platform mechanism, write down the answers to three questions:

1. **Has real data broken?** The answer must name which run, which file, who sent it. "It might, someday" does not count.
2. **Which of the platform's users will hit it?** The answer must be a name, and the step where they hit it. "Users", "whoever takes over", "me" do not count.
3. **Without it, does one of the 15 reports fail to come out?** The answer must name which report, stuck at which step. "It will be cleaner" does not count.

The verdict has three cells. All three answered: build it, and the answers become the "why" section of that decision record verbatim. Two answered: build the smallest version, mark it experimental with a default expiry of two weeks, and tear it down if no second user has appeared by then. One or none: do not build it; write one line into the pending list recording what I wanted, why not now, and what event brings it back.

Four supporting rules, each derived backwards from the three pieces of evidence above:

- **Exceptions must be written down.** "No deadline in this period" or "the business needs it now" can be exceptions, but you must write which period, which report, who asked. "I think it is better to change it now" is not an exception; it is another way of saying question 3 has no answer.
- **No mechanism that routes around a fact.** If a mechanism routes around a fact that has not happened yet (nobody has run A, so add a switch that skips A), it is never built, whatever the score; the way to fill the hole is to make that thing happen once. This maps directly onto evidence three.
- **Ratio.** When mechanism commits exceed a third of a week's commits, the next week adds no mechanisms: only features and fixes. It is measured with `git log --name-only`, counting files by area. This maps onto evidence one.
- **Not by willpower.** My Claude Code settings repo has a personal skill: drop in what I want to build and it grills me on the three questions until I can answer or admit I cannot, then gives the verdict. A session that wants to add a mechanism runs it first. Every new decision record after that must have a "why" section that maps onto the three questions.

The rule governs "whether a platform-level mechanism is built now": checkers, node types, switches, reserved slots, new SDK declarations, screen features, refactors. It does not govern how a business feature computes its result, bug fixes, or documents.

## The evidence so far

The direct consequence: from the day the rule was set until the deadline of that report round, mechanisms were frozen, with no new checkers, node types or switches; the chaining stage of the roadmap was marked "prototype exists, expansion paused". Mechanisms already built were not torn out retroactively.

The first formal application came two months later. On 2026-12-09 I wanted long-running checks started by the platform itself to survive a service restart, and the "why" section of that decision record is the three answers: question 1, yes (a feature's pre-run check written wrong was always discovered by a user's report; the pre-start package install was synchronous with a 900-second cap, and the service was down for that time); question 2, yes (me, and several colleagues who could not open the platform during the minutes of a restart); question 3, **no answer**: it would not stop any report from coming out, it only made things slower and found later. Two answers, so the smallest version: only two consumers, marked experimental, expiry 2026-12-23, and if "upgrade, restart, pick up" has not run stably by then it goes back to the synchronous approach. The mechanism was still built, as a small version for two consumers. It was the first time the three questions stopped, on paper, the urge to build the full version; with only this one case, I cannot yet say the rule works.

The negative results belong here too. **The rule itself sat on a branch for two months**: the draft was written on the report branch the day the rule was set and never merged into the main line; it was renumbered and taken in only on the day of its first application, with the content unchanged. For those two months it was in force in my head and absent from the repo; anyone taking over could not see it. Two pending items are still unanswered: which of the twelve checkers were added because real data broke, and whether the two-week expiry is reasonable (no cycle has run yet). The ratio rule has not been measured either: I have no figure for the share of mechanism commits during the freeze.

## Compared afterwards

Having written it, I went back and compared. What it corresponds to is not new; the difference is what it targets:

- **YAGNI** (extreme programming) reaches the same conclusion, and others have written full cost analyses for it. What I lacked was a form that decides on the spot, where I can see at once that I have no answer. The three questions turn YAGNI into an operable table where every cell is a noun.
- **The rule of three** (the one Fowler cites in Refactoring) I had already kept for code for two months; the three questions fill the gap on the mechanism side.
- **Speculative generality** (one of the smells in the refactoring book) corresponds to "no mechanism that routes around a fact".
- **WIP limits** (kanban) correspond to the ratio rule, except that I limit the proportion of a category, not the number of items in progress.

All of those were designed for teams or for code. My version targets the surplus of "one person plus many agents": there is no second person to ask "should this be built now", so the question has to be written in a shape where you can see for yourself when you cannot answer.

## The cost

Question 3 leans toward "this round of reports" and will systematically undervalue infrastructure. The platform's most central pieces (the event stream on files, job isolation) were all built before the three questions existed; had the questions existed then, question 3 would mostly have had no answer. That is why the rule's scope is deliberately written as "whether a platform-level mechanism is built **now**", not "whether the platform should exist". The exception clause fills the same gap, at the price that exceptions must be written down, and once written they leave a record.

The two-week expiry of a smallest version has a cost too: tearing something down takes time, and "no second user by the expiry, tear it down" has not actually been carried out once yet.

Context for this post: the checks before a merge are in [Gates Matter More Than Agent Count](post:gates-over-agent-count); how one person runs a crowd of agents on the research data platform is in [One person, many agents](post:col-dp-4-ai-lanes) in another series; how what the agents hand in is accepted is in [Acceptance is not a green run](post:acceptance-is-not-green).
