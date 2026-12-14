This piece belongs to the bad-smell series. The opener, [Bad Smells and Negative Patterns](post:smell-and-debt-tools), was about seeing smells in code and telling deliberate technical debt from bad code; this one looks upstream, because many smells in code grow out of the workflow. The opener's "copy-pasted logic that slowly drifts" often starts as item 5 below, and its "swallowed errors" often start as item 4, "saying done without verifying".

Here are seven common workflow habits. They are especially easy to fall into while you are still building experience, though senior people are not immune. None of this is a character flaw: in almost every case I have seen there was a reasonable cause, whether nobody taught it, the environment pushed for it, or I did the same thing myself years ago. Each item covers what it looks like, why it happens and what it costs the team, and ends with "what helps": practices I have lived through or seen others use and found useful, which does not mean I have rolled out every one of them in a team. The examples are generic rewrites and point at no particular person, project or company.

## 1. Starting before the requirement is clear

**What it looks like**: a one-line request, "build an export feature", and work starts the same day. Two days later the result is handed in, and what was wanted was a scheduled automatic export, not a button.

**Why it happens**: asking feels like admitting you do not understand, especially toward a senior person or someone outside the team. Starting also feels more productive than clarifying, and the progress is visible.

**What it costs the team**: wrong direction is the most expensive mistake, because the code is written and reviewed before it is overturned, and the person who made it gets discouraged and asks less next time.

**What helps**: making "restate before starting" a habit: three sentences on what I understand is to be built, what is not, and what counts as done, sent for confirmation. The person guiding goes first and does it on their own tasks, so it becomes routine rather than a test.

## 2. Doing too much at once: the oversized PR

**What it looks like**: one PR changes the feature, renames things in passing, reformats, and upgrades a package, across dozens of files. The reviewer can only skim and writes "looks fine".

**Why it happens**: each "while I'm here" is reasonable on its own. Splitting takes time to think through and waiting for the previous one to merge.

**What it costs the team**: review quality falls with size, and the problems slip through in the big PRs. When something has to be reverted, everything goes, good parts included.

**What helps**: agree that a PR does one thing you can say in a sentence, and that the "while I'm here" changes get their own PR. Whoever guides people can show how to split it during review: "these three commits could be two PRs", which is quicker than sending it back for the author to work out.

## 3. Stuck, but not saying so

**What it looks like**: a two-day task; on day three the stand-up says "almost done", and on day five it is still "almost done". It was stuck on an environment issue from day two.

**Why it happens**: worry about looking less capable, a feeling that one more try will fix it, or simply not knowing how long being stuck is too long.

**What it costs the team**: the later the news, the fewer options remain: swap people, cut scope, postpone something else. Estimates across the team get distorted too.

**What helps**: a concrete threshold, such as "stuck on the same thing for an hour, say so", and treating early flagging explicitly as a good thing. I did not dare say it either: I was stuck for three days before I asked a senior colleague, and the problem was an internal company convention setting that nobody could have known about without a handover. Those three days had nothing to do with ability, but the discouragement was real. Since then, when I take over a project or meet an unfamiliar technology, I read the handover notes first or ask someone to confirm the direction, rather than losing the time to guessing.

## 4. Saying "done" without verifying

**What it looks like**: the feature ran once on the author's machine and is called finished. Error handling is a `try` that swallows the exception and returns a default, so everything looks fine:

```python
def load_price(item_id):
    try:
        return fetch(item_id)["price"]
    except Exception:
        return 0
```

**Why it happens**: getting the main path working first is the natural order; the error handling and tests left "for later" often never get a later.

**What it costs the team**: when the price cannot be fetched the system does not complain, it quietly shows 0. This is the expensive kind, because it ends up in the data rather than the logs, and nobody afterwards can tell whether 0 is real or a failure.

**What helps**: write down what "done" means: which cases were tried, what happens on failure, whether there is an automated test. These days much of my code is written first by a coding agent and accepted by me (how I check it is in [Acceptance Is Not Green](post:acceptance-is-not-green)), and in review I always ask one question: "if this fails, who finds out?" It works better than demanding tests, because people think of it themselves.

## 5. Copy, paste, then edit separately

**What it looks like**: a new requirement is close to an old feature, so the block is copied and a few lines changed. Months later there are three similar pieces, each with its own small differences.

**Why it happens**: copying is fastest and safest, since the old code is untouched. And [vertical first, then horizontal](post:vertical-then-horizontal) says repeating once or twice is acceptable.

**What it costs the team**: one copy gets a bug fix, the others do not, and nobody remembers they were once the same thing.

**What helps**: copying is fine, but leave a marker when you do, such as a comment "copied from X, differs in Y" or a ticket. The third copy is the signal to pull it out.

## 6. Decisions that live only in heads or chat

**What it looks like**: "why polling and not push here?" and nobody can say. The discussion is in a chat history that has scrolled away.

**Why it happens**: at the moment of deciding, the reason is obvious and writing it down feels like extra work.

**What it costs the team**: a newcomer, or the same person six months later, either reopens the discussion or "fixes" it without knowing the constraint, and falls into the same hole again.

**What helps**: it need not be a formal document. I prefer a very short note: context, what was chosen, what was not and why, and when to revisit. Next to the code or in the PR description is enough. I have not got this right myself. I used to write decisions up as ADRs (architecture decision records, one short document per decision) in the project's docs. The benefit was obvious, but the documents soon piled up until there was more and more background to read and it was harder to find anything. I do not yet have a good way to rein in that sprawl.

## 7. A temporary fix that becomes permanent

**What it looks like**: "hard-code the config to get through this demo", with a comment `TODO: change later`. Two years on it is still there, with three features built on top.

**Why it happens**: the temporary fix did solve the immediate problem, and "later" has no owner and no time.

**What it costs the team**: what the series opener said: deliberate debt should not be debt with no repayment plan. A temporary fix with no boundary becomes the foundation for something else.

**What helps**: ask that a temporary fix comes with **who**, **what condition**, and **what it becomes**, and that it is actually scheduled. If it cannot be scheduled, admit honestly that it is permanent and make it sturdier.

## Wrap-up

[![What the seven habits share: information not flowing](assets/posts/smell-2-team-habits/ink-info-flow.en.svg)](assets/posts/smell-2-team-habits/ink-info-flow.en.svg)

Looking back at the seven, what they share is news that should have travelled and did not: requirements not flowing in, being stuck not flowing out, decisions not being kept. My impression is that most bad habits in a team come from the environment: asking costs something, saying "stuck" gets you looked down on, nobody reads the notes, handovers are never scheduled. I have also seen technical debt with no one assigned to repay it end up with the project lead (PL) refactoring it alone. So I care more about writing down "who repays it, and when" at the start; lowering those costs through the process works better than asking individuals to correct themselves.

The last piece in the series moves to the technical side: [Misusing Advanced Syntax and Design Patterns](post:smell-3-pattern-misuse), on how more advanced techniques get overused.
