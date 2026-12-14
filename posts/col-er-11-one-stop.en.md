A pipeline that runs once a year used to have nine steps, with files handed back and forth between people and programs: a program runs and shows a person, the person judges and sends it back, the next program runs, and stops again. Since 2026-11-18 it stops once. This episode is about gathering "where a person has to step in" into one point in the flow, instead of leaving one behind every program.

What the pipeline does fits in a paragraph: every year, the institution names appearing in several world university ranking lists and in citation databases are mapped onto the university's one set of authority codes, and a handover table is delivered; last year's answers can be reused, this year's new institutions need codes. The codename does not matter. What matters is how: three stages and eleven steps, one feature with six modes, one stop, history first, temporary codes in and out, and discards on the books. The numbers come from the project documents and the progress reports of November and December; the two interruptions during a colleague's real runs in December are the deck's own statements.

## The problem

Three problems with the old flow surfaced in trial runs: schools with the same name matched wrongly; a school a person had judged "do not take in" last year reappeared this year and the program treated it as new again; a new school had no official code, and downstream programs blocked the moment they met an empty one. But the more fundamental problem was shape: of the nine steps, five were outside the program (fetching lists, target filtering, downloading a list, looking up school names in the citation database, importing) and four inside, and behind each program there was a "show a person" stop, so one round stopped four or five times, and at every stop the person had to re-enter the context.

The constraints were just as clear. The three existing features underneath (four-ranking school-name authority control, new institutions, school-name lookup in the citation database) each had users and each was guarded by a cell-by-cell comparison; **not a line could change**. Human judgements had to be written back to the historical verdict table and used directly the next year. And this line shares the platform with every other feature, so its stops had to use the platform's human-check template rather than grow their own screens.

## The options compared

**Move the old flow onto the platform as it is: one feature per step, one stop behind each.** The most faithful and the least work. But the four-or-five-stops problem survives unchanged, and the user has to know "which feature do I click now"; the flowchart lives in people's heads.

**Merge the three underlying features into one new one and rewrite the matching logic.** Stops can be designed freely. The cost is that the three features' cell-by-cell comparisons all become void, which is giving up a year of verification.

**Wrap a feature around the three, call their entry points directly with the three unchanged; gather the stops into one, with the judging method switching by the segment it stopped after; split the human judgements back into each feature's own format.** One more layer of adaptation, plus the problem of "when each of the three wants to stop, do not let it, remember, and stop once at the end".

## The decision and why

I took the third.

![Eleven-step flowchart: three stages (four rankings → ESI → WoS), each step marked as done by a program or by a person](assets/posts/col-er-11-one-stop/flowchart.webp)

*The flowchart on the platform's "⓪ Reference" tab (view only, not clickable). Grey steps are outside the program: fetching lists, target filtering, downloading a list, looking up school names in the citation database. The version of 2026-11-16, labels anonymised.*

**One feature, six modes, and a form that grows only the cards that step reads.** The first field of the form is "which step to run", and its values correspond to the step numbers on the flowchart: ②③ four-ranking authority control plus new institutions, ⑤ judge the new institutions again, ⑦ add ESI into the same table, ⑧ bring the known WoS names from the database, ⑩⑪ WoS school-name lookup written back. Whichever step is chosen, only the cards that step reads appear, with an explanatory card at the top saying what the step does; fields that are not shown reach the feature as null, ticked-by-default ones included. The keys, defaults and per-segment parameters of the 55 fields are exactly the same as when the three features run separately, and validation pins "every field that is read is visible". The user need not know there are three features underneath.

**One handover table gains columns all the way.** The three stages share one table: the four-ranking stage writes four columns, the ESI stage adds one, the WoS stage adds more. Merging is not done once at the end; each stage reads the previous stage's file and adds its own columns. This is what "nodes hand over by files only", fixed in the first episode of the previous series, looks like at the business level: any stage can be re-run alone, and the earlier files are still there.

**After the first stage, one gate: target filtering as acceptance.** Once the four-ranking stage has run and a person has confirmed the list of new institutions, it goes to the target filtering outside the program; on return, ⑤ judges the new institutions once more against the target list and delivers a "target list reconciliation", and 0 rows of change to the main table means pass, and this year's target schools are settled; if the main table changed, it goes back to "confirm new institutions" and resets. The gate exists because the ESI stage builds on the four-ranking result; if the base is not settled, everything after it is wasted.

**Stop once.** The business side's words of 11-18, quoted: "This is a new feature, not just quietly running those two features inside ... there is no longer an architecture of 'a person confirms the four rankings, then a person confirms the new institutions again'." So ②③ has no options at all: both the four-ranking match and the new-institution segment run to the end, it stops once only if there is anything for a person to judge, and the outputs are delivered after one confirmation.

[![How the single stop is assembled: when the four-ranking segment wants to stop (uncertain, answer doubts) it is not allowed to and the fact is remembered; when the new-institution segment wants to stop (must judge) likewise; the final page lists three classes, each row can be adopted, marked new or discarded; after judging, the decisions are split back into the two features' own progress files](assets/posts/col-er-11-one-stop/ink-stop-once.en.svg)](assets/posts/col-er-11-one-stop/ink-stop-once.en.svg)

The method is "do not let it stop; remember". The four-ranking segment runs in its "no stop" mode: the uncertain ones (AI gave no answer, uncertain, contradictory) stay in its own review file; when its "answer doubt groups" want to stop by its own rules, the shell remembers, moves that handover table into its own folder, and lets the new-institution segment run on it. The new-institution candidates are the suspected new institutions plus the four-ranking uncertain ones; when it meets "the program dare not decide" and wants to stop, the shell remembers that too. The final page lists three classes: (a) uncertain in the four-ranking stage and not matched back to an existing code by the new-institution stage; (b) must-judge from the new-institution stage; (c) answer doubt groups. An institution appearing in both (a) and (b) becomes one row with the candidates side by side; one uncertain in the four-ranking stage but matched back to an existing code by the new-institution stage is not listed, because the program already has an answer. Every row has three buttons: adopt (pick a candidate code), new institution, discard (reason required). (b) and (c) must be fully judged before release; an unpressed (a) follows the new-institution conclusion. If there is nothing at all, it delivers directly, as the old "no stop" did. On confirmation the judgements are split back into the two features' progress-file formats, and the two finish by their own write-back rules. The three `server_run` entry points are called directly with a relocated ctx, not a line changed; three faithful cases guard "equals running the two separately".

**History first, with the order fixed.** The order set on 11-19: judged by a person → last year's answer → judged by AI → exact match → fuzzy plus AI → human. At start the historical verdict table on the database side is read into the work line; on completion only what was added this time is written back (insert-only, no switch). The ESI stage first brings last year's answers by code, and conflicts with the exact match go onto that page for a person. This is the business version of stage ① in the previous episode's pipeline.

**Discards go on the books too.** The fix for the second problem found in trials (last year's rejects becoming new institutions again): a human "discard" is written to the verdict table as "no" plus a separate record; after the new-institution segment runs, any school whose latest human judgement is a discard is switched to must-judge, so when it reappears it is not treated as new automatically.

**Temporary codes in and out, without polluting the database.** The fix for the third problem (new schools without an official code): the program assigns new institutions a temporary code (fixed format, with a country code and a 7-digit serial), blanks it before handing to the three features underneath, and restores it afterwards. The import file for the official authority table does not accept temporary codes; a separate "institutions awaiting official codes" file is delivered. So downstream programs have something to connect to and no fake code ever appears in the database. The format changed twice in December (country code added, fixed at 14 characters), and the old format is still recognised.

**An AI "uncertain" does not enter history.** A rule set on 12-01: an AI answer of "uncertain" stays in this run's work line only, is not written to the historical verdict table and is not read back from it. The reason: the historical table is for answers, not for records of no answer; written in, next year it would be taken as already judged.

## Consequences

Gains:

- A round went from four or five stops to one per stage, three for the whole line; at each stop the person sees one composed page, not three features' separate review files.
- Not a line changed in the three features underneath, so their own cell-by-cell comparisons remain valid; the shell's own validation has 457 items (record of 12-10, still growing).
- The new-institution feature underneath was run on the platform with the 2027 test data: 202 institutions, 5 AI questions → 147 already existing, 51 truly new, 4 undecidable; after human judgement 151 linked back, 51 new, 0 discarded; feeding its own output back and re-running changed 0 cells of the main table. Once the shell was attached, three cases guard "equals running the two separately".

Costs:

- One more layer of adaptation: five stop-point subclasses, progress-file shapes converted back and forth, a work area per stage. Errors in this layer are new errors.
- "Do not let it stop; remember" depends on the three features' stop behaviour staying unchanged. If they change their stops, the shell has to follow.
- A colleague's real runs in December were blocked twice: on 12-07 the WoS lookup stage blocked at 35 places because the "no standard name found" list had not been given its temporary codes back; on 12-09 the temporary code of a renamed new institution was deleted. Both were fixed the same day, but it means that "done, awaiting acceptance" on 11-17 had walked only synthetic data.
- "Stop once" is said to the line's users. For the shell's author the complexity did not disappear; it moved into the state machine.

## Not yet verified

- The 2027 set is test data, not this year's real list. The real list was being run by a colleague in December, and the result had not come back when this was written.
- The target-filtering gate's criterion "0 rows of change to the main table" was validated only on the ⑤-is-idempotent case; whether a genuinely changed main table correctly returns to "confirm new institutions" was validated by script.
- The historical verdict table is written back insert-only and has never been reconciled for "who wrote what"; a bad write can currently only be caught by the snapshot.
- The "blank before, restore after" of temporary codes passing through the three features is where both December interruptions, 12-07 and 12-09, occurred. Fixed, but too early to call stable.

## What a senior engineer would ask

**Why not an off-the-shelf workflow engine (Airflow, Prefect) for these nine steps?**
The platform already has a workflow declaration for this line (nodes hand over by files only), and this feature is five of its nodes. The problem is not scheduling, it is the "composition" of human stops: three features each want to stop, and someone has to compose their review lists into one page and split the judgements back. That is business logic, not an orchestrator's job.

**Not a line changed in the three features: principle or laziness?**
Principle, with a price. Each has users and a cell-by-cell comparison; changing a line means redoing the verification. The shell's extra layer of adaptation is the price of "do not touch".

**What happens on Linux, or across machines?**
Pure Python, runs on Linux as it is. State is files in the work line, one directory per line; the three stages share that directory, and sharing across machines means sharing it. Temporary-code serials are assigned within one line, so two lines running at once would collide; it runs once a year, and this is not handled.

**A human "discard" written as "no", mixed with the AI's "no": doesn't that cause trouble?**
Every row in the verdict table carries who judged (person, AI, legacy answer), which model, which job, and retrieval prefers the person; a discard is a separate record marked by source. They sit in one table, but not at one level.

## The three episodes together

A five-stage pipeline lets five flows share one set of buckets and one veto; a pair of dictionary-feeding tools admits that no algorithm matches what the dictionary lacks; one shell gathers the places where a person must step in into a single point. The three have one sentence in common: **what the program can check is not handed to a person, and what a person has judged is not asked again.**
