After 10,158 LLM verdicts had accumulated, I went back and counted: only 443 said "the same institution", 4.4%. Among the candidates that string similarity found very alike and sent for verification, about 95 pairs in every 100 were judged not to be the same. The ratio needs discounting: as the post explains later, the "keep only the top score per row" filter was not working then, so what went to the AI was not just each school name's closest candidate, and the denominator was inflated. What it supports is the weaker claim: a score above threshold does not mean the same institution, and what fuzzy matching gives is a suggestion.

This post is about the core of the desktop tool: a 20-stage one-to-one elimination ladder, and a verification layer that wraps the LLM; what was mine to decide, how far it is verified, and what broke.

Background first. Authority control maps inconsistently spelled institution names onto standard ones; here the names are schools on four world university rankings (QS, THE, ARWU and USNEWS), spelled differently every year, to be mapped onto a standard institution list for library and institutional-research staff. The problem is one to one: each school name on a list corresponds to exactly one institution. The desktop tool's code is mine (14 of the 707 commits on its `dev` branch are marked AI-assisted); the ladder and the verification layer are mine, took shape in November 2025, and the end of the post reaches the platform version a year later. All institution names are made up.

## The problem

I have a rule-tree matching engine: a piece of JSON states which two columns to compare, with which algorithm and threshold, combined into a tree with AND/OR, and the engine cuts all pairs of the two tables into batches of 5,000 for a process pool. Changing conditions needs no code change, but it answers only true or false, keeps no score and cannot rank, so it does not suit a one-to-one problem.

A single threshold does not work either: set high it misses matches, set low it makes wrong ones; even discounted, the 4.4% at the top says that most candidates above a threshold are not the same institution.

## What was mine to decide

| Approach | Cost |
|:--|:--|
| One universal fuzzy threshold | Either misses matches or makes wrong ones |
| Ask the LLM about every pair of the two tables | N×M pairs; neither the cost nor the time is feasible |
| An off-the-shelf record-linkage package | Mostly probabilistic models, hard to explain rule by rule and hard to reconcile; cannot keep the old system's semantics of "a standard term with constraints" |
| A ladder from strict to loose, removing matches from both sides, asking the LLM only about the fuzzy ones | Depends on the one-to-one premise; thresholds are empirical |

I took the ladder. It was not there from the start; in two weeks of mid-November the flow chart went through three versions. v1 ran each ranking source once, exact first, then fuzzy, the rest to people, and the manual block was the largest. v3 became staged iterative cleaning: match, remove successes from both sides, lower the threshold on failure and run another stage, with the premise written down as "usable if and only if both sides are one-to-one". v4 ran the ladder for each of the four ranking systems first, then a colleague's filter program and AI matching, then wrote back to this year's mapping table.

[![Three versions of the flow: v1 matches each source table by table and hands the rest to people; v3 becomes staged iteration with falling thresholds and removal on match; v4 puts a colleague's filter program and AI matching last](assets/posts/col-er-2-ladder/ink-flow-evolution.en.svg)](assets/posts/col-er-2-ladder/ink-flow-evolution.en.svg)

Not mine: the one-to-one nature of the problem, the standard institution list, the yearly manual review and last year's answers all belong to the business side; the filter program is a colleague's. Mine were the number of stages and their thresholds, the verification layer, the verdict cache, and the classes used to reconcile with last year's answers.

## What I did

### One: the ladder, 20 stages, strict to loose

[![The 20-stage ladder: the first 2 stages adopt exact matches directly, the 18 fuzzy stages send candidates through the LLM first, and matches are removed from both tables](assets/posts/col-er-2-ladder/ladder.en.svg)](assets/posts/col-er-2-ladder/ladder.en.svg)

The first 2 stages are exact: equal after cleaning, adopted directly, no AI involved. The next 18 are fuzzy: 6 similarity algorithms, thresholds falling from 0.975 to 0.8, and every candidate verified by the LLM before adoption. A confirmed match is removed from both tables at once, and the next stage compares only what is left. Once the certain ones are matched off, the looser thresholds later face fewer candidates, and the chance of a wrong match falls with them.

The thresholds include numbers such as 0.9613 and 0.9038. They were set by running threshold experiments per algorithm and seeing where wrong matches started to appear: Jaro-Winkler at 0.9613 and 0.95, letter-level LCS at 0.9375 and 0.9038, word-level LCS, Jaccard and Levenshtein all at 0.8. Empirical values tuned on school-name data; there is no labelled set, so no precision or recall to report. That is why a fuzzy stage always goes through verification.

[![Seven things inside one stage: score, keep the best per row, check the cache, ask the AI, consensus, remove from both sides, write the resume point](assets/posts/col-er-2-ladder/ink-stage-inner-loop.en.svg)](assets/posts/col-er-2-ladder/ink-stage-inner-loop.en.svg)

Seven things happen inside one stage, in a fixed order: score the remaining A × B; keep what passes the threshold, with only the best score per A row; check the verdict cache; ask the AI about unanswered pairs, 20 per batch; consensus; remove matches from A and B at once; write the remaining indices and the stage number to a file, which is both the resume point and the record of how many each stage matched and asked. Each stage is O(|A|·|B|), but both sides shrink monotonically.

### Two: the verification layer, the LLM as an expensive, unreliable external dependency

[![The verification layer: check the cache first, send unanswered pairs to two models in batches of 20, accept only when they agree, and store all three kinds of answer](assets/posts/col-er-2-ladder/verdict.en.svg)](assets/posts/col-er-2-ladder/verdict.en.svg)

An LLM is costly, it fails, its reply format drifts, and a single model can be confidently wrong. I wrapped it in a layer, and the layer above knows only "questions in, labels out":

- 20 pairs per batch, asking "are these two the same institution", with only three answers, yes, no, uncertain; if the count or the format is off, the whole batch is retried.
- An answer is accepted only when two models agree; disagreement is recorded as uncertain.
- A verdict is stored under the two names sorted, so either order is the same entry, reusable across years and ranking lists; negative answers are stored too, because negatives are the bulk.
- The call runs in a subprocess and keys are stored encrypted; if the LLM side dies, the main program is not dragged down.

One round's cost is on record: 19,118 calls, about NT$95 for the two models together, Gemini about US$2.60 for 250 thousand input and about 6.44 million output tokens, ChatGPT about NT$11. In the same round the AI found 231 matched pairs, of which human review found 4 wrong and sent 24 back for a human verdict; that is the deck's statement, not something I re-ran.

[![The Gemini cost of that round: 250 thousand input and about 6.44 million output tokens, about US$2.60](assets/posts/col-er-2-ladder/deck-gemini-cost.webp)](assets/posts/col-er-2-ladder/deck-gemini-cost.webp)

For conflicts between the two models, the deck planned to pin down model parameters, random seed and temperature and ask again. What the code finally does is accept only on agreement and otherwise record uncertain for a person, because "control the randomness" first had to prove reproducibility, and that experiment later answered no, as described below.

### Three: a verdict is not the end, reconcile with last year's manual answers

Consensus cannot block two models erring in the same direction. So there is one more gate after verification: the result is reconciled against last year's manual answers and sorted into five classes in an Excel handover file: correct, in doubt, lost and back-filled, new, possibly a new institution. An answer that differs from last year's is marked "in doubt" and goes to a person. The tool has no interactive review interface; human confirmation relies on that Excel file.

## How far it is verified

What the cache holds now, counted by reading the files:

| Verdict | Entries |
|:--|--:|
| The same institution | 443 |
| Not the same | 9,599 |
| Uncertain | 116 |
| Total | 10,158 |

The two models agreed in 98.9% of cases. Two definitions have to be kept apart: 19,118 is the number of calls in one round, 10,158 the cumulative number of verdicts when the files were read a year later; one call asks 20 pairs, the same pair may be asked once per model, and incomplete answers are retried, so neither number can be derived from the other.

Two negative results. Gathering all candidates for one school name into a bucket and asking in one go saved little: each question got longer, the format drifted more often, and there were more retries. AI answers are not reproducible: with the cleaning of 17 schools' authority terms as the task, two flagship models were each asked three times, the same question gave different answers on different runs, and the more complex the question the more they changed. That decided that consensus stays at "accept only on agreement", and that AI "uncertain" verdicts were later kept out of the history.

A year later I led a full inventory and caught three things that had broken:

1. The scores were not kept. A fuzzy candidate's score was recorded as a fixed 1.0, so the filter "keep only the best per row" did nothing, every hit went to the AI, and within one stage a school name could match several. Fixing it would change historical results, so the desktop version is frozen as a reference and real scores are recorded in the platform version.
2. The rule-tree engine silently compared less. The batch was reset on every new row of reference data and sent only when full or at the very last item; measured at 24 rows against 4 at 5,000 per batch, it should compare 96 pairs and compared 24. Nobody noticed for over a year because the regression test compared old and new output of the same engine, and both lost the same pairs. Missed matches, not wrong ones; the count is not quantified. The lesson: comparing a thing with its own lineage only proves it did not change, and acceptance since then is always against an independent baseline.
3. The cache never expires. The key has no version or source, so after a school is renamed or merged old verdicts do not lapse; an API failure was also once written as "uncertain" and left in the cache.

After the same ladder was rewritten on the platform and run on that year's real ranking data, three sets of numbers, all as the deck states them:

[![Full run of one source: pair by pair without filtering 73.6 minutes; last year's answers first 45.5 minutes; batch scoring 11.8 seconds; both 9.4 seconds](assets/posts/col-er-2-ladder/deck-platform-speed.webp)](assets/posts/col-er-2-ladder/deck-platform-speed.webp)

- The algorithm: a full run of one source, pair by pair without filtering as the desktop version did, 73.6 minutes; filtering by last year's answers first, 45.5 minutes; batch scoring instead of pair by pair, 11.8 seconds; both, 9.4 seconds. The deck's "about 470× faster" is 73.6 minutes divided by 9.4 seconds.

[![Match rates for six sources and the reconciliation with last year: 9,268 the same, 0 different](assets/posts/col-er-2-ladder/deck-platform-lastyear.webp)](assets/posts/col-er-2-ladder/deck-platform-lastyear.webp)

- Last year's answers first: across six sources, 9,268 entries the same as last year and 0 different, with match rates from 76.7% to 97.8%. "0 different" proves that last year's answers were not changed, not that this year's new matches are right.

[![How much to ask the AI: original 7,921 groups / 438 calls; last year's answers first 4,092 / 234; multiple choice 990 questions / 122 calls; actual run 949 / 121](assets/posts/col-er-2-ladder/deck-platform-ai-questions.webp)](assets/posts/col-er-2-ladder/deck-platform-ai-questions.webp)

- The AI answers multiple choice, one question per school name with the top 5 candidates and 10 questions per call, and only about the doubtful: the original yes/no per pair would have asked 7,921 groups in 438 calls; the multiple-choice run actually asked 949 questions in 121 calls. The deck's arithmetic: 87% fewer questions, 64% lower cost, 72% fewer calls.

Not verified: there is no accuracy figure, the thresholds are empirical and the LLM verdicts have no labelled set, so all I can say is "reconciled against last year's manual answers". A handover deck records that the platform version, replaying the desktop version's matches, agreed on 5,864 of 5,869 pairs; that is the document's statement, and I did not re-run it. The tail-batch defect's effect on historical output is not quantified. There is no single test entry point and no CI.

## Costs and what is not done

- The whole design depends on the one-to-one premise; with many names for one institution the whole ladder has to change.
- Consensus multiplies cost by the number of models. The platform version defaults to a single model with consensus as a switch; the verdicts in the cache were all produced in the two-model period.
- The cache key has no version or source, and never expires.
- The tail-batch defect is still not fixed in the desktop version: the fix is a few lines, but every historical output would need re-running and re-confirming, and the tool is being replaced by the platform version.
- No interactive review interface. The 4.4% only says that few of the candidates sent for verification were judged the same; whether the verdicts themselves are right was not measured.

## Next

The ladder solved one to one, a few thousand rows. The other job of the same month was hundreds of thousands against tens of thousands, 23.1 billion pairs, with no AI in it, only complexity: the [next post](post:col-er-6-231-billion).
