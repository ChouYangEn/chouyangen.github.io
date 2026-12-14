In [One Worktree per Agent](post:one-worktree-per-agent) I ended with a promise: more agents only help when the gates are good. This post is that follow-up. It is a reflection on where the value in a multi-agent setup actually sits, not a guide to building a test pipeline.

By "gate" I mean any check that has to pass before work is accepted: a test baseline, an acceptance checklist, a validation script. The rule I work by is short: if the checks are not all green, it does not merge.

## What I expected

The intuitive story is that parallel agents are a throughput tool. Split the work, run more agents, finish sooner. If that were the whole picture, the main question would be how many agents to run.

## What actually happens

Adding agents adds output. It does not add confidence in that output. Every extra branch is one more change that has to be checked before it joins the rest, and if that check is "read the diff and hope", whoever does the reading becomes the bottleneck.

What makes parallel work usable is the part that runs after an agent says it is done:

- **A baseline before the work starts.** The checks run on a clean tree first. If something is already failing, that is recorded, so a failure afterwards can be traced to the change and not to the starting point.
- **An acceptance checklist in the brief.** "Done" is spelled out as checks to pass, not as a feeling. The agent runs them and reports the results, and the same checks run again at merge.
- **No partial credit.** Not all green means not merged. There is no "mostly passes, merge it and fix later".

With those in place, the number of agents becomes a cost question, not a quality question.

## The cost side

Anthropic's write-up on their multi-agent research system ([link](https://www.anthropic.com/research/multi-agent-research-system)) reports that the multi-agent setup clearly beat a single agent on their internal evaluation, but used roughly 15 times the tokens of an ordinary chat. That is a fair trade for some tasks and a poor one for many others. Either way, the extra spend only pays off if there is a reliable way to tell good output from bad. Without a gate, more agents mostly means more to review.

## Once is not reliable

The idea that changed how I think about gates is pass^k. Most benchmarks report whether a model solved a task at least once in k tries (pass@k). τ-bench ([arXiv 2406.12045](https://arxiv.org/abs/2406.12045)) asks the stricter question: does it succeed on *every one* of k tries? The gap in that paper is large: gpt-4o succeeded on fewer than half of the tasks, and when it had to succeed eight times out of eight, the rate fell below a quarter. Anthropic's guide to agent evals ([link](https://www.anthropic.com/research/demystifying-evals-for-ai-agents)) makes the same point for anything that has to work in production: pass^k is closer to what users experience than pass@k. It also separates capability evals (can it do this at all?) from regression evals (does it still do what it used to?), and suggests starting from 20 to 50 tasks taken from real failures.

The lesson for gates is uncomfortable but simple: one green run on an agent's branch says the change *can* pass, not that it reliably *does*. That matters most for checks that depend on timing, the network, or a model.

## Verification is the bottleneck

METR's work on long tasks ([original study](https://metr.org/blog/2025-03-19-measuring-ai-ability-to-complete-long-tasks/), [Q4 2026 update](https://metr.org/blog/2026-11-20-q4-2026-capability-update/)) measures how long a task models can complete, and finds that length doubling every few months (about 3.6 months in the latest update, with a wide confidence interval; METR stresses this is extrapolation, not prediction). Two details from the same update matter more to me than the headline: models remain clearly weaker on tasks that are hard to verify, and model judges tend to score stronger models too generously.

Put together, that points one way. Agents can produce longer and longer pieces of work. Checking that work does not get faster on its own, and handing the checking to another model has a known bias. The gate is where effort is worth spending.

My own projects supply one piece of evidence pointing the same way. Between 2026-09-04 and 10-07 the workflow subsystem of the research data platform grew by 97 commits, 7 flows and 12 kinds of checker (the commits I counted in the repo; the other two figures are the decision record's); in the same period, the first two segments of those flows were not run by anyone, not once. Agents made "building" stop being the bottleneck; "verifying" is. So on 10-08 I added a brake for myself: three questions before any mechanism, and no build if two have no answer, written up in [Three questions before adding a mechanism](post:mechanism-brake-three-questions).

## What I will do next

- Keep "not all green, not merged" as a hard rule, including for small changes.
- Record a baseline before every task, so failures have a clear origin.
- For checks that can be flaky, run them more than once before trusting a pass, in the spirit of pass^k.
- Turn real failures into regression checks instead of only fixing them.
- Decide the number of agents last, after the gates exist.

Related: [One Worktree per Agent](post:one-worktree-per-agent), on isolating agents so the gate has one clean change to check.
