A pipeline that runs once a year used to have nine steps, with files handed back and forth between people and programs: a program runs and shows a person, the person judges and sends it back, the next program runs, and stops again. Since mid-November 2026 it stops once per stage. By mid-December this year's real list was still being run by a colleague, and the result had not come back.

This post is about gathering "where a person has to step in" into one point in each stage, with not a line changed in the three existing features underneath.

Background for those who have not read the rest. I am a research assistant in a university lab, building a research data platform that runs a few dozen features. Every year this pipeline maps the institution names appearing in several world university ranking lists and in citation databases onto the university's one set of authority codes (authority control: mapping inconsistently written institution names onto standard codes) and delivers a handover table; last year's answers can be reused, this year's new institutions need codes. It has three stages: school names from four world university rankings (QS, THE, ARWU and USNEWS, "the four rankings" below), from the ESI highly cited lists, and from Web of Science (WoS). The three existing features underneath (four-ranking school-name authority control, new institutions, WoS school-name lookup) each have users and each is guarded by a cell-by-cell comparison. The numbers come from the project documents and the progress reports of November and December; the two interruptions during a colleague's real runs in December are the deck's own statements.

## The problem

Three problems surfaced in trial runs: schools with the same name matched wrongly; a school a person had judged "do not take in" last year reappeared this year and the program treated it as new again; a new school had no official code, and downstream programs blocked the moment they met an empty one.

The more fundamental problem was shape: of the nine steps, five were outside the program (fetching lists, target filtering, downloading a list, looking up school names in the citation database, importing) and four inside, and behind each program there was a "show a person" stop, so one round stopped four or five times, and at every stop the person had to re-enter the context.

The constraints were just as clear: not a line of the three features could change; human judgements had to be written back to the historical verdict table (answers a person or the AI has given, used directly next year); and the stops had to use the platform's human-check template rather than grow their own screens.

## What was mine to decide

| Approach | Cost |
|:--|:--|
| Move the old flow onto the platform as it is: one feature per step, one stop behind each | the four-or-five-stops problem survives; the user has to know which feature to click now, and the flowchart lives in people's heads |
| Merge the three underlying features into one new one and rewrite the matching logic | the three features' cell-by-cell comparisons all become void, giving up a year of verification |
| Wrap a feature around the three and call their entry points directly; gather the stops into one; split the human judgements back into each feature's own format | one more layer of adaptation; and the problem of "when each of the three wants to stop, do not let it, remember, and stop once at the end" |

I took the third.

Not mine to decide: "stop once, with no options" was set by the business side, in their words: "This is a new feature, not just quietly running those two features inside ... there is no longer an architecture of 'a person confirms the four rankings, then a person confirms the new institutions again'." The history-first order of matching (judged by a person → last year's answer → judged by AI → exact match → fuzzy plus AI → human) was also set by the business side. The behaviour of the three features underneath is a constraint. Mine is the shape of the shell: how to remember the stops, how to compose one page, how to split it back, and how temporary codes and discards go on the books.

## What I did

### One: one feature run step by step, one handover table gaining columns

![Eleven-step flowchart: three stages (four rankings → ESI → WoS), each step marked as done by a program or by a person](assets/posts/col-er-11-one-stop/flowchart.webp)

*The flowchart on the platform's "⓪ Reference" tab (view only, not clickable). Grey steps are outside the program. Labels anonymised.*

The first field of the form is "which step to run", and its values correspond to the step numbers on the flowchart: ②③ four-ranking authority control plus new institutions, ⑤ judge the new institutions again, ⑦ add ESI into the same table, ⑧ bring the known WoS names from the database, ⑩⑪ WoS school-name lookup written back; the missing numbers are steps done by people outside the program, such as ④ target filtering. Whichever step is chosen, only the cards that step reads appear, with an explanatory card at the top saying what the step does. The names and defaults of the 55 parameter fields are exactly the same as when the three features run separately, and validation pins "every field that is read is visible". The user need not know there are three features underneath.

The three stages share one handover table: the four-ranking stage writes four columns, the ESI stage adds one, the WoS stage adds more. Each stage reads the previous stage's file and adds its own columns, so any stage can be re-run alone.

After the first stage comes one gate: once the four-ranking stage has run and a person has confirmed the list of new institutions, it goes to the target filtering outside the program; on return, ⑤ judges the new institutions once more against the target list and delivers a "target list reconciliation", and 0 rows of change to the main table means pass; if the main table changed, it goes back to "confirm new institutions" and resets. The ESI stage builds on the four-ranking result; if the base is not settled, everything after it is wasted.

### Two: one stop per stage, by not letting it stop and remembering

[![How the single stop is assembled: when the four-ranking segment wants to stop (uncertain, answer doubts) it is not allowed to and the fact is remembered; when the new-institution segment wants to stop (must judge) likewise; the final page lists three classes, each row can be adopted, marked new or discarded; after judging, the decisions are split back into the two features' own progress files](assets/posts/col-er-11-one-stop/ink-stop-once.en.svg)](assets/posts/col-er-11-one-stop/ink-stop-once.en.svg)

The four-ranking segment runs in its "no stop" mode: the uncertain ones (AI gave no answer, uncertain, contradictory) stay in its own review file; when its "answer doubt groups" want to stop by its own rules, the shell remembers, moves the handover table into its own folder, and lets the new-institution segment run on it. The new-institution candidates are the suspected new institutions plus the four-ranking uncertain ones; when it meets "the program dare not decide" and wants to stop, the shell remembers that too.

The final page lists three classes: (a) uncertain in the four-ranking stage and not matched back to an existing code by the new-institution stage; (b) must-judge from the new-institution stage; (c) answer doubt groups. An institution in both (a) and (b) becomes one row with the candidates side by side; one uncertain in the four-ranking stage but matched back to an existing code is not listed, because the program already has an answer. Every row has three buttons: adopt (pick a candidate code), new institution, discard (reason required). (b) and (c) must be fully judged before release, an unpressed (a) follows the new-institution conclusion, and if there is nothing at all it delivers directly. On confirmation the judgements are split back into the two features' progress-file formats, and the two finish by their own write-back rules. The shell calls the three features' entry points directly, changing only where they read and write files; not a line of the three changed.

### Three: history first, discards on the books, temporary codes in and out

The history-first order is fixed: at start the historical verdict table on the database side is read into the work line; on completion only what was added this time is written back (insert-only, no switch). The ESI stage first brings last year's answers by code, and conflicts with the exact match go onto that page for a person.

Discards go on the books too, fixing the second trial problem: a human "discard" is written to the verdict table as "no" plus a separate record; after the new-institution segment runs, any school whose latest human judgement is a discard is switched to must-judge, so when it reappears it is not treated as new automatically.

Temporary codes in and out, fixing the third problem: the program assigns new institutions a temporary code (fixed format, with a country code and a 7-digit serial), blanks it before handing to the three features underneath, and restores it afterwards. The import file for the official authority table does not accept temporary codes; a separate "institutions awaiting official codes" file is delivered. Downstream programs have something to connect to, and no fake code appears in the database.

An AI "uncertain" does not enter history: it stays in this run's work line only, is not written to the historical verdict table and is not read back. The historical table is for answers; written in, next year it would be taken as already judged.

## How far it is verified

- The shell's own validation has 457 items (record of early December, still growing); three cell-by-cell comparison cases guard "the result equals running the two separately".
- The new-institution feature underneath was run on the platform with the 2027 test data: 202 institutions, 5 AI questions → 147 already existing, 51 truly new, 4 undecidable; after human judgement 151 linked back, 51 new, 0 discarded; feeding its own output back and re-running changed 0 cells of the main table.
- A colleague's real runs in December were blocked twice: the WoS lookup stage blocked at 35 places because the "no standard name found" list had not been given its temporary codes back; two days later the temporary code of a renamed new institution was deleted. Both were fixed the same day, but it means that "done, awaiting acceptance" in mid-November had walked only synthetic data.
- Not verified: the 2027 set is test data, not this year's real list; the real list was being run by a colleague, and the result had not come back when this was written. The target-filtering gate's criterion "0 rows of change to the main table" was validated only on the case "run the same list again, result unchanged"; whether a genuinely changed main table correctly returns to "confirm new institutions" was validated by script. The historical verdict table is written back insert-only and has never been reconciled for "who wrote what"; a bad write can only be caught by the snapshot. Both December interruptions occurred in the temporary-code in-and-out; fixed, but too early to call stable.

## Costs and what is not done

- One more layer of adaptation: five stop-point subclasses, progress-file shapes converted back and forth, a work area per stage. Errors in this layer are new errors.
- "Do not let it stop; remember" depends on the three features' stop behaviour staying unchanged; if they change their stops, the shell has to follow.
- Users stop fewer times; that complexity moved into the shell's state machine.
- Temporary-code serials are assigned within one line, so two lines running at once would collide; it runs once a year, and this is not handled.
- No off-the-shelf workflow engine: the problem is not scheduling, it is that the three features' review lists have to be composed into one page and split back after judging, and that is business logic.
- A human "discard" and the AI's "no" sit in the same verdict table, but every row carries who judged and which job, and retrieval prefers the person.

## Where the series stands

Starting from a model experiment that was stopped, the eleven posts do one thing: let programs decide first whether two institution names are the same, hand what they cannot decide to an AI or a person, and use what a person has judged directly next round. The eight method posts left readable scores, bucketing with union-find, a strict-to-loose ladder with a verdict table, and one table split into two; the last three gather them into one pipeline, feed the dictionary in return, and collect the places where a person steps in into one point per stage. The common rule is that what the program can check is not handed to a person, and what a person has judged is not asked again.

What has always been missing is a labelled set, so most of the evidence is reconciliation and cell-by-cell identity between old and new programs; on the platform, none of the three has yet run to completion on this year's real data.
