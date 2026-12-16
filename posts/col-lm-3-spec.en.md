The first two chapters were about rules: [order first](post:col-lm-1-inventory), and [reports must not break while things are replaced](post:col-lm-2-oracle). However well written, rules are only words on paper until they have actually replaced a piece of old code. This chapter follows one real report line from August to 15 December 2026: how colleague A's program went from "loading the old system's DLLs" to "a plugin on the platform", step by step, until six report workflows were switched over, the cell-by-cell comparison of old and new showed not one cell different, and not a line of the old code was deleted.

Three words that keep coming up.

- **DLL**: a compiled program component on Windows. The old system is written in C#, and its shared functions are packaged as DLLs.
- **Plugin**: the platform does not move someone else's code in; it fetches the other person's repo (the repository holding the code and its change history) with git and runs it as a feature on the platform.
- **The strangler approach** (after the strangler fig): no single rewrite. The new grows along the old and takes over piece by piece; each piece first coexists and is compared, and the old is removed only at the end. The name comes from a fig that grows up along an old tree and eventually replaces it.

The main character on this line is a program we all call pristopy: colleague A's Python rewrite of the part of the old system that "computes the report figures". The numbers in the Excel files of each year's ESI and WOS reports (two kinds of university report due in fixed months) are computed by it.

[![The path of colleague A's program from DLLs to a plugin: on the left is the colleague's side, from C# to Python plus DLLs, then all Python, then forms declared in his own repo; on the right is the platform's side, from a verbatim copy, two copies, one merged copy, the demonstration copy pristopy, a subprocess plugin, old and new workflows side by side, to six workflows switched on 15 December; beside each stop is how it was verified at the time](assets/posts/col-lm-3-spec/dll-to-plugin.en.svg)](assets/posts/col-lm-3-spec/dll-to-plugin.en.svg)

*A map of the whole path. The left column is how the program itself changed, the right column how the platform connected to it; every stop has a line on "how I knew it was not broken".*

## 1. The start: colleague A had already taken half a step

In August, once reports had moved to the front of the queue, the team split the work like this: colleague A would inventory the part of the old system that generates report figures and rewrite it in Python; colleague B owned the program that lays those figures out as Word reports; I built the platform.

Colleague A's part turned out larger than expected, and the schedule slipped. The approach he then proposed in a deck struck me as very practical: **let Python take over the main flow first, leave the old system's shared layer alone for now, and keep using it by loading the DLLs.** His reasoning: changing the shared components at the same time would be too much at once and hard to debug when something broke; so convert the main program first and the shared components later.

That is the strangler approach, even though he did not call it that: the new Python main flow wraps around the outside while the old DLLs keep working inside. For Python to load .NET DLLs it relies on a package called pythonnet, a detail that came back to bite me later.

## 2. First stop: taken into the platform as is, DLLs included

In September the due date for the ESI reports was close. I made a decision I knew at the time was not pretty: **copy colleague A's program into the platform as it was.**

"As it was" is meant literally. Of 27 files I changed 3: two to remove database credentials hard-coded in the program, one to add a header to the readme. Not a character of the rest moved; I only wrote a layer of wiring around it so that the platform's forms and run screens could connect. The rule was my own: I do not change his algorithm; when I find a problem I write it down and ask him to fix it himself.

How did I know the copying had not broken anything? The usual way from the previous chapter: the same parameters, one run of the version inside the platform and one of his original, compared cell by cell. The difference was 0.

On the DLLs I changed my mind once. Compiled binaries normally should not go into version control, and that is how I first set it up. A day later I reversed it: these are components the old system left behind, and the server has to be able to run the program straight after pulling it, so the DLLs went into version control with a note: "to be reduced step by step". It was a debt I could see and intended to repay.

Almost every pit I fell into at this stop had to do with the DLLs. Once the program simply would not load a component and the error message gave no hint why; it finally turned out that those DLL files carried the Windows "downloaded from the internet" mark and .NET was silently refusing them. In October I hit a dependency conflict: the pythonnet version his program pinned differed from the platform's, and the installer gave up on the whole batch.

But the reports went out. In mid-September the two ESI reports ran to completion on the platform, and colleague D, who is responsible for acceptance, confirmed the figures were correct. At the end of September I took in a second copy the same way (a merged version, for the WOS reports); in early October I compared its output cell by cell with the reference reports produced earlier with C#, and at school level 0 cells differed.

Then came the decision from the previous chapter: October is a delivery month, so the better way to connect was written up as a plan and not started.

## 3. Two snapshots, and the day the DLLs went away

The cost of copying surfaced in November. Taking stock, I discovered the platform was holding **two snapshots of colleague A's program from two different points in time**: the one taken in September and the one taken at the end of September, with 18 of 27 files different. Nobody could say which one was right. That is the nature of copy and paste: from the moment of pasting, the two copies start ageing separately.

A week later colleague A delivered a new version: the database connection used a new package, ESI and WOS were merged into one, and **the DLLs were gone entirely**. The "shared components later" he had said in August, he finished himself three months on.

I merged the two copies inside the platform into one and replaced it with the new version. Before the replacement, the usual comparison: the old version with DLLs and the new one without, one run each with the same parameters. Four ESI outputs and six school-level WOS outputs had the same numbers; the only visible differences were of the kind where the last digit of a floating-point number differs (the two languages keep different numbers of digits).

One part I did not manage to verify, and I should say so: for the 5 department-level WOS outputs, the old version with DLLs kept disconnecting halfway that day, so they were not compared.

The DLLs left, and a new pit took their place at once: the new connection package cannot reach the database from a folder path containing Chinese characters, and again the error message gives no sign that the path is the problem. The pits of old things are learnt slowly over time; the pits of new things have to be fallen into afresh. That is the tuition for changing anything.

## 4. I wrote his repo patch: 10 demonstration commits

Something else happened that same week. To deliver the new version, colleague A opened a branch on the platform's repo: he copied his program in, changed the platform's outer code along the way, and hard-coded credentials into it.

I did not merge that branch. The platform's outer layer is my responsibility, and the rule I gave is: other people's changes may touch only the places I allow. But I also knew that saying "no" does nothing by itself. He did not do it on purpose; he simply did not know what the platform's rules look like, and because I had quietly fixed things for him every time, he had never had the chance to find out.

What I thought at the time was: I do not want to keep doing this for him every time; so let me **change it once, where he can see it**.

I made a copy of his repo and rewrote the copy to follow the platform's rules. One rule per commit (one change with its own explanation), 10 in all, each leaving a comment in the code saying why: add a declaration file the platform recognises, remove the credentials, raise a clear error when the database cannot be reached instead of carrying on, do nothing sneaky when a module is imported, and so on. Those 10 commits touch only "how it connects"; not a line of his algorithm changed. I was very clear with the agents: what follows my lead is the architecture; the logic is his, and what he delivers is the newest and most correct.

Then the platform was changed to take the program directly from this demonstration copy, registered as a "library-type" external project, named simply pristopy. The copy that used to live inside the platform was deleted.

Looking back, this step was the turning point of the whole path. Before it, his program was "something I had moved in"; after it, it was "something that lives outside the platform, which the platform goes and gets". The copy was still on my computer, one step short of the goal, but the direction was right.

## 5. A new way of working together: a plugin, living in the colleague's own repo

Five days later I changed something more fundamental: the way we work together.

Only at this point in the stocktaking did I see it clearly: I had been maintaining, on behalf of two colleagues, a rewritten version that existed only on my computer. They changed theirs, I changed mine, and every version change and reconciliation had to be done by my own hands. I was chasing "every program on the platform tidied to perfection", and that standard was wearing me down.

I wrote in the decision record: my architecture no longer takes "flawless" as its baseline, only "good enough to use". In industry, too, nobody really fixes all of the legacy.

In practice this is the final shape of the plugin: **the colleague's program stays in the colleague's own repo and runs in their own Python environment; the platform starts a separate, independent process (a subprocess) to run it, copying nothing and rewriting nothing.** The platform guards three things only: the calling interface matches, the output can be collected, and environment variables are supplied centrally by the platform.

The decision has a cost, written in the same record: I gave up any guarantee about how their programs behave. For example, between the two colleagues' programs a file name differs in letter case, so that chaining the originals directly fails to find the file; I used to pad over that quietly inside the platform, and now it is something the author is asked to fix.

Over the next few days the forms moved house as well: the colleagues describe their own forms with the platform's SDK (a toolkit that lets them declare, in their own repo, "these are the inputs my feature needs"), and the platform draws them accordingly. I prepared these changes for them, but as PRs (proposed changes the other side reviews before merging): 18 across four repos, which I only opened and never merged; the authors pressed merge themselves, and by the next day all were in their main branches. Whoever owns a program is the one who accepts changes to it. How this part is designed from the platform's point of view is in [another series](post:col-dp-3-plugin-sdk).

## 6. Before rewiring, make a copy

The new way of connecting worked; next the report workflows had to be rewired from the old features to the new ones. Here I nearly broke my own rule.

In the first version, an agent rewired the six workflows directly. When I saw it I had it changed back: **the originals stay; make a separate copy wired to the new features.** So the platform had twelve: six originals still wired to the old features, six copies wired to the colleagues' repos.

The reason is the sentence from chapter two: old and new computing the same thing can only be verified while the old is still alive. Rewire directly and the old is gone; what would I compare against?

The copies are not a second declaration written out again, either; two such copies would sooner or later be edited separately. They come from the same piece of code with one switch of difference, so apart from "which feature is wired in" they are guaranteed identical. Once both existed, the same period's data ran through both at once: five WOS Word reports and one ESI Word report, compared cell by cell, 0 cells different.

## 7. Retirement: three paths side by side, then six workflows switched

In mid-December I started wrapping up. I took stock first, and the result was a little funny: for the same report figures, the platform had **three paths** that could compute them.

1. The old path: platform features relying on pristopy (the demonstration copy I rewrote).
2. The transitional version: the program is the colleagues', but the forms and checks were written for them by the platform.
3. The target: the feature the colleagues declare in their own repos, with the platform doing nothing but the wiring.

When all three run, it is time to close up. But I did not jump straight to the third. Verification showed that wiring directly to the colleagues' own declared version would drop the checks on the October workflow from over a hundred to forty-odd: the checks the platform used to write on their behalf were not in their version.

That forced a question: should the platform cover for other people's programs at all? My decision was no covering, but the mechanisms have to be added. I went through the covering code in the platform row by row and sorted it into three kinds: what should have been the author's responsibility all along goes back to the author; what only the workflow knows (for instance, "are the schools in this delivered file the ones the settings asked for") stays on the platform; the rest can go. Checks the colleagues declare themselves are attached automatically by the platform to the gates in the workflow. Once that was in, the same workflow had a few more checks than the transitional version.

On 15 December the switch happened in three steps: first to the transitional version, then the figures step to the version colleague A declares himself, and last the Word step to colleague B's own declared version. After each step there was a real run in the isolated test environment and a cell-by-cell comparison of old and new.

The result: **the last stage of all six report workflows was switched; comparing Excel and Word cell by cell between old and new, 0 cells differ.** The round of 14 December alone compared more than seventeen thousand cells across four Excel files. I also fed in a few deliberately broken files; all were stopped, with a message saying who was missing and who was extra.

And the old code? Not a line deleted.

[![The platform's search screen: marked features carry a small "to be removed" badge next to them and can still be found and opened; under one feature is the list of workflows it is used in, with the original and the colleague-repo version side by side](assets/posts/col-lm-6-strangler-order/ctrlk.webp)](assets/posts/col-lm-6-strangler-order/ctrlk.webp)

*What retirement looks like: an old feature only gains a small "to be removed" badge; it can still be found and still runs.*

- The four old report-figure features, the transitional version, the copy of colleague B's program inside the platform, and the six copied workflows are all only marked "to be removed".
- The workflows keep three rollback switches; turn any one off and you are back on the previous way of connecting.
- The versions of the three colleague repos are pinned to the commit that was verified, so they cannot move forward on their own.
- pristopy is still registered, because the old features still rely on it; its last version is also kept on a backup branch.

When to really delete, I have not decided. I lean towards waiting until the colleagues have merged the last few PRs and the new features have been in steady use for a while. The old code is the only way back right now, and a way back should not be dismantled too early.

## 8. What I mean by "two-sided"

I am in the habit of calling this whole thing a "two-sided strangler". Once I started writing, I found "two-sided" can be said in two ways, and both are right.

**The first: both ends of the same line are being replaced.** At colleague A's end what changes is the program itself: C# → Python plus DLLs → all Python → forms declared in his own repo. At my end what changes is how the platform connects to it: verbatim copy → demonstration copy (pristopy) → plugin. Each end moves at its own pace, held together by one agreement: at every step, old and new are compared cell by cell before it counts. So on the day he dropped the DLLs the platform did not have to be rewritten with him; on the day I changed the connection his algorithm did not have to move.

**The second: two fronts are being replaced at the same time.** This chapter is about the report line. At the same time there was another line: authority control and data preparation. What was replaced there is the old system's rule engine, with exactly the same approach: the old system keeps running as the answer, the new is ported verbatim and placed alongside, compared cell by cell, and the old version is unlisted but not deleted. That line is written up in the two deep dives: [eighty thousand rules ported verbatim](post:col-lm-4-rule-core) and [unlisting is not deleting](post:col-lm-6-strangler-order).

Under both readings lies the same set of moves: **coexist, compare cell by cell, mark without deleting, keep a way back.** And both lines cut from the tail: the report line replaced its last stage first, data preparation replaced authority control and matching first, and the database build and import at the very top are still left to the old system. The reason is the same too: only while the old is alive is there an answer to check against.

## 9. Where things stand, and what is still missing

As of 15 December, "back on track" on this line looks like this: the October reports were produced for real on the platform and delivered as usual; the last stage of six workflows runs on programs the colleagues maintain themselves, and the platform no longer keeps a copy of anyone's program; every switch has a cell-by-cell comparison on record.

What is still missing, I list just as clearly:

- The first two stages of these six workflows (fetching data; building the database and authority control) have not been run by anyone on the new path.
- The database redesign has not started.
- One report line (highly cited) has not been rewired, because a subprocess cannot yet "stop halfway and wait for a person to confirm".
- The step that really writes to the database has not yet really written on the new path.
- The last three PRs for the colleagues are open and still waiting for them to merge.
- Two small known discrepancies: the row order at department level may differ from run to run (same content; it becomes fixed once the colleague's fix is merged); and the default "data updated on" date in the report differs from before.

This line took a little over three months from start to finish, and what it replaced was only the last stage of six workflows. Writing this, I look back at the judgement in chapter one that a year was not enough and find it was broadly right. But I am also somewhat more confident than I was: this thing can be replaced, as long as it is one piece at a time, and every piece keeps a way back.

That is the three chapters. For the technical detail, read the two deep dives next: [Eighty thousand Boolean expressions ported verbatim](post:col-lm-4-rule-core) on how the old system's rule engine was ported into Python, proven identical, and taken from 48 minutes to 15 seconds; and [Unlisting is not deleting, a freeze needs written conditions](post:col-lm-6-strangler-order) on who goes first when three implementations of the same thing coexist.
