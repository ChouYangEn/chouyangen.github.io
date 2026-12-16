In [One Worktree per Agent](post:one-worktree-per-agent) I ended with a promise: more agents only help when the gates are good. This post follows on from there: where the value in a multi-agent setup actually sits.

By "gate" I mean any check that has to pass before work is accepted: a test baseline, an acceptance checklist, a validation script. The rule I work by is short: compared with the baseline taken before the work started, there may not be a single new failure, and the number of checks may not drop; if that does not hold, it does not merge.

## The first intuition

The intuitive story is that parallel agents are a throughput tool. Split the work, run more agents, finish sooner. If that were the whole picture, the main question would be how many agents to run.

## What makes parallel work usable

Adding agents adds output. It does not add confidence in that output. Every extra branch is one more change that has to be checked before it joins the rest, and if that check is "read the diff and hope", whoever does the reading becomes the bottleneck.

What makes parallel work usable is the part that runs after an agent says it is done:

- **A baseline before the work starts.** The checks run on a clean tree first, and anything already failing is recorded. A failure afterwards can then be traced to the change; what was broken at the start is not blamed on it.
- **An acceptance checklist in the brief.** "Done" is spelled out as checks to pass. The agent runs them and reports the results, and the same checks run again at merge.
- **No partial credit.** One more red than the baseline means not merged. There is no "mostly passes, merge it and fix later".

So "all passing" means the same as the baseline or better. This site's baseline is zero failures, so a merge needs fail 0; the research data platform's baseline, saved in early November, was 67 validation scripts, 5,279 items passing and 1 failing, and that 1 is part of the baseline: what the gate stops is a newly appearing red.

With those in place, how many agents I run is mostly a budget question, and I worry less that what gets merged breaks what used to work. That holds only if the checks actually reach the affected part and run again after the merge: I have seen branches that were all green and broke only once combined. The gate answers "did anything get broken"; whether what was built is right, it cannot answer, and that is the subject of [Acceptance is not a green run](post:acceptance-is-not-green).

## The cost side

Anthropic's write-up on their multi-agent research system ([link](https://www.anthropic.com/research/multi-agent-research-system)) reports that the multi-agent setup clearly beat a single agent on their internal research evaluation, but used roughly 15 times the tokens of an ordinary chat; the same article says most coding work has fewer parts that can truly run in parallel. That is a fair trade for some tasks and a poor one for many others. Either way, the extra spend only pays off if there is a reliable way to tell good output from bad. Without a gate, more agents mostly means more to review.

## Once is not reliable

A check that passed once will not necessarily pass every time. Evaluation research calls this pass^k. The common pass@k asks whether a model succeeded at least once in k tries; τ-bench ([arXiv 2406.12045](https://arxiv.org/abs/2406.12045)) asks whether it succeeds on *every one* of k tries. In that paper, on retail customer-service tasks, gpt-4o succeeded about 61% of the time on a single try, and when it had to succeed eight times out of eight the rate fell below 25%. Anthropic's guide to agent evals ([link](https://www.anthropic.com/research/demystifying-evals-for-ai-agents)) says both are useful depending on what the product needs, and that pass^k matters most when users expect reliable behaviour every time. It also suggests that 20 to 50 simple tasks taken from real failures are enough to start with.

For gates: one green run on an agent's branch says the change can pass, not that it reliably does. That matters most for checks that depend on timing, the network, or a model. The research data platform has exactly this kind: move the background-process timing checks into a Linux sandbox and they turn red.

## Verification is the bottleneck

METR's work on long tasks ([original study](https://metr.org/blog/2025-03-19-measuring-ai-ability-to-complete-long-tasks/), [latest quarterly update](https://metr.org/blog/2026-11-20-q4-2026-capability-update/)) finds that the length of task models can complete doubles every few months; the same update also notes that models remain clearly weaker on tasks that are hard to verify, and that model judges score stronger models too generously. Agents can hand in longer and longer pieces of work, but checking that work does not get faster on its own, and handing the checking to another model has a known bias.

My own project has more direct evidence. Before launch, the research data platform (an internal platform that moves the unit's report scripts onto the web) had an acceptance table: of 22 migrated features, 5 had to be fixed first, and all 5 were green in their own checks. Writing speed is no longer the bottleneck; verifying is: run on real data, compared with the old system, and only then does it count. The details are in [Acceptance is not a green run](post:acceptance-is-not-green). The other side of building too fast, mechanisms growing faster than anyone uses them, is in [Three questions before adding a mechanism](post:mechanism-brake-three-questions).

## What I will do next

- Keep "no worse than the baseline" as a hard rule, including for small changes.
- Record a baseline before every task, so failures have a clear origin.
- For checks that can be flaky, run them more than once before trusting a pass.
- Turn real failures into regression checks instead of only fixing them.
- Decide the number of agents last, after the gates exist.

Related: [One Worktree per Agent](post:one-worktree-per-agent), on isolating agents so the gate has one clean change to check.
