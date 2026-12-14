By the end of October 2026, "are these two names the same institution" was answered by five separately grown flows in the same team's hands: a rule tree, a threshold-lowering ladder, an address ladder, author binding, and authority-term rules. Every one was in production, and every one had someone depending on its output. The business side's requirement was one sentence: "whatever the data, however many columns, it has to find the right matching tool and complete the match, and the user must not need to know the details."

This post is about folding the five into one pipeline of five fixed stages, with each of the five still cell-identical to its original flow.

Background for those who have not read the rest. I am a research assistant in a university lab, building a research data platform that runs features moved over from a legacy system and a desktop tool. Authority control: mapping inconsistently written institution names onto standard codes. The previous eight posts described an entity-resolution method developed on its own — why the rules, the ladder, the addresses and the authors each grew the way they did; [the rule-core post of the series on taking over the legacy system](post:col-lm-4-rule-core) described how the old system's authority-term rules were ported verbatim. This post is where they meet. The boundary first: the core got its skeleton at the end of October and was filled in in early November, with 323 automatic validation items; the general matching feature built on it had not run successfully on the real dictionary by mid-November. What it proves is that the five old routes give unchanged results on the new pipeline; it does not prove that the new pipeline beats the old ones on real data.

## The problem

The five flows share a lot: all are a left table against a right table; all want "use previously judged answers first"; all end in the same three outcomes, certainly matched, needs a person, no candidate at all; all have human judgements that must be written back and used directly next time. Only the middle section differs, how each one computes: Boolean combinations, a 20-stage similarity ladder, normalised token sets, strong evidence such as ORCID or email, a rule language.

The risk is concrete: all five are in use, and changing a single result means someone downstream receives a different file; three were ported line for line from other people's programs, and I had no authority to change their behaviour. The other constraint is that human time is the most expensive: errors the program can catch must not go to a person, and what a person has judged must not be put to the AI again next round.

## What was mine to decide

| Approach | Cost |
|:--|:--|
| One big function, with parameters selecting the route | the parameters grow until nobody can say which combinations are legal; "cell-identical" becomes five separate proofs for five branches, which is no generalisation at all |
| Switch to an off-the-shelf entity-resolution framework (dedupe, Splink and the like) | the core is a probabilistic model and needs a labelled set, which we do not have; in three flows "correct" is defined by rules, with no answer of the form 0.87. A framework can be plugged in as a sixth core; it cannot be the pipeline |
| A pipeline of fixed stages, each switchable with an injected core; each of the five old flows written as a declaration and compared cell by cell | "what is a stage" has to be got right first; the proof is five proofs |

I took the third. The order of the five stages is not mine: the business side fixed four segments (prior answers → exact match → fuzzy plus AI → human), and I added one stage for rules, giving ① prior answers → ② rules → ③ similarity ladder → ④ AI → ⑤ human. The first version of the alignment check was my design and was rejected by the business side. The three verbatim-ported flows could not change their behaviour. My job was to turn all of this into something provable in code.

## What I did

### One: five stages, three buckets, one veto

[![The five-stage pipeline: unmatched left rows flow down stage by stage, ①②③ return matched and suggested, ④⑤ work on the suggestion bucket; after the run one veto and one alignment check, then three mutually exclusive buckets; below, which stages each of the five facades enables](assets/posts/col-er-9-aca-core/ink-pipeline.en.svg)](assets/posts/col-er-9-aca-core/ink-pipeline.en.svg)

There are only three internal shapes: the candidate table (name, code, every other column kept as is), the pair table (left row, right row, score, which stage and segment matched it, the reason), and the verdict table (the two names, yes/no/uncertain, who judged, when). Every flow is converted into these three on the way in and back into its business format on the way out; keeping conversion apart from computation is what later makes "cell-identical" provable.

How stages hand over is fixed: each stage receives only the left rows the previous stage left unmatched; what ①②③ return as "matched" goes into the matched bucket and their "suggested" is added to the suggestion bucket; ④⑤ work on the suggestion bucket itself, and what they return replaces the whole bucket. One ordering is deliberately immovable: when ④ is on, ③ hands each candidate to the AI the moment it hits at each segment, because the original ladder verifies segment by segment, and asking only after the whole run would change the results.

A human "no" is a veto, applied once at the end of the pipeline: a pair a person has judged "not the same" in the verdict table is removed no matter which stage produced it.

Three buckets, mutually exclusive by left row: matched; suggested (a candidate exists but nothing is settled); unmatched (not a single candidate). The three row counts add up to the left table's row count, an invariant pinned by validation. Every pair carries the reason of which stage and segment matched it, so a person reading the suggestion bucket knows how to read it.

### Two: the alignment check and checkpoints

The business side asked whether there was a mechanism to find out which merge had gone wrong. My first version was a similarity check: measure how alike the two names of a pair are, and when more than half the pairs in a stage look unalike, flag "possibly misaligned as a batch" and list it for a person. The rejection, quoted: "every step should be checked by a better method, not by a person stepping in." Besides, the threshold was a guess; a Chinese name against an English one would always be judged unalike.

The second version became the alignment check: every core returns "these are the two names I compared" (left row, right row, left name, right name), and after each stage the original two tables are consulted to see whether the name at row i is still that name. A broken merge or filter has exactly one signature: the row number written in the pair table no longer points at the name that was compared. On mismatch it raises an error (called `MisalignedError` in the code) and the run fails outright, nothing shown to a person, no AI called. It tests for a program error.

Checkpoints are keyed by "what this stage received". A run stops several times: AI quota exhausted, a person has to judge, the server restarts. Three rules: the namespace is the fingerprint of the whole pipeline, and a different fingerprint does not recognise old checkpoints; a stage's checkpoint is keyed by the input it received, so if an earlier stage's result changes, the later stages naturally fail to recognise their old checkpoints; stages that read the verdict table (①④⑤) never skip, because the verdict table changes. Checkpoints follow the work line; the old engine's checkpoints were keyed by job ID, so a new job could never reconnect.

### Three: five facades, and a rule table for choosing the method

A facade is a pipeline declaration that looks from outside like the original flow, while the stages it enables differ; one facade is one kind of matching job: F1 rule tree enables ①②⑤; F2 ladder ①③④⑤; F3 address all five; F4 author only ②⑤ (two authors with the same name are different people, so prior answers cannot be used); F5 authority terms all five, but ③ only loosens the institution-term segment and only into the suggestion bucket. Stage ① is declared only when a verdict table is present, and it is layered: judged by a person → judged by AI → legacy answers.

For the sentence "the user must not need to know the details", my answer is five rules read in order: right table has authority-term columns → F5; left table has an author column and the right table has author relations such as ORCID or email → F4; a left column name contains "address" → F3; one name column on each side → F2; several columns and the user supplied a rule JSON → F1. Every rule that holds is listed, the first is the recommendation, and each carries a one-line reason; when fewer than three hold, F2 and F1 fill in as fallbacks. The rule table is data; the documentation has the same table for the business side to edit, and validation keeps the two in step.

![The "matching method" dropdown of the general matching feature: automatic (as suggested) plus the five methods F1 to F5](assets/posts/col-er-9-aca-core/method-dropdown.webp)

*Once both files are chosen, the suggestion and the top three are listed automatically; the dropdown defaults to "automatic (as suggested)".*

![The reference page of the general matching feature: what each of the five methods is, and the suggestion rule table](assets/posts/col-er-9-aca-core/reference.webp)

*The same feature's "⓪ Reference" tab; the rule table is the one in the code.*


## How far it is verified

The validation script does the same thing for each flow: same input, one side calls the original program directly, the other goes through the facade, compared cell by cell.

| facade | compared against | data | result |
|:--|:--|:--|:--|
| F1 rule tree | the original rule-tree engine called directly | three hand-computed cases | matched = hand-computed; hit table identical down to the debug info |
| F2 ladder | the original ladder function called directly | seven small-data scenarios, four medium synthetic ones | every adopted/for-human row, the two remaining tables, the AI call count and the verdict table all identical |
| F3 address | four functions of the refilling engine | 300 random addresses × 300 targets, plus 6 hand-computed rows | candidates identical row by row including order; two functions with identical syntax trees (AST) |
| F4 author | the original refilling flow, one year, real engine | one sample file, four strategy orders | de-duplicated refill table cell-identical; every decision row traceable to a pair |
| F5 authority terms | the rule core's `find`; the old system's result table | 20,000 rows × 87,397 terms, plus 5 hand-computed tolerance cases | 20,000 / 20,000 against `find`; 19,999 / 20,000 against the old system; tolerance: 3 into suggestions, 2 blocked |

Two deliberate differences are documented: the original F3 flow finally collapses two identical author rows into one, while here both are kept; F5's tolerance did not exist in the original system, so it goes only into the suggestion bucket.

Not verified:

- The general matching feature has not run successfully on the real dictionary: blocked as a batch by 206 broken terms, with the fix still scheduled. Five flows being cell-identical is an offline proof.
- The method-choosing rule table was checked for a correct first choice only on the five designed kinds of input; real uploads will slip past it.
- The alignment check catches only row numbers pointing at the wrong row; wrong pairs from a threshold that is too loose are not its business.
- "Cell-identical to an uninterrupted run" for checkpoints was proven on small data only; full-period scale was not measured.

## Costs and what is not done

- The five cell-identical proofs have to be maintained for good: whenever an original flow changes, the comparison has to be re-run. It is the only evidence that generalisation changed no behaviour.
- The stages are fixed at five; a need that does not fit can only be met by injecting a composite core into one stage, and as of December no flow has needed a sixth stage.
- Row numbers are what the alignment check relies on, so no transformation may reorder the index; forgetting it means `MisalignedError`.
- "Cell-identical" endorses the old flows' existing behaviour, including two known old behaviours; changing a result is another proof.

## Next

Once a full period ran in a dozen seconds, something previously invisible surfaced: of 810,000 addresses, 180,000 were unmatched, and for 130,000 of them the reason was that the dictionary simply did not contain the institution. The [next post](post:col-er-10-dictionary-gap) is about feeding the dictionary the other way round.
