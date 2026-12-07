After 10,158 LLM verdicts had accumulated, I went back and counted: only 443 said "the same institution". 4.4%.

In other words, among the candidates that string similarity found "very alike" and sent for verification, about 95 pairs in every 100 were judged not to be the same institution. What fuzzy matching gives is a suggestion, not an answer.

This episode is about the core of the institution-name matching tool: a 20-stage one-to-one elimination ladder, and a verification layer that wraps the LLM. It is the next step after the experiments in [the previous episode](post:col-er-1-rules), and runs from June 2025 to October 2026.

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

### The ladder: 20 stages, strict to loose

[![The 20-stage ladder: the first 2 stages adopt exact matches directly, the 18 fuzzy stages send candidates through the LLM first, and matches are removed from both tables](assets/posts/col-er-2-ladder/ladder.en.svg)](assets/posts/col-er-2-ladder/ladder.en.svg)

- **The first 2 stages are exact**: equal after cleaning, adopted directly, with no AI involved.
- **The next 18 stages are fuzzy**: 6 similarity algorithms, with thresholds going from 0.975 down to 0.8.
- Candidates from a fuzzy stage are **always verified by the LLM** before adoption.
- A confirmed match is removed from both tables at once. The next stage compares only what is left.
- At the end of each stage the remaining indices are written to a file, so an interrupted run resumes from that stage.

The reasoning: once the certain ones are matched off, the looser thresholds later face fewer candidates, and the chance of a wrong match falls with them. How many each stage hit and how many it asked the AI about are both recorded.

The thresholds include numbers that look very precise, such as 0.9613 and 0.9038. They were set by running threshold experiments per algorithm and seeing at which threshold wrong matches started to appear; they are empirical values tuned on school-name data. **There is no labelled set, and so no precision or recall to report.** That is exactly why a fuzzy stage always goes through verification and never adopts directly.

### The verification layer: treat the LLM as an expensive, unreliable external dependency

An LLM is costly, it fails, its reply format drifts, and a single model can be confidently wrong. So a reply cannot be taken as the answer. I wrapped it in a layer; the layer above knows only "questions in, labels out".

[![The verification layer: check the cache first, send unanswered pairs to two models in batches of 20, accept only when they agree, and store all three kinds of answer](assets/posts/col-er-2-ladder/verdict.en.svg)](assets/posts/col-er-2-ladder/verdict.en.svg)

- **Ask in batches**: 20 pairs per batch, asking "are these two the same institution", with only three answers: yes, no, uncertain.
- **Parse strictly**: if the number of answers or the format is off, the whole batch is retried.
- **Two-model consensus**: an answer is accepted only when two models agree; disagreement is recorded as uncertain.
- **A three-state cache**: a verdict is stored under "the two names, sorted", so asking (A, B) and asking (B, A) is one entry, reusable across years and ranking lists. **Negative answers are stored too**, because negatives are the bulk.
- The call runs in a subprocess and keys are stored encrypted; if the LLM side dies, the main program is not dragged down.

What the three cache tables hold now (counted by reading the files):

| Verdict | Entries |
|:--|--:|
| The same institution | 443 |
| Not the same | 9,599 |
| Uncertain (the two models disagreed, or one did not answer) | 116 |
| Total | 10,158 |

The two models gave the same verdict in 98.9% of cases (10,042 entries).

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

## The next version of the same idea: the LLM may only answer multiple choice

In June 2026 I built a separate tool that fills in missing author departments, and it asks the verifying question more tightly. The problem: when an author's department field is blank in the paper data, infer the department from the addresses on that author's papers over the years.

- First a five-threshold string comparison narrows more than sixty thousand reference addresses to a few candidates (at most the top 5 per threshold).
- Round one: for each address the LLM picks from the candidate codes, and may answer "none of these" or "uncertain". In its reply **only codes that appear in the candidate set are counted**, so it cannot invent a unit that does not exist.
- Round two: for what round one did not match, it may only pick one from the units this author has matched historically.
- Only a unique answer is filled in automatically. Several candidates, an undecidable department, or no historical data: each of these three is colour-coded and goes to a human reviewer together with the AI's reasons.

This tool, too, had an error that raised no error. One version of the output looked complete and was plainly wrong on inspection. I first marked that version "answers are wrong, for format illustration only", then took an existing query in the old system as the baseline and checked condition by condition, and found that the join of three tables was missing a key: the address sequence number is not unique within one paper, because corresponding addresses are numbered separately. Recomputed later on the latest data, the old join key makes 23.5% of the 12.59 million author-to-address links connect to one extra address (the code comment at the time said "about 22%"); with the key added, only 37 links lose their address. Note that this 23.5% is the share that "linked to one more", not the share of wrong departments: the extra address sometimes has the same content.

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

The ladder, the rule tree and the department tool all run on the same body of string-matching and cleaning code underneath. It was originally hard-wired into the desktop tool, and other projects could only copy it. Once it was extracted into a versioned library, the most dangerous input turned out not to be names spelled differently, but two empty cells. That is [the next episode](post:col-er-3-library).
