After 10,158 LLM verdicts had accumulated, I went back and counted: only 443 said "the same institution". 4.4%.

In other words, among the candidates that string similarity found "very alike" and sent for verification, about 95 pairs in every 100 were judged not to be the same institution. What fuzzy matching gives is a suggestion, not an answer.

This episode is about the core of the institution-name matching tool: a 20-stage one-to-one elimination ladder, and a verification layer that wraps the LLM. It is the step after the experiments of [episode one](post:col-er-1-rules) and the [bucketing](post:col-er-4-patent-bucketing); the ladder took shape in November 2025, and the postscript at the end runs to November 2026.

(I am the main author of this desktop tool: the repository has 1,078 commits, only 14 of them marked as AI-assisted, all after 2026-06-22. The ladder and the verification layer were designed and written by me; the package upgrades, the full inventory and the handover documents from June 2026 on are where I led design and acceptance with AI-assisted implementation. All institution names in the text are made up.)

## The problem

School names on the various ranking lists are spelled differently every year. The job is to map each of them back to a standard institution list, for library and institutional-research staff.

The problem has one important property: **it is one to one.** Each school name on a list corresponds to exactly one standard institution.

I also have a rule-tree matching engine: a piece of JSON states which two columns to compare, with which algorithm and threshold, combined into a tree with AND/OR; the engine cuts all pairs of the two tables into batches (5,000 per batch) and runs them in a process pool. Its merit is that changing conditions needs no code change. But it answers only true or false and keeps no score, so it cannot rank or say "which one this name resembles most". It does not suit a one-to-one problem.

A single threshold does not work either. Set it high and matches are missed; set it low and wrong matches appear. And the 4.4% at the top says how many wrong ones there would be.

## The options compared

| Approach | Upside | Problem |
|:--|:--|:--|
| One universal fuzzy threshold | Simple | Either misses matches or makes wrong ones |
| Ask the LLM about every pair of the two tables | No thresholds to tune | N×M pairs; neither the cost nor the time is feasible |
| An off-the-shelf record-linkage package | No need to look after performance and correctness myself | Mostly probabilistic models, whose results are hard to explain rule by rule and hard to reconcile; and it could not keep the old system's semantics of "a standard term with constraints" |
| A ladder from strict to loose, removing matches from both sides and asking the LLM only about the fuzzy ones | Cost concentrates on the fuzzy zone; how many each stage resolved is on record | Depends on the one-to-one premise; thresholds are empirical |

## The decision and why

### How the flow arrived at a ladder: v1, v3, v4

The ladder was not there from the start. In two weeks of mid-November 2025 the flow chart went through three versions; the numbers are the decks' own, and the v2 in between left no diagram.

[![Three versions of the flow: v1 matches each source table by table and hands the rest to people; v3 becomes staged iteration with falling thresholds and removal on match; v4 puts a colleague's filter program and AI matching last](assets/posts/col-er-2-ladder/ink-flow-evolution.en.svg)](assets/posts/col-er-2-ladder/ink-flow-evolution.en.svg)

- **v1 (deck of 19 November)**: each ranking source runs once: this year's names are exact-matched against last year's table, then against the historical table, then fuzzy-matched (and only if the match is a unique one-to-one), and the rest goes to people; the output is split into one-to-one, one-to-many and one-to-none. The trouble: the fuzzy step had no rule for its threshold, and the manual block was the largest.
- **v3 (deck of 18 November; numbered per the recap of 30 December)**: it became "staged iterative cleaning": filter, match, remove successes from both sides, lower the threshold on failure and run another stage, stop automatically at the boundary. The premise was written down: **usable if and only if both sides are one-to-one.** Each stage's threshold is fixed by experiment first. That is the ladder.
- **v4 (deck of 30 December)**: only after the four ranking systems have each run the ladder does the output enter a colleague's filter program (which finds the institutions that need work) and AI matching, then it is written back to this year's mapping table; the ladder's "no" answers also go into the negative rule table, so next year does not ask again. People and AI moved to the end, and see only the filtered slice.

### The ladder: 20 stages, strict to loose

[![The 20-stage ladder: the first 2 stages adopt exact matches directly, the 18 fuzzy stages send candidates through the LLM first, and matches are removed from both tables](assets/posts/col-er-2-ladder/ladder.en.svg)](assets/posts/col-er-2-ladder/ladder.en.svg)

- **The first 2 stages are exact**: equal after cleaning, adopted directly, with no AI involved.
- **The next 18 stages are fuzzy**: 6 similarity algorithms, with thresholds going from 0.975 down to 0.8.
- Candidates from a fuzzy stage are **always verified by the LLM** before adoption.
- A confirmed match is removed from both tables at once. The next stage compares only what is left.
- At the end of each stage the remaining indices are written to a file, so an interrupted run resumes from that stage.

The reasoning: once the certain ones are matched off, the looser thresholds later face fewer candidates, and the chance of a wrong match falls with them. How many each stage hit and how many it asked the AI about are both recorded.

The thresholds include numbers that look very precise, such as 0.9613 and 0.9038. They were set by running threshold experiments per algorithm and seeing at which threshold wrong matches started to appear (the deck calls it "the threshold where mistakes begin"): Jaro-Winkler at the two points 0.9613 and 0.95, letter-level LCS at 0.9375 and 0.9038, word-level LCS, Jaccard and Levenshtein all at 0.8; vector similarity was tried separately with a small sentence-embedding model and never entered the ladder. They are empirical values tuned on school-name data. **There is no labelled set, and so no precision or recall to report.** That is exactly why a fuzzy stage always goes through verification and never adopts directly.

Seven things happen inside one stage, in a fixed order:

[![Seven things inside one stage: score, keep the best per row, check the cache, ask the AI, consensus, remove from both sides, write the resume point](assets/posts/col-er-2-ladder/ink-stage-inner-loop.en.svg)](assets/posts/col-er-2-ladder/ink-stage-inner-loop.en.svg)

Score the remaining A × B; keep what passes the threshold, with only the best score per A row; check the verdict cache; ask the AI about unanswered pairs, 20 per batch; consensus; remove matches from A and B at once; finally write the remaining indices and the stage number into a `_payload.json`. That file serves two purposes: an interrupted run resumes from this stage, and it is the record of "how many matched, how many asked" per stage. The cost sits in the first few stages: each is O(|A|·|B|), but |A| and |B| shrink monotonically.

### The verification layer: treat the LLM as an expensive, unreliable external dependency

An LLM is costly, it fails, its reply format drifts, and a single model can be confidently wrong. So a reply cannot be taken as the answer. I wrapped it in a layer; the layer above knows only "questions in, labels out".

[![The verification layer: check the cache first, send unanswered pairs to two models in batches of 20, accept only when they agree, and store all three kinds of answer](assets/posts/col-er-2-ladder/verdict.en.svg)](assets/posts/col-er-2-ladder/verdict.en.svg)

- **Ask in batches**: 20 pairs per batch, asking "are these two the same institution", with only three answers: yes, no, uncertain.
- **Parse strictly**: if the number of answers or the format is off, the whole batch is retried.
- **Two-model consensus**: an answer is accepted only when two models agree; disagreement is recorded as uncertain.
- **A three-state cache**: a verdict is stored under "the two names, sorted", so asking (A, B) and asking (B, A) is one entry, reusable across years and ranking lists. **Negative answers are stored too**, because negatives are the bulk.
- The call runs in a subprocess and keys are stored encrypted; if the LLM side dies, the main program is not dragged down.

**Cost.** The deck of 9 December 2025 records one round: 19,118 calls, about NT$95 for the two models together (Gemini about US$2.60, about NT$84: 250 thousand input tokens and about 6.44 million output tokens; ChatGPT about NT$11. The two deck pages differ in the decimals, so the figures are rounded here). The same round's result: the AI found 231 matched pairs, of which human review found 4 wrong and sent 24 back for a human verdict. That is the deck's own statement, not something I re-ran.

[![The Gemini cost of that round: 250 thousand input and about 6.44 million output tokens, about US$2.60](assets/posts/col-er-2-ladder/deck-gemini-cost.webp)](assets/posts/col-er-2-ladder/deck-gemini-cost.webp)

What the three cache tables hold now (counted by reading the files):

| Verdict | Entries |
|:--|--:|
| The same institution | 443 |
| Not the same | 9,599 |
| Uncertain (the two models disagreed, or one did not answer) | 116 |
| Total | 10,158 |

The two models gave the same verdict in 98.9% of cases (10,042 entries).

One definition has to be kept apart here: 19,118 is the number of calls in **one round** in December 2025, while 10,158 is the **cumulative** number of verdicts in the cache when the files were read in October 2026; one call asks 20 pairs, the same pair may be asked once per model, and incomplete answers are retried, so neither number can be derived from the other. Which of the two should stand as "how many times this tool asked an AI" is something I have not settled.

**What happens when the two models conflict.** The deck has a real example (rewritten here): for the same pair of names, one model said no because of a leading "The", the other said yes despite a trailing country suffix. The December deck planned to treat the answer as a function f(θ, x, r, t, context) (model parameters, input, random seed, temperature, context) and ask again with the randomness pinned down. What the code finally does is far less elaborate: accept only on agreement, majority as an option, otherwise record uncertain and hand it to a person. Plan and implementation differ because the "control the randomness" road first had to prove reproducibility, and that experiment later answered no (below).

### An LLM verdict is not the end

Consensus only blocks one model's random errors; it cannot block two models erring in the same direction. So there is one more gate after verification: the result is reconciled against **last year's manual answers** and sorted into five classes in an Excel handover file: correct, in doubt, lost and back-filled, new, possibly a new institution. An answer that differs from last year's is marked "in doubt" and goes to a person.

This tool has no interactive review interface. Human confirmation relies on that five-class Excel file.

## Consequences

Gains:

- AI cost concentrates on the fuzzy zone; what has been answered is not asked again, so a re-run costs almost nothing more.
- Changing the model does not affect the matching flow.
- Every step leaves a record: which stage matched, what the LLM answered, whether it changed from last year.

Costs:

- Consensus multiplies cost by the number of models. Since 2026-10-13 the default is a single model and consensus is a switch that can be turned on; the verdicts in the cache today were all produced in the two-model period.
- The whole design depends on the one-to-one premise.

## What broke

**1. The scores were not kept.** The score of a fuzzy candidate was recorded as a fixed 1.0. The filter "keep only the top-scoring candidate within a stage" therefore did nothing: every hit went to the AI, and within one stage a school name could match several. This was caught in the full inventory I led in October 2026. Fixing it would change historical results, so the desktop version is frozen as a reference and real scores are recorded in the later web-platform version instead.

**2. The rule-tree engine silently compared less.** The same inventory caught a defect in the multi-process engine I wrote myself: the batch is reset on every new row of reference data, and is sent only when full or at the very last item overall. For data smaller than one batch, only the final round is sent. The measurement recorded in the inventory document: 24 rows against 4 rows at 5,000 per batch should compare 96 pairs and actually compared 24. I confirmed the defect's logic by reading the code; the measured numbers are quoted from the inventory document.

It went unnoticed for over a year for three reasons stacked together: the pair-by-pair mode in the graphical interface is unaffected; when the data is larger than the batch size only the tail goes missing, which does not stand out; and the regression test compared old and new output of the same engine, which both lost the same pairs. The consequence is missed matches, not wrong ones; how many were missed historically I have not quantified.

In the desktop version this defect is **still not fixed**. The fix is a few lines, but afterwards every historical output would need re-running and re-confirming, and the desktop version was going to be replaced by the platform version anyway. I chose to freeze the old version as a reference and re-run on the new platform with a rewritten engine. That is a cost judgement. The lesson it left matters more than the fix: **comparing a thing with its own lineage only proves it did not change, not that it is correct.** Acceptance since then is always against an independent baseline, such as last year's manual answers.

**3. The cache never expires.** The key has no version or source field, so after a school is renamed or merged, old verdicts do not lapse. An API failure was also once written as "uncertain" and left in the cache. Neither is handled in the desktop version.

## Two negative results

**Bucketing candidates and asking a bucket at a time saved little.** In January 2026 I tried gathering all candidates for one school name into a bucket and asking about them in one go, to bring the number of calls down. The verdict was "not promising": it saved some questions, but each question got longer, the reply format drifted more often and there were more retries, so the overall saving was small. The real saving came later from the "multiple choice" change, in the postscript.

**AI answers are not reproducible.** In January and February 2026, with the cleaning of 17 schools' authority terms as the task, each of two flagship models of the time was asked three times. Same question, same prompt, different run: the answers changed, and the more complex the question (misspellings, several institutions and a tangled hierarchy at once) the more they changed. That result decided two things: the consensus mechanism stays at "accept only on agreement" and does not try to pin randomness with parameters; and the AI's "uncertain" verdicts were later kept out of the history (third point of the postscript).

## The next version of the same idea: the LLM may only answer multiple choice (department filling, 2026-06)

In June 2026 I built a separate tool that fills in missing author departments, and it asks the verifying question more tightly. The problem: when an author's department field is blank in the paper data, infer the department from the addresses on that author's papers over the years.

- First a five-threshold string comparison narrows more than sixty thousand reference addresses to a few candidates (at most the top 5 per threshold).
- Round one: for each address the LLM picks from the candidate codes, and may answer "none of these" or "uncertain". In its reply **only codes that appear in the candidate set are counted**, so it cannot invent a unit that does not exist.
- Round two: for what round one did not match, it may only pick one from the units this author has matched historically.
- Only a unique answer is filled in automatically. Several candidates, an undecidable department, or no historical data: each of these three is colour-coded and goes to a human reviewer together with the AI's reasons.

This tool, too, had an error that raised no error. One version of the output looked complete and was plainly wrong on inspection. I first marked that version "answers are wrong, for format illustration only", then took an existing query in the old system as the baseline and checked condition by condition, and found that the join of three tables was missing a key: the address sequence number is not unique within one paper, because corresponding addresses are numbered separately. Recomputed later on the latest data, the old join key makes 23.5% of the 12.59 million author-to-address links connect to one extra address (the code comment at the time said "about 22%"); with the key added, only 37 links lose their address. Note that this 23.5% is the share that "linked to one more", not the share of wrong departments: the extra address sometimes has the same content.

## Postscript: after October 2026, the same ladder on the platform

After the desktop version was frozen, the same ladder was rewritten on the web platform and run in October 2026 on that year's real ranking data. Three sets of numbers, all as the deck states them:

[![Full run of one source: pair by pair without filtering 73.6 minutes; last year's answers first 45.5 minutes; batch scoring 11.8 seconds; both 9.4 seconds](assets/posts/col-er-2-ladder/deck-platform-speed.webp)](assets/posts/col-er-2-ladder/deck-platform-speed.webp)

**1. The algorithm.** A full run of one source: pair by pair without filtering, as the desktop version did, 73.6 minutes; filtering by last year's answers only, 45.5 minutes (38% saved); batch scoring instead of pair by pair only, 11.8 seconds; both, 9.4 seconds. The deck's "about 470× faster" is 73.6 minutes divided by 9.4 seconds; another page says "an AI estimated this could be 400-odd times faster", which was an estimate asked of an AI beforehand, not a measurement.

[![Match rates for six sources and the reconciliation with last year: 9,268 the same, 0 different](assets/posts/col-er-2-ladder/deck-platform-lastyear.webp)](assets/posts/col-er-2-ladder/deck-platform-lastyear.webp)

**2. Last year's answers first.** Across six sources, 9,268 entries the same as last year and 0 different; match rates from 76.7% (THE, overall) to 97.8% (ARWU, overall). "0 different" is because last year's answers are adopted directly, so what it proves is "last year's answers were not changed", not "this year's new matches are right".

[![How much to ask the AI: original 7,921 groups / 438 calls; last year's answers first 4,092 / 234; multiple choice 990 questions / 122 calls; actual run 949 / 121](assets/posts/col-er-2-ladder/deck-platform-ai-questions.webp)](assets/posts/col-er-2-ladder/deck-platform-ai-questions.webp)

**3. The AI answers multiple choice, and only about the doubtful.** The original was yes/no per pair, 20 pairs per call: 7,921 groups to ask, at most 438 calls, about 715 thousand characters of prompt. Filtering by last year's answers first: 4,092 groups, 234 calls, 373 thousand characters. Multiple choice (one question per school name, the top 5 candidates, 10 questions per call; now the default): 990 questions, 122 calls, 256 thousand characters. The actual run (single model, web verification on): 949 questions, 121 calls, 236 thousand characters. The deck's own arithmetic: 87% fewer questions, 64% lower cost, 72% fewer calls.

Two more changes followed, both about order and boundaries. From 10 November 2026 the matching order became "history first": human verdicts, then last year's answers, then AI verdicts in the verdict table, and only the rest enters the ladder; a dry run's candidates fell from 1,403 to 1,216 (13% fewer). From 1 December, an AI "uncertain" is neither written into the cross-year verdict table nor read back from it, because an answer that does not reproduce should not become next year's "history".

## Not yet verified

- **There is no accuracy figure.** The ladder's thresholds are empirical; there is no labelled set to check the LLM verdicts against. All I can say is "reconciled against last year's manual answers". The department tool's correctness was likewise never measured on a labelled set.
- A handover briefing records that the later platform version, replaying the desktop version's 2026 matches, agreed on 5,864 of 5,869 pairs, the 5 differences being wrong matches and duplicate rows in the original year. That is the document's own statement; I did not re-run it.
- The tail-batch defect's effect on historical output is not quantified.
- Engineering maturity: no single test entry point and no CI; the tests are scattered scripts. The join-key fix in the department tool has no regression test guarding it either.
- The department tool groups historical addresses by the name string, so different people with the same name are mixed together.

## What a senior engineer would ask

**What if two models are wrong in the same direction?**
Consensus cannot block systematic bias. That is why reconciliation against last year's manual answers follows, with changed answers going to a person. I cannot measure the LLM's error rate, because there is no labelled set.

**Why not use an off-the-shelf record-linkage package?**
The requirement at the time was that business staff could compose conditions themselves and keep the old system's semantics, with results explainable rule by rule. The cost is looking after performance and correctness myself, and the batching did later produce a defect that dropped data.

**Why not fix the desktop version's bug?**
A fix means re-running and re-confirming all historical output, and the tool was about to be replaced. It is frozen as a reference, and the effort goes into the new version plus verification against independent baselines.

**How is the cache key designed? Does it expire?**
The two names, sorted. It does not expire; that is a known limit.

**Does 4.4% mean the LLM is strict?**
No. It only says that among the candidates sent for verification, the share judged the same is low. Whether the verdicts themselves are right is a separate question that I have not measured.

## Next

The ladder solved "one to one, a few thousand rows". The other job of the same month was "hundreds of thousands against tens of thousands, 23.1 billion pairs", with no AI in it, only complexity: that is [the next episode](post:col-er-6-231-billion). And the ladder, the rule tree and the department tool all run on the same body of string-matching and cleaning code underneath; once it was extracted into a versioned library, the most dangerous input turned out not to be names spelled differently but two empty cells, in [the library episode](post:col-er-3-library).
