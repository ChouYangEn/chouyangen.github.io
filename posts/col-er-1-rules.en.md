On 16 April 2025 I stopped an LSTM classification experiment. What remains of it is 8 model files and a few training-curve plots.

The commit five days later (21 April) goes in another direction: rules written in YAML, scored with the longest common subsequence (LCS).

This is the first episode of the series. It covers the two earliest experimental projects on institution-name matching, from April to September 2025, when I was a research assistant at National Taiwan University. The question sounds small: **are these two institution names the same?** The episodes that follow are what grew out of that question over a year and a half: [first-letter bucketing with union-find](post:col-er-4-patent-bucketing), [a one-to-one ladder with LLM verification](post:col-er-2-ladder), [the shared library extracted from it](post:col-er-3-library), through to [a look back at the literature a year later](post:col-er-8-what-i-later-learned).

(All institution names in the text are examples I made up, such as "Example Univ. Dept. of X". The real institution lists and normalisation rules are the workplace's working assets and are not shown here. I was the only developer of these two projects, and the commits carry no AI co-author trailer; but notes in the repository say some drafts were first written with a chat AI and then rewritten by me, so I do not claim everything was hand-written.)

## The problem

Two jobs, both originally done by people reading record by record.

**The first: should an external spelling enter the vocabulary?** In external bibliographic databases one institution has many spellings, and some are not in the university's authority-control vocabulary. For each institution someone has to decide whether a spelling should be included. The volume is large and there was no consistent standard.

**The second: clustering patent-assignee names.** One company's name varies in case, punctuation, word order and company suffix. Comparing pair by pair is an N² amount of work; and if A resembles B and B resembles C, the three should end up in one cluster automatically.

What the two have in common: a person reviews the result at the end. So the machine cannot give only an answer; the reviewer has to be able to see why.

## The options compared

**Train a classification model (LSTM).** I tried, and stopped on 16 April. The repository itself records no reason, but the progress deck of 8 April keeps the record and conclusions of one re-run, so this can be told properly.

The set-up: take the authority terms of one institution at National Taiwan University as training data, have an LSTM assign each term to an "institution type" label (university, hospital, research centre…), then test on the external database's spellings of the same institution. It ran for 1,000, 5,000 and 15,000 epochs, at learning rates 0.001 and 0.001/2. Training loss converged towards 0 while validation loss drifted upwards with occasional spikes, the textbook picture of overfitting; most test outputs landed in "unclassifiable" with confidence between 0.14 and 0.27.

[![Two training curves, 5,000 and 15,000 epochs: training loss near 0, validation loss drifting upwards](assets/posts/col-er-1-rules/deck-lstm-loss.webp)](assets/posts/col-er-1-rules/deck-lstm-loss.webp)

The deck lists eight conclusions, which I restate faithfully:

1. Assigning "authority term" to "institution type" was the wrong problem from the start: the need was to assign to "a specific institution", not to a type.
2. Too few samples, and unbalanced classes; the model could not learn anything that generalises.
3. The architecture "string → label" does not suit a bare LSTM and needs changing.
4. Word embeddings are needed; character sequences alone are not enough.
5. The loss should move to one friendlier to imbalance (focal loss); unverified.
6. Accuracy has to be read through precision, recall, AUC and Top-K, not one number; unverified.
7. Multi-label grouping is possible but performed poorly.
8. The data needs cleaning and there needs to be more of it, or none of the above matters.

Two of the eight changed the road after them. Point 1 turned the problem from "classification" into "matching": the question is no longer "what type is this string" but "are this string and that string the same thing". Points 4 and 6 sent me to string similarity and explainable scores first, models later. Having drawn the conclusions, I did not put more into this line. Not because it failed, but because once the problem was set correctly it was no longer the first thing to do.

**One similarity measure and one threshold.** The simplest. The trouble is that institution names vary a lot in length, and the same formula is not equally sensitive to long and short names; and a single score cannot explain "which part matched".

**A configuration-driven pipeline of several strategies and rules.** Every record is labelled with the rule it went through and the text that matched; changing an algorithm or a threshold means changing the configuration only. The cost is that the rules and thresholds are mine to tune and to look after.

## The decision and why

After the LSTM I took the third. The reasons I can give are about what this road provided, not about what was wrong with the other.

### Inclusion decisions: rules first, then similarity, then a person

[![The inclusion pipeline: forced rules decide first, the rest is scored by similarity, only scores above a threshold are included, and everything goes to a human reviewer](assets/posts/col-er-1-rules/pipeline.en.svg)](assets/posts/col-er-1-rules/pipeline.en.svg)

The pipeline runs from a configuration file:

1. Read the two vocabularies and split them three ways: in both, internal only, external only.
2. Screen once by paper count.
3. Anything hitting a "forced include" or "forced exclude" term is decided on the spot and labelled with the rule.
4. For the rest, three strategies find the best match and a score: LCS, Jaccard (token-set similarity) and vector similarity.
5. Decide by threshold and export a coloured Excel file: the matched span is coloured character by character, and each record shows the comparison path it took.

The three strategies share one abstract interface, so swapping an algorithm or a threshold is a YAML change. In one configuration under version control, the thresholds for the three strategies are 0.75, 0.66 and 0.8. The vector-similarity strategy was switched off from 27 May 2025; the record holds the date and no reason, and from then on the pipeline effectively ran LCS and Jaccard only.

**Scoring formulas.** There are 11 (5 for LCS, 6 for Jaccard): divide by the longer string, F1, a precision-leaning Fβ, geometric mean, position penalty and so on. The reason for so many is the problem above: names vary a lot in length and the formulas differ in sensitivity. The deck of 15 April covered four of them; they differ only in what the same LCS length L is divided by:

[![Four scoring formulas: L over the longer string, F1, a precision-leaning Fβ, geometric mean, each differently sensitive to names of unequal length](assets/posts/col-er-1-rules/ink-four-scores.en.svg)](assets/posts/col-er-1-rules/ink-four-scores.en.svg)

I plotted score comparisons to choose, and ended with geometric mean as the LCS default and a length-penalised Fβ as the Jaccard default.

**Five matching modes.** This is a different thing from the scoring formulas: it is a taxonomy of "in which senses two strings may count as the same": strict exact (equality), broad exact (containment), structural (LCS respects order, Jaccard ignores it; the term was the deck's own coinage), fuzzy (Levenshtein, Jaro-Winkler) and semantic (vectors). Each rule in the rule table states which mode it uses, so a person reading a decision first sees "in which sense did it match" and only then the score. My judgement after the fact is that this five-cell table is the skeleton of the 25-key strategy registry in the [shared library](post:col-er-3-library); that is an inference, not what I thought at the time.

**Where the rule table came from.** In the first year there was no rule table, so the program could not possibly be automatic from day one. The plan was: in year one people decide everything and the decisions are written into the rule table (forced include, forced exclude, synonym groups such as `(WOMENS/WOMEN/WOMANS)`, and three kinds of special case: abbreviations, the same string in different groups, moved positions); from year two the rule table plus similarity runs first and people look only at what is left. "Human answers flow back into rules and go first next year" is the loop every later program repeated; only the form changed, from YAML to a verdict table.

### Clustering: exact first, then fuzzy within buckets

The timing needs stating first. Patent-assignee clustering had a first version in May 2025: two years of new names, 68,829 of them, to be merged into 177,902 existing terms, with no RapidFuzz; it used my own first-letter bucketing with union-find and my own thread and core partitioning, and its derivation and numbers are in [episode four](post:col-er-4-patent-bucketing). What follows describes the later version rewritten into the repository (around September 2025): the same structure, with fuzzy matching replaced by RapidFuzz.

[![Two-stage clustering of patent-assignee names: exact after normalisation, then fuzzy matching within first-letter buckets, merged with union-find](assets/posts/col-er-1-rules/clustering.en.svg)](assets/posts/col-er-1-rules/clustering.en.svg)

- **Stage one**: sort the words, strip non-alphanumeric characters, upper-case. Names identical after that are merged directly. "Example Tech Co., Ltd." and "EXAMPLE TECH CO LTD" are the same at this step.
- **Stage two**: take candidate buckets by the first letter of every word in the string (blocking), and compare only within the buckets. Pairs already in one cluster are skipped. The rest use RapidFuzz similarity and merge only at 97 points or more (out of 100).
- **Transitivity** is left to union-find: A merges with B, B with C, and the three are one cluster.
- Finally a chain of handlers cleans up the cluster names (whitespace, abbreviations, case, company suffixes, camel case), and each stage's result goes to its own sheet.

Bucketing shrinks the comparison from the whole table to "candidates that share a first letter"; and because the lookup uses the first letters of all words, reversed word order is still found.

## Consequences

Gains:

- Every decision carries a rule label and a coloured matched span. The reviewer sees a reason instead of having to trust a score.
- Changing behaviour means changing configuration, not code.

Costs, and what broke:

- **Forced exclusion has a known hole.** The exclusion rule checks only the best-matching span or word; if the highest-scoring target happens not to be an exclusion term, the exclusion threshold never applies. The right approach is to score against the exclusion terms separately and filter in reverse. That was not finished at the time, and the code comment says so itself.
- **Bucketing misses things.** A name whose first letter is itself misspelled never reaches the right bucket. Punctuation, case and word order are already handled in stage one; a wrong first letter is beyond this design.
- **Parallelism stopped at the experiment.** Clustering has three run modes: single thread, multiple threads, multiple processes. Threads were not faster: the commit records only "using threads rather than multiprocess is problematic", with no timing; my reading is that the GIL was in the way, and that is an inference. Moving to processes hit closures that cannot be pickled, so it became class-level static functions with `functools.partial`.
- **The multi-process version's results cannot be trusted.** It passes the fuzzy threshold as 0.97 while RapidFuzz scores from 0 to 100 (the single-thread and multi-thread versions use 97). The union-find variant with a shared dictionary and one lock per string was never verified for correctness either.

## Not yet verified

- **No accuracy and no performance numbers.** The repository has no evaluation on a labelled set and no timing before and after parallelisation. I can describe approaches and trade-offs; I cannot say "accuracy of so much" or "so many times faster".
- The thresholds (0.75, 0.66, 0.8, and 97 points) are the values in the configuration and the code, not optima derived from labelled data.
- One research prototype was never wired in: a word-level LCS with an error budget. Standard word-level LCS needs words to be identical, so one misspelled letter loses the whole word. The prototype adds a dimension to the dynamic programme recording "how much fuzzy-match budget has been used"; whether a word counts as a fuzzy match is set by limits on extra letters, missing letters, displacement and transposition, and it reports which rule matched each word. It stopped as a research script: the script holds 22 self-check cases, but they were not run when this record was compiled, and I do not know how many pass. The main pipeline has always used standard word-level LCS.

## What a senior engineer would ask

**Why not just use edit distance?**
Edit distance gives one total and cannot tell "two words each slightly off" from "one word very far off". The research prototype wanted separate limits: how many words may be fuzzy, and by how many letters each may differ. The cost is that each cell of the dynamic programme turns from one value into a dictionary keyed by budget, and every word comparison runs a letter-level LCS again. Institution names usually have only a few words, which I judged acceptable then; run time on large data was not measured.

**Can bucketing miss pairs that should merge?**
Yes, as written above: those with a misspelled first letter.

**Why were threads not faster?**
Matching is pure CPU work, and my judgement is the GIL. But there is no timing on record, so this is an inference, not a measurement.

**Why was the LSTM stopped?**
The repository does not say; the deck does. Of the eight conclusions above, point 1 (the problem was set wrong) is enough: once "assign to a type" became "are these two strings the same", the first thing to do became string similarity, and models moved down the list. Having drawn the conclusions I did not invest further: not a failure, an ordering.

## Next

These two experiments left three ideas that I kept using: take the exact matches first and handle the fuzzy ones after; every decision carries a reason; the last gate is a person. They also left two problems. One is volume: the N² of clustering could not be finished on two years of patent data, and [episode four](post:col-er-4-patent-bucketing) shows how first-letter bucketing cuts it down to per-bucket k², and where the gap between 280× in theory and 28× measured came from. The other is the kind of problem: neither inclusion nor clustering is one where "each name may match only one"; what came next was exactly that kind, with one new actor, an LLM, in [the ladder episode](post:col-er-2-ladder).
