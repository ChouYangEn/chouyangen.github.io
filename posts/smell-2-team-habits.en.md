This is the second piece in the [bad-smell series](post:smell-and-debt-tools). The opener set the scope and the yardstick; this one looks from the team-management side at a few workflow habits that engineers still building experience (junior to mid-level) commonly have.

First, how I mean to write it: none of this is a character flaw. In almost every case I have seen there was a reasonable cause: nobody taught it, the environment pushed for it, or I did the same thing myself years ago. So each item is written from "how the team gets dragged down", followed by "what whoever is guiding people can do". The examples are generic rewrites and point at no particular person, project or company.

## 1. Starting before the requirement is clear

**What it looks like**: a one-line request, "build an export feature", and work starts the same day. Two days later the result is handed in, and what was wanted was a scheduled automatic export, not a button.

**Why it happens**: asking feels like admitting you do not understand, especially toward a senior person or someone outside the team. Starting also feels more productive than clarifying, and the progress is visible.

**What it costs the team**: wrong direction is the most expensive mistake, because the code is written and reviewed before it is overturned, and the person who made it gets discouraged and asks less next time.

**What helps**: making "restate before starting" a habit: three sentences on what I understand is to be built, what is not, and what counts as done, sent for confirmation. The person guiding goes first and does it on their own tasks, so it becomes routine rather than a test.

## 2. Doing too much at once: the oversized PR

**What it looks like**: one PR changes the feature, renames things in passing, reformats, and upgrades a package, across dozens of files. The reviewer can only skim and writes "looks fine".

**Why it happens**: each "while I'm here" is reasonable on its own. Splitting takes time to think through and waiting for the previous one to merge.

**What it costs the team**: review quality falls with size, and the problems slip through in the big PRs. When something has to be reverted, everything goes, good parts included.

**What helps**: agree that a PR does one thing you can say in a sentence, and that the "while I'm here" changes get their own PR. In review, rather than sending it back, show how to split: "these three commits could be two PRs".

## 3. Stuck, but not saying so

**What it looks like**: a two-day task; on day three the stand-up says "almost done", and on day five it is still "almost done". It was stuck on an environment issue from day two.

**Why it happens**: worry about looking less capable, a feeling that one more try will fix it, or simply not knowing how long being stuck is too long.

**What it costs the team**: the later the news, the fewer options remain: swap people, cut scope, postpone something else. Estimates across the team get distorted too.

**What helps**: a concrete threshold, such as "stuck on the same thing for an hour, say so", and treating early flagging explicitly as a good thing. I used to be someone who did not dare say it out loud: I was stuck for three days before I asked a senior colleague, and it turned out to be a company convention setting. It had nothing to do with ability; without a handover, nobody could have found that setting. I was still discouraged for those three days. When you take over a project or face an unfamiliar technical situation, I think the genuinely efficient move is to read the handover notes or confirm the direction directly, so the time is not lost later.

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

**What helps**: write down what "done" means: which cases were tried, what happens on failure, whether there is an automated test. These days I review a lot of AI-produced work, and I always ask one question: **"if this fails, who finds out?"** It works better than demanding tests, because people think of it themselves.

## 5. Copy, paste, then edit separately

**What it looks like**: a new requirement is close to an old feature, so the block is copied and a few lines changed. Months later there are three similar pieces, each with its own small differences.

**Why it happens**: copying is fastest and safest, since the old code is untouched. And [vertical first, then horizontal](post:vertical-then-horizontal) says repeating once or twice is acceptable.

**What it costs the team**: one copy gets a bug fix, the others do not, and nobody remembers they were once the same thing.

**What helps**: not forbidding copying, but asking for a marker when you copy, such as a comment "copied from X, differs in Y" or a ticket. The third copy is the signal to pull it out.

## 6. Decisions that live only in heads or chat

**What it looks like**: "why polling and not push here?" and nobody can say. The discussion is in a chat history that has scrolled away.

**Why it happens**: at the moment of deciding, the reason is obvious and writing it down feels like extra work.

**What it costs the team**: a newcomer, or the same person six months later, either reopens the discussion or "fixes" it without knowing the constraint, and falls into the same hole again.

**What helps**: it need not be a formal document. I prefer a very short note: context, what was chosen, what was not and why, and when to revisit. Next to the code or in the PR description is enough. Honestly, I do not have a great track record here either. I used to write these up as ADRs kept in the project's docs, but found that they quickly pile up context and make things harder to read. The benefit is obvious, yet I have not worked out how to deal with the documentation sprawl that comes with it.

## 7. A temporary fix that becomes permanent

**What it looks like**: "hard-code the config to get through this demo", with a comment `TODO: change later`. Two years on it is still there, with three features built on top.

**Why it happens**: the temporary fix did solve the immediate problem, and "later" has no owner and no time.

**What it costs the team**: what the opener said: deliberate debt should not be debt with no repayment plan. A temporary fix with no boundary becomes the foundation for something else.

**What helps**: ask that a temporary fix comes with **who**, **what condition**, and **what it becomes**, and that it is actually scheduled. If it cannot be scheduled, admit honestly that it is permanent and make it sturdier.

## Wrap-up

[![What the seven habits share: information not flowing](assets/posts/smell-2-team-habits/ink-info-flow.en.svg)](assets/posts/smell-2-team-habits/ink-info-flow.en.svg)

What these seven share is not technique but **information not flowing**: requirements not flowing in, being stuck not flowing out, decisions not being kept. My own impression is that most bad habits in a team come from the system: asking costs something, saying "stuck" gets you looked down on, nobody reads the notes, nobody values handovers, everyone is rushing deadlines while even the basic groundwork and handovers are not done well, and ownership of technical debt is never assigned, so in the end the PL is left to carry the refactoring alone. I think lowering those costs from the management side is what makes it possible for a lot of other things to improve along with it.

The next piece moves to the technical side: [Misusing Advanced Syntax and Design Patterns](post:smell-3-pattern-misuse).
