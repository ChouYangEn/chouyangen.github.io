One institution has many spellings in a bibliographic database: case, abbreviations, word order and the names of affiliated units all differ, and one period holds hundreds of thousands of addresses. Annual reports have to count each paper towards the right institution, so every spelling has to be mapped to a standard code; this is called authority control. It used to be done by people, record by record; this series records how I had programs decide first, hand what they were unsure of to an AI or a person, and prove at each step that nothing had been broken.

The series has eleven posts. The first eight are about method, from these two experiments in April 2025 to a comparison with the textbooks a year later; the last three are a sequel from October to November 2026, when the methods landed on a research data platform. I was a research assistant at National Taiwan University; the tools of 2025 were mostly written by me, much of the later code was implemented with AI coding agents, and architecture, trade-offs and acceptance were mine. The whole series has no labelled set; the evidence it can offer is mainly reconciliation and cell-by-cell comparison of old and new programs, with rough estimates on small samples in only a few places.

This post is the starting point: how the two earliest experiments moved from a model to rules, what I decided, which holes were left, and what was not verified. The two projects ran from April to September and were experiments that preceded the later desktop matching tool (the protagonist of the next few posts); I was the only developer, and some drafts were first written with a chat AI and then rewritten by me. All institution names in the text are made-up examples; the real vocabulary and rules are the workplace's working assets.

## The problem

Two jobs, both originally done by people reading record by record.

The first is the inclusion decision. In external bibliographic databases one institution has many spellings, and some are not in the university's vocabulary; for each one somebody has to decide whether to include it and under which institution. The volume is large and there was no consistent standard.

The second is clustering patent-assignee names. One company's name varies in case, punctuation, word order and company suffix, and comparing pair by pair is N² work; and if A resembles B and B resembles C, the three should end up in one cluster automatically.

Both jobs end with a person reviewing the result. So the machine cannot hand over only a score; the reviewer has to be able to see why.

## What was mine to decide

| Approach | Cost |
|:--|:--|
| Train a classification model (LSTM) | Few samples, unbalanced classes; assigning authority terms to an "institution type" was the wrong problem from the start |
| One similarity measure and one threshold | Names vary a lot in length and one formula is not equally sensitive to long and short names; one score cannot say which part matched |
| A configuration-driven pipeline of several strategies and rules | The rules and thresholds are mine to tune and look after |

I tried the first road first. The authority terms of one institution were the training data, an LSTM assigned each term to an "institution type", and the external spellings were the test set; 1,000, 5,000 and 15,000 epochs at two learning rates all looked the same: training loss converged towards 0, validation loss drifted upwards, and most test outputs landed in "unclassifiable" with confidence between 0.14 and 0.27.

[![Two training curves, 5,000 and 15,000 epochs: training loss near 0, validation loss drifting upwards](assets/posts/col-er-1-rules/deck-lstm-loss.webp)](assets/posts/col-er-1-rules/deck-lstm-loss.webp)

The deck lists eight conclusions, two of which changed the road after them: the question should move from "what type is this string" to "are these two strings the same thing"; and string similarity with readable scores should come first, models later. The commit five days later went another way: rules written in YAML, scored with the longest common subsequence (LCS).

I took the third road. The business side set "a person reviews at the end" and which terms count as forced include or forced exclude; what I set was the shape of the pipeline, the scoring formulas and the thresholds.

## What I did

### One: inclusion decisions, rules first, then similarity, then a person

[![The inclusion pipeline: forced rules decide first, the rest is scored by similarity, only scores above a threshold are included, and everything goes to a human reviewer](assets/posts/col-er-1-rules/pipeline.en.svg)](assets/posts/col-er-1-rules/pipeline.en.svg)

The pipeline runs from a configuration file. Read the two vocabularies and split them three ways: in both, internal only, external only; screen once by paper count; anything hitting a forced-include or forced-exclude term is decided on the spot and labelled with the rule; for the rest, LCS, Jaccard and vector similarity find the best match and a score; only scores above the threshold are included, and the output is a coloured Excel file, the matched span coloured character by character and each record showing the comparison path it took.

The three strategies share one interface, so swapping an algorithm or a threshold is a YAML change; scores run to 1, and the thresholds under version control are 0.75, 0.66 and 0.8. The vector-similarity strategy was switched off at the end of May with no reason recorded, and from then on the pipeline effectively ran LCS and Jaccard only.

Names vary a lot in length, and scoring formulas differ in sensitivity. The deck compared four; they differ only in what the same LCS length L is divided by:

[![Four scoring formulas: L over the longer string, F1, a precision-leaning Fβ, geometric mean, each differently sensitive to names of unequal length](assets/posts/col-er-1-rules/ink-four-scores.en.svg)](assets/posts/col-er-1-rules/ink-four-scores.en.svg)

I plotted score comparisons to choose, and ended with geometric mean as the LCS default and a length-penalised Fβ as the Jaccard default. Each rule also states in which sense two strings count as the same: equality, containment, structural, fuzzy or semantic; structural means LCS respects order and Jaccard ignores it. A person reading a decision sees that first, then the score.

The forced-include and forced-exclude rules came from the previous year's manual decisions; this pipeline let the rules plus similarity run first, and people looked only at what was left. "Human answers flow back into rules and go first next year" is the loop every later program repeated; only the form changed, from YAML to a verdict table (answers already given by a person or an AI, used directly next round).

### Two: clustering, exact matches first, then fuzzy within buckets

[![Two-stage clustering of patent-assignee names: exact after normalisation, then fuzzy matching within first-letter buckets, merged with union-find](assets/posts/col-er-1-rules/clustering.en.svg)](assets/posts/col-er-1-rules/clustering.en.svg)

The first version of the clustering was built in May: 68,829 new names merged into 177,902 existing terms, with my own first-letter bucketing and union-find; its derivation and numbers are in the [next post](post:col-er-4-patent-bucketing). What follows is the version rewritten into the repository in September: the same structure, with fuzzy matching replaced by RapidFuzz.

- Stage one: sort the words, strip non-alphanumeric characters, upper-case; names identical after that are merged directly. "Example Tech Co., Ltd." and "EXAMPLE TECH CO LTD" are the same at this step.
- Stage two: take candidate buckets by the first letter of every word in the string and compare only within the buckets; pairs already in one cluster are skipped; RapidFuzz merges only at 97 points or more, out of 100.
- Transitivity is left to union-find: A merges with B, B with C, and the three are one cluster.
- Finally a chain of handlers cleans up the cluster names, and each stage's result goes to its own sheet.

Because the lookup uses the first letters of all words, reversed word order is still found.

## How far it is verified

These two projects had one kind of verification: a person reviewing the exported Excel. The repository has no evaluation on a labelled set and no timing before and after parallelisation, so I can describe approaches and trade-offs; I cannot say how accurate or how many times faster.

- The thresholds 0.75, 0.66, 0.8 and 97 points are values in the configuration and the code, not derived from labelled data.
- Clustering has three run modes: single thread, multiple threads, multiple processes. Threads were not faster; the commit records one sentence and no timing, and my reading that the GIL was in the way is an inference. The multi-process version passes the threshold as 0.97 to RapidFuzz, which scores 0 to 100, so its results cannot be trusted; the union-find variant with a shared dictionary and locks was never verified for correctness either.
- One research prototype was never wired in: a word-level LCS with an error budget, reporting which rule matched each word. Its 22 self-check cases were not run when this record was compiled; the main pipeline has always used standard word-level LCS.

## Costs and what is not done

- Forced exclusion has a hole: it checks only the best-matching span, so if the highest-scoring target is not an exclusion term the threshold never applies. The right fix is to score against the exclusion terms separately and filter in reverse; it was not finished, and the code comment says so.
- A name whose first letter is misspelled never reaches the right bucket, and this design cannot help it.
- Vector similarity was switched off with no reason recorded.
- Parallelism stopped at the experiment; none of the three run modes has numbers.
- Edit distance did not replace word-level LCS: it gives one total and cannot tell "two words each slightly off" from "one word very far off".

## Next

These two experiments left three ideas I kept using: take the exact matches first and handle the fuzzy ones after; every decision carries a reason; the last gate is a person. The N² of clustering could not be finished on two years of patent data, and the [next post](post:col-er-4-patent-bucketing) shows how first-letter bucketing cuts it down to per-bucket k².
