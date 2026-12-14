The platform in the first three episodes has 1,775 commits on its main branch as of 2026-12-11 (`git rev-list --count`), of which 1,721 carry an AI co-author trailer (read from the last lines of each commit message; a commit with the trailer twice counts once), about 97.0%. Counted on 12-02 it was 1,634 commits and 1,592 with the trailer; the share has stayed around 97% throughout.

The number is easy to misread. It does not mean "AI did 97% of the work"; it only means an agent pressed commit 97% of the time. My own wording is one sentence: **about 97% of commits carry an AI co-author trailer; the architecture, the trade-offs and the acceptance are mine.** This episode is about the other half: how one person has to arrange things before daring to let that many commits be typed by someone else.

Scope first. The only Claude Code configuration in this repo is `CLAUDE.md` and one rule file under `.claude/rules/`. **There are no hooks, no skills and no subagent configuration.** Wrapping an agent platform as a Skill and generating a PreToolUse hook for each run is something I did in a different project, described in [Is less machinery enough?](post:col-ai-4-mvp). Here the tools are documents, git and validation scripts.

## The problem

- An agent starts every session from zero. What was agreed in the last session is unknown in the next.
- Several lines of work at once step on each other's files, and also make decisions that contradict each other.
- When an agent says "done", I need a way that does not depend on reading the diff to know whether it broke something else. This project has no CI.
- I am one person. Any process that needs me to read line by line gets stuck on me.

## Options compared

**One long conversation to the end, and I read the diffs.** The fastest start. As the conversation grows, earlier decisions are pushed out; and "I looked at it" cannot be reproduced.

**Build an orchestration tool to manage the agents first.** I did that in another project, the experiment linked above. It answers a different question (how little machinery is enough); this repo does not use it.

**Write the rules as checkable documents in the repo, split work into packages, do each package in its own worktree, and let only me merge.** This is what this project does.

## Where the rules are written

**`CLAUDE.md` is an index, not an encyclopedia.** 528 lines, about 117 KB (`wc`). It holds: always write Traditional Chinese, the platform's positioning, the document-ownership rule, the mailbox for cross-lane handoffs, a map of the documents, the architecture overview and key decisions, a few hard limits of the Windows process model, and the recipes for "add a feature / connect an external project / add a workflow". It is large and every session has to read it; that is a cost.

The document-ownership rule is one sentence, and the one I use most: **"If that package were deleted, would this document still hold?"** If yes it lives globally; if not it travels with the package.

**The one rule file under `.claude/rules/` governs how documents are changed.** Eleven steps in all; the main points: look a document up in the registry rather than from memory; after a change, update in a fixed order (the source file, the date, the registry, the index) and then run the document validation script; report which files were touched.

**Documents come in four layers: principles, decision records, architecture, code.** There are 8 principles. Upper layers constrain lower ones. There are also two tracks: a document on the handoff track is broken as soon as it is out of date; one on the record track may go out of date, but must say so.

## How decisions are kept

**There are 65 decision records (ADRs)** (counted from the folder on the main branch, 2026-12-11; the numbering has gaps and renumberings, so files are what is counted, and one more sits on an unmerged branch). By their status lines: 33 in effect, 18 partly landed or draft, 8 partly superseded or proposed, 2 direction, 1 superseded, 1 trial. So they cannot be called "65 rules in force"; 33 are in effect.

Two rules: content is only added, never rewritten, and a change means opening a new record; one that is not approved yet says in its status line "draft, takes effect only after the project lead has read it". An agent may draft; it cannot make a record take effect.

**Spoken decisions are kept too.** My answers to agents' questions, in my original words, are numbered one by one in a decision log with a status and are not rewritten; ones that conflict with each other are listed separately for me to rule on. Questions not answered yet are collected in another file. By December the log holds 234 numbered decisions (counted by number). So when the next session's agent asks the same question the answer can be found, and what it finds is the sentence I said, not some session's paraphrase.

## How work is handed out

A round of work is split into work packages. Each has a kickoff note: the goal, what to read first, commit item by item, what not to do. All packages share one set of common rules. That round had 11 kickoff notes.

The common rules contain 12 hard rules, **each with "how to verify" attached**. A few examples:

- The database is `SELECT` only.
- Output of existing features stays identical cell by cell.
- If a golden-sample comparison turns red, you may not freeze the new result as the baseline yourself.
- The number of validation checks must not go down.
- No push, no merge, no tag.
- Shared files only gain rows; existing rows are not edited.

The third and fourth close the same road: the fastest way to make validation green is to change the validation.

Each finished package hands in a handoff card with four fixed sections: what was done, **what was deliberately not done**, known risks, pending decisions. There are 28 now (counted from the folder).

## Parallel lanes

The round that has gate records ran four lanes plus one integration desk. Each lane is a git worktree of the same repo, sharing one history, with its own virtual environment, settings file and port. When one lane needs to tell another something, it writes to a mailbox folder outside the repo. The case for isolation is in [One Worktree per Agent](post:one-worktree-per-agent).

Merging happens only at the integration desk, and I do it:

1. Rehearse with `git merge-tree` to see whether it will conflict.
2. Merge back with `--no-ff` in a fixed order.
3. Run the whole validation.
4. If it passes, put a gate tag on it.

According to the dispatch document the gate tags run from G1 to G6, three of them hard gates that I reviewed in person (my copy has no tags; this is the document's own statement).

Which model a package gets, and how much reasoning effort, also comes from a table: by "cost of failure". Work whose errors flow downstream and are hard to notice (architecture, review) gets the high tier; inventories and running validation get the cheap one.

## How to know nothing broke

There is no CI and no test framework. What there is:

- **99 validation scripts** (including the entry point, counted with `find`, 2026-12-11). One command runs them all.
- **A baseline.** The one archived on 2026-11-09 is 67 scripts, 5,279 checks passed, 1 failed (the project's inventory record). The rule is "the number of checks does not drop, and green does not turn red".
- **Golden samples: 27 packages, 32 cases** (counted by parsing the comparison config), 23 regression and 9 faithful reproduction. Output before and after a refactor is compared by machine, cell by cell.
- **Two lists.** Acceptance that a machine can run is in `VerifyList.json` (3 items, all passing at the last run); what needs a real key, a real model or a real browser is in `HumanTestList.md` (2 items pending, 0 tested).

The latest full validation ran on 2026-12-11 in a Linux sandbox: 75 green and 23 red out of 98 scripts, 6,478 checks passed. The 23 red fall into three groups, all environmental: no database driver, colleagues' repos not cloned, a real database required; plus 3 timing checks of the background-process module and 15 environmental reds in the workflow validation. These are green on the production machine, but I do not have that machine's record for this run, so the sandbox numbers are what I write. I will not say "validation is all green".

Two more things date from December. **A post-merge smoke test**: after every merge, run the pre-run checks of every feature once; one run caught a regression in 60 of 64 features, caused by a change to a shared parameter shape. **A final screening**: each of the 8 features that had been moved up was reviewed once and had one problem fixed, one of them an injection that spliced the table and database names straight into a SQL string (2026-12-08, on a branch not yet merged into main). All 8 were written by agents, and all 8 had passed their own validation scripts.

[![The project scale table of 2026-10-22: commits, decision records, validation scripts, features](assets/posts/col-dp-4-ai-lanes/scale-table-2026-10-22.webp)](assets/posts/col-dp-4-ai-lanes/scale-table-2026-10-22.webp)

*The scale table used to report to the project lead at the midpoint (2026-10-22; in Chinese): 682 commits (597 plus 85 merges), 41 decision records, 46 validation scripts. The deck's own figures, counted differently from the December numbers above (there was no baseline mechanism yet).*

[![Bar chart of commits per week as of 2026-10-22](assets/posts/col-dp-4-ai-lanes/weekly-commits-2026-10-22.webp)](assets/posts/col-dp-4-ai-lanes/weekly-commits-2026-10-22.webp)

*Commits per week from the same deck. From late July to mid October every week has tens to over a hundred; the weeks with four lanes in parallel are the highest.*

Why gates matter more than the number of agents is something I wrote about [elsewhere](post:gates-over-agent-count). This project is that article's worked example, including the parts it has not achieved.

## What the person decides, what the AI does

| Me | Agents |
|:--|:--|
| The platform's positioning; whether each ADR is approved | Implement according to the work package |
| Spoken decisions and rulings on conflicts | Commit at each sub-stage and run validation |
| Reviewing the hard gates | Write the handoff card |
| Merge, push, tag | Draft documents and ADRs |
| Acceptance against real data | Review each other |
| Which model each package gets | |

## What was sent back

The evidence that review is not a formality is that it really sent things back. Before SDK 0.14.0 was released I arranged two reviews independent of each other, plus one verdict. The result was 7 high-severity findings, 21 medium and 23 low: all high ones fixed, all medium ones handled, and of the low ones 9 changed and 14 recorded as not to be fixed (as the review verdict document states). That was code already "done" and about to be released.

## Consequences and costs

- **The person is the bottleneck.** Only I merge, tag and review hard gates. That is deliberate, and it really is slow.
- **No CI.** Validation depends on someone remembering to run it. That is a known gap.
- **Documents drift.** In the workflow documentation the text says "ten lines", its summary table has 11 rows, and the registry actually has 18. One ADR still says "proposed" while the code already uses it. When citing, the code wins.
- **23 validation scripts are red in the sandbox**, all for environmental reasons; I did not keep the production machine's figure for that run.
- `CLAUDE.md` is about 117 KB, paid once per session.

## Not verified yet

- 97% is a share of commit trailers, not a share of the work, and not a measure of quality.
- What fraction of problems review actually catches has not been measured; I only have cases like "51 findings this time".
- Whether this works in a team where more than one person decides has not been tried.
- The two items on `HumanTestList.md` have not been tested by anyone.

## What a senior engineer would ask

**97% written by AI, so what did you do?**
The positioning, every hard rule, whether each ADR is approved, every merge, acceptance against real data, and deciding what not to build. I do not say "I wrote it all", and I do not say "AI wrote it all".

**The rules are in documents. What if an agent does not follow them?**
That is why each hard rule comes with "how to verify", and the most important ones (the check count must not drop, no freezing a red sample yourself, no merging) can be detected afterwards. A rule that cannot be checked is not one I treat as a rule.

**Why not enforce with hooks?**
Not done in this repo. Judging every tool call in a hook is what I tried in [another project](post:col-ai-4-mvp), which also writes down what it cost.

**With no CI, how do you dare to merge?**
The whole validation runs before a merge and is compared with the baseline. That is weaker than CI: it rests on discipline, not on a machine. Making it automatic is work that should be done and has not been.

## Where the series stands

The four episodes add up to a platform still in its first stage: one machine, one node at a time, no CI. What I can defend is that every limit is written in the repo rather than left for someone else to discover. The overall thinking on directing agents is collected in [How I direct coding agents](post:how-i-direct-coding-agents).

When I went back over the project in 2026-12 I added four more episodes, digging into the layers these four left out: [The life of a job](post:col-dp-5-job-platform), [The two write paths](post:col-dp-7-write-paths), [Human review is a page of the platform](post:col-dp-8-human-check) and [Moving old programs without CI](post:col-dp-9-parity).
