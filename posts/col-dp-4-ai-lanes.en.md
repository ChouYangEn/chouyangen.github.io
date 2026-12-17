The platform side of the previous three posts was built by me working with many AI agents (colleagues write and merge their own features, as [the previous post](post:col-dp-3-plugin-sdk) described): the rules, splitting the work, the merge rules and gates, and acceptance on real data were mine, and most of the typing was the agents'. Its main branch had 1,775 commits as of 2026-12-11, of which 1,721 carry an AI co-author trailer, about 97%. The number is easy to misread: it only means that 97% of the commits were pressed by an agent, not that AI did 97% of the work.

This post is about the other half: how one person has to arrange things before daring to let that many commits be typed by someone else. Where the rules live, how work goes out, who may merge, how to know nothing broke.

Background for anyone who has not read the earlier posts: this is the internal platform I built as a research assistant in a lab at National Taiwan University, gathering a set of hand-relayed report scripts into a web service on one machine, with no CI. The only Claude Code configuration in this repo is `CLAUDE.md` and one rule file under `.claude/rules/`; no hooks, no skills, no subagent setup. Wrapping agents as Skills and generating hooks per session is something I did in another project, written up in [how little mechanism is enough](post:col-ai-4-mvp). Here it rests on documents, git and validation scripts.

## The problem

- An agent starts from zero every session. What was agreed last session is unknown the next.
- Several lines working at once step on each other's files and make contradictory decisions.
- When an agent says "done", I need a way to know it broke nothing else that does not involve reading the diff.
- There is one of me. Any process that needs me to read line by line gets stuck on me.

## What was mine to decide

| Approach | Cost |
|:--|:--|
| One long conversation to the end, and I read the diff | Earlier decisions get pushed out as the conversation grows; "I looked at it" cannot be reproduced |
| Build an orchestration tool to manage agents first | The tool has to exist before work starts; I took that road in the project of the post above, and this repo does not |
| Rules as checkable documents in the repo, work split into packages, each package in its own worktree, merge rules and gates set by me | High-risk changes and the hard gates all bottleneck on me; no CI, so the gates rest on scripts and discipline |

I took the third. What I decide and what goes to agents is split clearly:

| Me | Agents |
|:--|:--|
| The platform's positioning; whether each decision record is approved | Implement according to the work package |
| Spoken decisions and the adjudication of conflicts | Commit at each sub-stage, run the validations |
| Review at the hard gates | Write the handoff card |
| The merge rules and gates; high-risk changes (schema changes, deletions, cut-overs, releases) go through me first | Draft documents and decision records |
| Spot checks afterwards | Merge routine changes that pass the automated checks |
| Acceptance on real data | Review each other |
| Which model and reasoning effort for which package | |

What counts as correct in the business is not in this table: my colleagues and I settle that together, agents take no part in it, and the platform's job is only to make it verifiable. How an agent implements within the scope of a package, I do not read line by line; I look at whether the validations pass and the rules held.

## What I did

### One: rules in the repo, decisions kept

`CLAUDE.md` was meant to be an index and has grown to 528 lines, about 117 KB, a debt still to be paid. It holds: Traditional Chinese throughout, the platform's positioning, the document-ownership rule, the mailbox for hand-offs between lines, the document map, the architecture overview and key decisions, the hard limits of the Windows process model, and the recipes for "add a feature / connect an external project / add a workflow". It is large and read every session, which is a cost. The ownership rule is one sentence and the one I use most: "delete that package; does this document still stand?" If yes, it lives globally; if not, it goes with the package.

The rule file under `.claude/rules/` governs how documents move, in 11 steps: find a document through the registry, never from memory; after a change, update the original, the date, the registry and the index in a fixed order, then run the document validation script; list the files touched when reporting.

Documents come in four layers: principles (8), decision records, architecture, code, each constraining the one below. They also come in two tracks: a handover-track document that is out of date counts as broken; a record-track document may be out of date, but must say so.

Decision records: 65, counting the files in the folder on main; the numbering has gaps and renumberings. By status line: 33 in force, 18 partially landed or draft, 8 partially superseded or proposed, 2 direction, 1 superseded, 1 trial. So 33 are in force, not "65 current rules". Two rules: content is append-only, and a change means a new record; an unapproved one says in its status line that it is a draft, in force only after I have read it. Agents may draft; they may not put one in force.

Spoken decisions are kept too. My verbatim answers to agents' questions are numbered one by one in a decision register, with a status, never rewritten; conflicting ones are listed separately for me to adjudicate. By December there were 234 numbered decisions. When the next session's agent asks the same question, what it finds is the sentence I said, not some earlier agent's paraphrase.

### Two: work packages, handoff cards, parallel lanes

A round of work is split into packages. Each has a kickoff note: goal, what to read first, commit item by item, what not to do; that round had 11. All packages share one common rule set with 12 hard rules, each with "how to verify". A few:

- The database allows `SELECT` only.
- Existing features' outputs stay identical cell by cell.
- If a golden-sample comparison turns red, do not freeze the new result as the baseline yourself.
- The number of validation checks may not drop.
- No push, no merge, no tag.
- Shared files take appended rows only; existing rows are not edited.

The third and fourth rules close the same road: the fastest way to make a validation green is to change the validation. Each package ends with a handoff card in four fixed sections: what was done, what was deliberately not done, known risks, open decisions. There are 28 now.

The round with gate records was four lanes plus an integration desk. Each lane is a git worktree of the same repo with its own virtual environment, config and port; anything one lane needs to tell another goes into a mailbox folder outside the repo. The reasons for the isolation are in [one worktree per agent](post:one-worktree-per-agent). Merging happens only at the integration desk; the agents on the lanes cannot merge themselves: rehearse with `git merge-tree` for conflicts; merge back `--no-ff` in a fixed order; run the full validation; if it passes, tag a gate. By the scheduling document's record the gate tags run from G1 to G6, three of them hard gates I reviewed in person.

Which model and how much reasoning effort each package gets is a table, split by cost of failure: errors that propagate downstream and are hard to spot (architecture, review) get the high-end model; inventory and running validations get the cheap one.

[![The project scale table of late October that year: commits, decision records, validation scripts, features](assets/posts/col-dp-4-ai-lanes/scale-table-2026-10-22.webp)](assets/posts/col-dp-4-ai-lanes/scale-table-2026-10-22.webp)

*The scale table used for the mid-point progress report: 682 commits (597 plus 85 merges), 41 decision records, 46 validation scripts. These are the figures on the deck at the time, counted differently from the December numbers; the baseline mechanism did not exist yet.*

[![Bar chart of commits per week from the same deck](assets/posts/col-dp-4-ai-lanes/weekly-commits-2026-10-22.webp)](assets/posts/col-dp-4-ai-lanes/weekly-commits-2026-10-22.webp)

*Commits per week from the same deck. From late July to mid-October, tens to over a hundred each week; the weeks with four lanes in parallel are the highest.*

### Three: how to know nothing broke

No CI and no test framework. What there is:

- 99 validation scripts (including the entry script), all run by one command.
- A baseline. The one saved in early November was 67 scripts, 5,279 checks passing, 1 failing. The rule is "the count does not drop, green does not turn red".
- Golden samples: 27 packages, 32 cases, 23 of them regression and 9 faithful reproduction. Outputs before and after a refactor are compared cell by cell by machine; the detail is in [the post on verifying migrated programs](post:col-dp-9-parity).
- Two lists. Acceptance a machine can run is in `VerifyList.json` (3 items, all passing last time); what needs a real key, a real model or a real browser is in `HumanTestList.md` (2 pending, 0 tested).

Two things arrived only in December. A post-merge smoke test: after every merge, run every feature's pre-run check. Before it, a broken pre-run check was always found by a user reporting it; after it, one change to a shared parameter shape broke the checks of 60 of 64 features and was caught right after the merge. A final screening: one review of each of the 8 migrated features, one fix each, one of them a SQL injection that spliced table and database names straight into the SQL string. All 8 were agent-written and had passed their own validation scripts.

Review has really caught things too. Before the SDK 0.14.0 release I arranged two independent reviews plus an adjudication: 7 high-severity items all fixed, 21 medium all handled, of 23 low 9 changed and 14 recorded as will-not-fix. That was code already "done" and ready to ship. Why gates matter more than the number of agents, I wrote in [another post](post:gates-over-agent-count); this project is that post's worked example, including the parts not yet done.

## How far it is verified

- The basis of the 97%: the trailer line of each commit message, counted once per commit even if it appears twice; the count in early December was 1,634 commits with 1,592 tagged, and the ratio has stayed around 97%.
- The latest full validation ran on 2026-12-11 in a Linux sandbox: of 98 scripts, 75 green and 23 red, 6,478 checks passing. All 23 red are environmental: no database driver, colleagues' repos not cloned, a real database required; another 3 background-process timing checks and 15 workflow validations were red in the sandbox. There is no record from the production machine for that day, so I report only the sandbox and do not write "all green".
- The smoke test's 60 of 64, the screening's one SQL injection, the review's 51 findings (37 fixed or handled) are single cases and cannot serve as rates.
- Not verified: 97% is a commit-trailer ratio, not a share of work and not a quality measure; what fraction of problems review actually catches was never measured; whether this works in a team with more than one decider was never tried; the two items on `HumanTestList.md` have not been tested by anyone.

## Costs and what is not done

- The human is the bottleneck. High-risk changes and the hard gates go through me first; deliberate, and genuinely slow. Routine changes that pass the automated checks are merged by the agents and only spot-checked afterwards; what a spot check misses has to be caught by the next round of validation.
- No CI; validation depends on someone remembering to run it. A full run against the baseline before merging is weaker than CI: it rests on discipline, not a machine.
- Documents drift. The workflow guide says "ten lanes" in its text, its table lists 11, the registry has 18; one decision record still says "proposal" while the code uses it. When citing, the code wins.
- `CLAUDE.md` is about 117 KB, paid once per session.
- This repo does not enforce rules with hooks; each hard rule carries "how to verify", and the ones that matter most can be checked after the fact; anything that cannot be checked afterwards I leave off the hard rules.

## Next

The four posts together describe a platform still in its first stage: one machine, workflows advancing one node at a time, no CI, with every limitation written in the repo. The overall approach to directing agents is collected separately in [how I direct coding agents](post:how-i-direct-coding-agents). Looking back in December I added four more posts, digging into the layers these four left out: [the life of a job](post:col-dp-5-job-platform), [two write paths](post:col-dp-7-write-paths), [human review is a page of the platform](post:col-dp-8-human-check), and [moving legacy code without CI](post:col-dp-9-parity).
