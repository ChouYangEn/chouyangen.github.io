None of the methods in the previous seven posts came from the literature. From April 2025 to January 2026, what I read while building them was the data itself, the progress decks and my own code; the term entity resolution I learned afterwards. After May 2026 I went through the textbook-level vocabulary once, and found that every move had a name — and that under a few of those names there were things I had not done.

This post is that comparison. The usual way to write it is "it turns out what I did was X" and stop; what I want is three columns: what I called it at the time, what the literature calls it, **what I added and what I left out**. Only textbook-level terms, no citing of papers I have not read; a plus is something I arrived at independently that the literature also has, or does not particularly stress; a minus is something the literature has that I still have not done.

[![Six-row comparison: first-letter bucketing maps to blocking; strict-to-loose with bilateral removal to iterative matching; asking only the fuzzy zone to the sampling intuition of active learning; AI choosing not generating to classification framing; the cross-year verdict table to human-in-the-loop; splitting one table into two to the entity–mention separation; below, what the literature has that I did not do, probabilistic record linkage and cluster consistency](assets/posts/col-er-8-what-i-later-learned/ink-literature-map.en.svg)](assets/posts/col-er-8-what-i-later-learned/ink-literature-map.en.svg)

## First-letter bucketing = blocking

The first-letter bucketing of the [fourth post](post:col-er-4-patent-bucketing) is what the literature calls blocking or indexing: group records by a cheap key first, and do the expensive pairwise comparison only within a group. It is the oldest move in entity resolution; I derived it from "how people look things up in a dictionary", and it is the first chapter of the textbook.

**Added:** one name goes into several buckets (one key per token's first character), and union-find merges the cross-bucket results afterwards. The literature calls this multi-pass blocking, nothing new; but "finish with union-find, and put a cap on cluster size" was something I did to catch reversed word order without letting transitive closure chain the whole table into one cluster, and textbooks usually tell only the first half.

**Left out:** learned blocking keys. The literature has methods that learn from labelled data "which characters of which fields make a key that best separates true pairs from false ones", as well as sorted neighbourhood (sort, then slide a window) and MinHash / LSH (hash similar things together). My key was set by hand, a misspelled first letter is missed forever, and the 10× gap between the theoretical 280× and the measured 28× was never chased.

## Strict to loose, bilateral removal = iterative matching

The 20-stage ladder of the [second post](post:col-er-2-ladder) — match at a high threshold first, remove matches from both sides, lower the threshold — is what the literature calls iterative or cascaded matching: a sequence of matchers from strict to loose, each layer handling only what the previous one left unresolved.

**Added:** bilateral removal. The literature's cascades mostly just "pass down what scored too low"; mine takes a match **out of both A and B at once**, so the search space shrinks monotonically and one-to-one holds automatically, with no conflict resolution afterwards. That came straight from the fifth post's NA refill, "a hit leaves the list", not from the literature. The cost sits in the same place: it depends on the premise that both sides are one-to-one, and when the premise fails (many names for one institution) the whole ladder has to change — which I met only in February 2026 when doing 1-to-N.

**Left out:** globally optimal assignment. One-to-one matching in the literature is bipartite maximum matching (or the weighted assignment problem), which has a global optimum; my ladder is greedy — each stage takes the top score within the current threshold and settles it at once. Greedy is almost optimal in the strict early stages, not necessarily in the loose late ones. At the end of December 2025 I opened a research branch for "disjoint-set + multipartite maximum matching + progressive resolution"; it has an initial commit only, and was never done.

## Asking only the fuzzy zone = the sampling intuition of active learning

In the ladder the AI is asked only about pairs "near the threshold, where the program dares not decide". The core intuition of active learning in the literature is the same: a limited labelling budget should be spent on the samples the model is least sure about, not spread evenly. What I did is half of that intuition.

**Added:** answers are stored including "no", keyed by the sorted name pair, so the same pair is asked once whichever order it comes in, and hits carry across years — what was asked this year is free next year. That takes the cost of a 19,118-call round down to almost nothing on a rerun. When the literature discusses active learning the focus is on "which ones to ask", not much on "how to keep and reuse what was asked"; for me the latter was the main saving.

**Left out:** the other half — taking the answers back to update any model. My thresholds were set by hand; the AI's and people's verdicts go into the verdict table, but the verdict table was never used to re-estimate a threshold or train a classifier. The active-learning loop in the literature is "ask → learn → ask the next most uncertain"; my loop is "ask → store → don't ask next time".

## AI chooses, never generates = classification framing

The postscripts of the [fifth post](post:col-er-5-na-refilling) (2026-05) and the [second](post:col-er-2-ladder) (2026-10) both describe the same thing: the AI does not generate an answer, it picks among candidates the algorithm has filtered, and "none of these" is always an option. The literature's phrasing is to rewrite an open-ended generation problem as a classification problem: the answer space is finite, so the range of errors is bounded, and measurable.

**Added:** "none of these" is always there. It lets the AI honestly answer "none of the candidates is right" instead of forcing a pick; after the platform turned the question into multiple choice, the number of questions fell by 87% and the cost by 64%.

**Left out:** the error rate of the multiple choice was never measured. One of the benefits of rewriting as classification is precisely that accuracy can be computed, and I had no labelled set to compute it on. The May round has a 63% against the student assistants' answers as the baseline; that is a rough estimate assuming the people were always right.

## The cross-year verdict table, people first = human-in-the-loop

People's verdicts → the AI's verdicts → old answers: in November 2026 this order became the first stage of every matching pipeline on the platform; anything a person judged "no" is honoured by every later stage. The literature calls it human-in-the-loop or adjudication: the person is not the final sweeper but the highest-weighted source inside the loop.

**Added:** one work line has one verdict table, shared across features — the school-name, new-institution and WoS-name lines write the same table, marking which model, which question type, which feature and which job judged; an AI's "uncertain" does not enter the history (decided 2026-12-01), so that one model's hesitation is not taken as an answer in the next round.

**Left out:** no labelled set, hence no precision or recall. There is not one P/R figure in these eight posts — not forgotten, but with no gold standard to compute against. Every evaluation in the literature starts from a labelled set; all of mine are reconciliations — against last year's answers, against the original program's output, AST against AST on both sides.

## One table, three jobs = separating entity from mention

The [seventh post](post:col-er-7-why-authority-is-hard) splits the authority table into a name-variant table and a relation table. The literature's counterparts are two concepts: entity and mention must be kept apart — "NATL X UNIV HOSP" is a mention, the hospital it points to is an entity, and relations between entities are another layer; and in a knowledge graph "relations are edges, and edges carry time and reason".

**Added:** the relation table holds facts only, programs read it and never guess, every relation is written as two directed rows, and alliances use a virtual node. These are so that lookups need no detour and "who filled it in, in which year" survives.

**Left out:** the database overhaul for all institutions. The relation table reached five institutions and one read-only platform feature; the hierarchy of over 2,000 institutions was not built.

## The biggest block the literature has and I did not do

**Probabilistic record linkage (Fellegi–Sunter).** For each compared field, estimate two probabilities — that the field agrees given a true match, and that it agrees given a false one — sum the log of their ratio as the score, and derive the threshold from an acceptable error rate. All my scores are empirical: 0.975, 0.95, 0.9, 0.8 are the experimental boundaries where "mistakes begin", not derived from error rates. This is also the root of every "no accuracy figure" above: without a labelled set there are no two probabilities to estimate.

**Cluster consistency.** Union-find's transitive closure binds A-like-B and B-like-C into one cluster even when A and C are nothing alike. The literature has post-hoc corrections (cut weak edges, re-cluster, require pairwise similarity within a cluster above a floor); I only put a cap on cluster size, a crude guard.

**An end-to-end evaluation framework.** The literature uses precision / recall / F1 with two sets of metrics, at the pair level and the cluster level; my acceptance is golden parity — same input, old and new program outputs identical cell for cell. That guarantees "nothing was broken", not "it was done right".

## What this comparison changed

Two things.

First, **knowing the name tells me where to look for the next step.** "Greedy ladder vs global assignment", "hand-set blocking key vs learned key", "store what was asked vs learn from what was asked" — each pair is a definite, literature-backed direction to upgrade in, rather than another guess.

Second, **knowing which things I reached independently that the literature also has, and which I reached that the literature does not particularly discuss.** The former gives me confidence in the method: it did not work by accident. The latter (bilateral removal, "none of these" always present, storing "no" with cross-year hits, one verdict table across features, a relation table of facts only) is the part of this year that is genuinely mine — not new algorithms, but the few engineering decisions that make the division of labour between people and programs clear.

## The series ends here

Eight posts in the order the methods took shape: [rules and scores](post:col-er-1-rules) (2025-04) → [buckets and union-find](post:col-er-4-patent-bucketing) (2025-05) → [candidates, bind, verify](post:col-er-5-na-refilling) (2025-10) → [the ladder and the verdict cache](post:col-er-2-ladder) (2025-11) → [23.1 billion pairs](post:col-er-6-231-billion) (2025-11) → [one table, three jobs](post:col-er-7-why-authority-is-hard) (2026-01) → [extracted into a library](post:col-er-3-library) (2026-04) → this post (2026-05).

The methodology closes here; three sequels from October and November 2026 follow, on what the method looks like once it lives on the platform: [five flows folded into one pipeline](post:col-er-9-aca-core), [feeding the dictionary](post:col-er-10-dictionary-gap), [a shell that stops once](post:col-er-11-one-stop).

What was not finished is in each post's "not yet verified". The biggest item is a labelled set: with one, every minus above could become a plus.
