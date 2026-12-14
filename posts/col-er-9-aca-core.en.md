By the end of October 2026, "are these two names the same institution" was answered by five separately grown pipelines in the same team's hands: a rule tree, a threshold-lowering ladder, an address ladder, author binding, and authority-term rules. Every one was in production, and every one had someone depending on its output. The business side's requirement was a single sentence: "whatever the data, however many columns, it has to find the right matching tool and complete the match, and the user must not need to know the details."

This episode is about folding the five into one pipeline, such that **each of the five stays cell-identical to its original flow**. The previous eight episodes explained why each of the five grew the way it did ([rules](post:col-er-1-rules), [the ladder](post:col-er-2-ladder), [the library](post:col-er-3-library), and so on); [episode four](post:col-lm-4-rule-core) of another series explained how the authority-term rules were ported verbatim. This episode is where they meet.

The boundary first: this core got its skeleton on 2026-10-28, was filled in on 11-02, gained checkpoints on 11-03, and has 323 automatic validation items; the general matching feature built on it had not yet run successfully on the real dictionary by mid-November (blocked as a batch by 206 broken terms). What it proves is "the five old routes give unchanged results on the new pipeline", not "the new pipeline beats the old ones on real data".

## The problem

Taken apart, the five flows share more than they seem to: all are a left table against a right table; all want "use previously judged answers first"; all end in the same three outcomes, certainly matched, needs a person, no candidate at all; three use AI, two do not; all have human judgements that must be written back and used directly next time. What differs is the middle section, how each one computes: the rule tree is Boolean combinations of arbitrary columns, the ladder is 20 stages of similarity from strict to loose, addresses are normalised token sets, authors are strong evidence such as ORCID, email and co-authors, and authority terms are a rule language.

The risk of generalising is just as concrete: all five are in use, and any "unification" that changes a single result means someone downstream receives a different file. Three of the five were ported line for line from other people's programs, and I had no authority to change their behaviour.

The other constraint is people: the last gate of matching is always human, and human time is the most expensive. So the pipeline must not hand to a person errors the program could catch itself, and must not run AI again next round on something a person has already judged.

## The options compared

**One big function, with parameters selecting the route.** The differences between the five written as if-branches in one function. Fastest, but the middle sections differ too much in shape; the parameters would grow until nobody could say which combinations are legal, and "cell-identical" would become five separate proofs for five branches, which is no generalisation at all.

**Switch to an off-the-shelf entity-resolution framework (dedupe, Splink and the like).** Their core is a probabilistic model: learn weights from labelled pairs and give each pair a probability. Two problems: we have no labelled set (the previous eight episodes said repeatedly that there are no accuracy figures precisely because there is none); and in three of the flows "correct" is defined by rules, not probability. Whether the authority term `$RIVERTON$` hits has no answer of the form 0.87. A framework could be plugged in as a sixth core; it cannot be the pipeline.

**One pipeline with fixed stages, each stage switchable and its core injected; each of the five old flows written as a declaration, then compared cell by cell.** Slow because "what is a stage" has to be got right first, and the proof is five proofs; in return the five flows share one set of buckets, one veto, one checkpoint mechanism and one alignment check.

## The decision and why

I took the third. Five stages in a fixed order: **① prior answers → ② rules → ③ similarity ladder → ④ AI → ⑤ human**. The order is not mine: the business side fixed four segments on 10-27 (prior answers → exact match → fuzzy plus AI → human), plus one stage for rules. My job was to turn it into something provable in code.

[![The five-stage pipeline: unmatched left rows flow down stage by stage, ①②③ return matched and suggested, ④⑤ work on the suggestion bucket; after the run one veto and one alignment check, then three mutually exclusive buckets; below, which stages each of the five facades enables](assets/posts/col-er-9-aca-core/ink-pipeline.en.svg)](assets/posts/col-er-9-aca-core/ink-pipeline.en.svg)

**Three internal shapes, and only three.** The candidate table `Entities`: one name column to compare, one code column, every other column kept as is (a rule stage that needs another column reads it directly). The pair table `Pairs`: left row number, right row number, score, which stage and segment matched it, the reason. The verdict table `Verdicts`: the two names (sorted, smaller first, the same rule the AI cache uses), yes/no/uncertain, who judged, when. Every flow is converted into these three shapes on the way in and back into its business format on the way out. Keeping that conversion layer apart from the computation is what later makes each "cell-identical" provable.

**How stages hand over is fixed.** Each stage receives only the left rows the previous stage left unmatched; whether the right table shrinks is up to the core (the one-to-one ladder removes authority rows that have been taken; rule matching does not). What ①②③ return as "matched" goes into the matched bucket and their "suggested" is added to the suggestion bucket; ④⑤ work on the suggestion bucket itself, and the suggestions they return **replace** the whole bucket. A stage with no core injected is skipped with one log line; a disabled stage likewise. Once the left table is fully matched, the later stages do not run.

One ordering is deliberately immovable: when ④ is on and its core has a verification function, ③ hands each candidate to the AI the moment it hits at **each segment**, not after the whole ladder has run. The original ladder verifies segment by segment (episode two); asking only after the run would change the results. So ④'s own pass handles only the suggestions not yet put to the AI.

**A human "no" is a veto, applied once.** A pair a person has judged "not the same" in the verdict table is removed no matter which stage produced it. The rule sits at the end of the pipeline and is applied once, rather than implemented in each core: given a verdict table, all five flows behave the same, and no core needs to know someone is vetoing it.

**Three buckets, mutually exclusive by left row.** Matched; suggested (a candidate exists but nothing is settled: AI uncertain, no answer, contradiction, call limit reached, no AI connected); unmatched (not a single candidate). A row sits in exactly one bucket, and the three row counts add up to the left table's row count, an invariant pinned by validation. Every pair carries the reason "matched at which stage, which segment", so a person reading the suggestion bucket knows whether this is an AI "uncertain" or a fuzzy hit at ladder segment 17 that nobody verified. `left_rest` is also provided, suggested plus unmatched, because the "unpaired" file of two existing tools is defined exactly that way and could be wired up unchanged.

**Alignment check: no guessing; on error, fail.** This deserves more words, because the first version was rejected. The business side asked on 10-28: "two names that have nothing to do with each other cannot end up paired; is there a mechanism to find out which merge went wrong?" My first version was a similarity check: measure how alike the two names of a pair are, and when more than half the pairs in a stage look unalike, flag "possibly misaligned as a batch" and list it for a person. The rejection, quoted: "This is in essence the job you want the AI to do well, and you are throwing it back to a person ... every step should be checked by a better method, not by a person stepping in." Besides, the threshold was a guess; a Chinese name against an English one would always be judged unalike.

The second version became the alignment check: every core returns "these are the two names I compared" (left row, right row, left name, right name), and after each stage the original two tables are consulted: is the name at row i still that name? A broken merge, `reset_index` or filter has exactly one signature: the row number written in the pair table no longer points at the name that was compared. On mismatch it raises `MisalignedError` and the run fails outright, nothing shown to a person, no AI called. No guessing, no threshold, and it tests for a program error, not for how alike the data looks. The first version and why it was dropped are kept in the documentation.

**Checkpoints keyed by "what this stage received".** A full run of these flows takes minutes to hours and gets interrupted: AI quota exhausted, a person has to judge, the server restarts. The checkpoint design has three rules. First, the namespace is the fingerprint of the whole pipeline (left table, right table, verdicts brought in, every stage's settings); a different fingerprint does not recognise old checkpoints. Second, a stage's checkpoint is keyed by the input it received (unmatched left rows, right table, contents of both buckets) and stores what the core returned (before the veto), so if an earlier stage's result changes, the later stages naturally fail to recognise their old checkpoints, and the result is cell-identical to a single uninterrupted run. Third, **stages that read the verdict table never skip**: ① prior answers, ④ AI, ⑤ human, because the verdict table changes (a person has just judged, the AI has just answered) and an old result would be wrong; their own way of resuming is the verdict table itself (what has been asked is not asked again). Where checkpoints live is decided by the platform; the core receives only a very small storage interface. The old engine wrote its checkpoints into the repository root, keyed by job ID, so "resume" with a new job could never reconnect; these checkpoints follow the work line.

**Five facades, each enabling different stages.** One pipeline declaration is one kind of matching job: F1 rule tree enables ①②⑤; F2 ladder ①③④⑤; F3 address all five; F4 author only ②⑤ (two authors with the same name are different people, so "prior answers" cannot be used); F5 authority terms ①②③④⑤, but ③ only loosens the institution-term segment while the qualifier is still judged by the rule language, and only into the suggestion bucket. Stage ① is declared only when a verdict table is present, and it is layered: judged by a person → judged by AI → imported legacy answers, each layer compared verbatim first and then after cleaning, and a hit in one layer stops the search in the next.

**Cell-identical, one proof per flow.** The validation script does the same thing for each: same input, one side calls the original program directly, the other goes through the facade, compare cell by cell (2026-11-02):

| facade | compared against | data | result |
|:--|:--|:--|:--|
| F1 rule tree | the original rule-tree engine called directly (seven files blob-identical) | three hand-computed cases (names only, AND, one row hitting several with an index not starting at 0) | matched = hand-computed; hit table identical down to the debug info |
| F2 ladder | the original `run_ladder` called directly | seven small-data scenarios, four medium synthetic ones | every adopted/for-human row, the two remaining tables, the AI call count and the verdict table contents all identical |
| F3 address | four functions of the refilling engine | 300 random addresses × 300 targets, plus 6 hand-computed rows | candidates identical row by row including order; configuration identical to the character; two functions AST-identical |
| F4 author | the original refilling flow, one year, real engine | one sample file, four strategy orders | de-duplicated refill table cell-identical; every decision row traceable to a pair |
| F5 authority terms | the rule core's `find`; the old system's result table | 20,000 rows × 87,397 terms, plus 5 hand-computed tolerance cases | 20,000 / 20,000 against `find`; 19,999 / 20,000 against the old system (the 1 = full-width space); tolerance: 3 into suggestions, 2 blocked |

Two deliberate differences are documented: the original F3 flow finally collapses two identical author rows into one, while here both are kept (row numbers are not renumbered); F5's tolerance did not exist in the original system, so it goes only into the suggestion bucket and never adopts anything by itself.

**Choosing the method: a rule table, not a model.** For the sentence "the user must not need to know the details", my answer is five rules read in order: right table has authority-term columns → F5; left table has an author column and the right table has author relations such as ORCID or email → F4; a left column name contains "address" → F3; one name column on each side → F2; several columns and the user supplied a rule JSON → F1. Every rule that holds is listed, the first is the recommendation, and each carries a one-line "why this one" for the user; when fewer than three hold, F2 and F1, which run on any data, fill in as fallbacks, marked as such. The table is data; the documentation has the same table for the business side to edit, and validation keeps the two in step.

![The "matching method" dropdown of the general matching feature: automatic (as suggested) plus the five methods F1 to F5](assets/posts/col-er-9-aca-core/method-dropdown.webp)

*The general matching feature on the platform: once both files are chosen, it lists the suggestion and the top three automatically; the dropdown defaults to "automatic (as suggested)", and section ③ shows only the parameters of the chosen method. Screen from 2026-11.*

![The reference page of the general matching feature: what each of the five methods is, and the suggestion rule table](assets/posts/col-er-9-aca-core/reference.webp)

*The same feature's "⓪ Reference" tab; the rule table and the descriptions of the five methods are the ones in the code, not a separate copy.*

**Dependency direction, kept by validation.** At module level the core package knows only the standard library and pandas; the ladder, the AI and the rule core are imported inside functions; the one sub-folder holding the rule-tree engine may use the string-matching SDK, and the package root does not pull it in. It does not know the platform (no ctx); its reporting interface is a tiny Protocol (log, progress, api_call, check_cancel) that the platform's JobContext happens to satisfy, and in tests a function that collects messages will do.

## Consequences

Gains:

- For the first time the five flows share one vocabulary: three buckets, one verdict table, one veto, one fingerprint. A human "no" judged in one flow is respected by the other four.
- A new matching need no longer grows a sixth flow; write a pipeline declaration and inject the cores. The "history first" change to school-name authority control on 11-10 (judged by a person → last year's answer → judged by AI → only then the ladder) runs stage ① of this pipeline's F2, with the ladder segment reused; the pipeline in episode eleven later followed the same order.
- Since the alignment check went in, errors of the "row numbers wired wrong" kind are found when the run fails on the spot instead of when a person reading the suggestion bucket finds it odd.

Costs:

- The five cell-identical proofs have to be maintained for good: whenever an original flow changes, the comparison on the facade side has to be re-run. That cost is deliberate, because it is the only evidence that generalisation changed no behaviour.
- The stages are fixed at five. A need that does not fit (say, another round of rules after ③) can currently only be met by injecting a composite core into one stage.
- All three shapes are pandas DataFrames, and row numbers are what the alignment check relies on, so no transformation may reorder the index. Downstream has to remember that constraint; forgetting it means `MisalignedError`, though at least it fails rather than going quietly wrong.
- Checkpoints are stored with pickle and may only read files written by their own work line; after a pandas upgrade old checkpoints are not recognised.

## Not yet verified

- **The general matching feature has not yet run successfully on the real dictionary.** The verification table of 11-17 says "blocked as a batch by 206 broken terms when fed the real authority dictionary"; the fix (skip broken terms) was still scheduled at the time. Five facades being cell-identical is an offline proof; the experience on real data is a separate matter.
- The method-choosing rule table was checked for "correct first choice" only on the five designed kinds of input. Column names in real uploads vary wildly, and a criterion like rule 3 (a column name containing "address") will miss.
- The alignment check catches only "row number points at the wrong row". Two entirely unrelated names correctly paired because some ladder segment's threshold was too loose is not its business; that belongs to the suggestion bucket.
- "Cell-identical to an uninterrupted run" for checkpoints was proven on the validation script's small data; interrupted re-runs at full-period scale were not measured here.

## What a senior engineer would ask

**Why not an off-the-shelf entity-resolution framework?**
There is no labelled set, and in three flows "correct" is defined by rules. A framework's probabilistic model can be plugged into ③ or ④ as one more core, and the pipeline does not object; but what the pipeline itself requires is "every stage replaceable, and the replacement provable", and that is not something a framework provides.

**Aren't five fixed stages too rigid?**
Yes. But the rigidity is a priced choice: because the meaning of each stage is fixed, the three buckets, the veto, the checkpoints and the alignment check are written once. As of December no flow has needed a sixth stage; when one does, grow a composite core first and see whether it holds, and change the pipeline only if it does not.

**What happens on Linux, or across machines?**
The core needs only the standard library and pandas and runs on Linux as it is. Checkpoints are files that follow the work line's directory; sharing them across machines means sharing that directory (or swapping in another Checkpoint implementation, whose interface has five methods). AI verification is sequential, so more machines do not help; real speed would come from sharding candidate generation in ③, but at full-period scale the bottleneck today is the AI call limit, not computation.

**Isn't "cell-identical" endorsing the old flows' mistakes?**
Yes, and the documentation lists two known old behaviours that were kept (F3's de-duplication, the ladder's handling of two empty names). Generalisation had one goal: change no result. Changing a result is another commit and another proof. Only after proving "the same" does one earn the right to say "this difference is intentional".

## Next

Once a full period ran in a dozen seconds, something previously invisible surfaced: of 810,000 addresses, 180,000 were unmatched, and for 130,000 of them the reason was that the dictionary simply did not contain the institution. No algorithm matches what the dictionary does not have. [Episode ten](post:col-er-10-dictionary-gap) is about feeding the dictionary the other way round.
