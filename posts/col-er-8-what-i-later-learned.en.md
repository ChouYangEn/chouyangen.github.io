For none of the methods in the previous seven posts did I check the literature first; while doing the work I read the data itself, the progress decks and my own code; the term "entity resolution" I learned afterwards. After May 2026 I went through the textbook-level vocabulary once: every move has a name, and under a few names are things I did not do.

This post is that mapping: what I called it at the time, what the literature calls it, what I did beyond it, what I did not do.

Background first. This series is about mapping hundreds of thousands of inconsistently spelled institution names onto standard ones, done in a desktop tool in 2025 and moved to a research data platform in 2026. This post has no new code and no new numbers; it answers two questions: whether my methods hold up, and where to look next.

## The problem

Six things came out of the year: first-character bucketing, a strict-to-loose ladder, AI verification only in the grey zone, the AI choosing rather than generating, a verdict table across years, one table split into two. They grew out of the data and the business need, and I did not know what each was called in the literature, so I also did not know which were standard practice, which were my additions, and which the literature had long had and I had missed.

[![Six-row mapping: first-character bucketing to blocking; strict-to-loose with two-sided removal to iterative matching; asking only in the grey zone to the sampling intuition of active learning; the AI choosing rather than generating to classification; the verdict table across years to human in the loop; one table split into two to the separation of entities and mentions; underneath, what the literature has and I did not do, probabilistic record linkage and cluster consistency](assets/posts/col-er-8-what-i-later-learned/ink-literature-map.en.svg)](assets/posts/col-er-8-what-i-later-learned/ink-literature-map.en.svg)

## What was mine to decide

The rules of the mapping are mine: textbook-level terms only, no citing papers I have not read; a plus is something I arrived at independently that the literature also has or does not stress; a minus is something the literature has that I still have not done. One plus and one minus per row.

Outside my scope: the methods themselves were built for business needs at the time, not to match the literature. So this mapping does not revise any judgement in the previous seven posts; it only gives them names.

## What matched up

### One: cutting volume and pairing, blocking and iterative matching

The first-character bucketing of [the bucketing and union-find post](post:col-er-4-patent-bucketing) is what the literature calls blocking or indexing: group records by a cheap key first, and do the expensive pairwise comparison only within a group. I got there from "how people look things up in a dictionary", and it is the same as chapter one of the textbook.

Plus: a name goes into several buckets and union-find merges the cross-bucket results; textbooks usually cover only the first half. A cluster-size cap existed only in the November rewrite and was later removed. Minus: learned blocking keys, and sorted neighbourhood, MinHash and the like; my key was set by hand, and a typo in the first character is missed forever.

The 20 stages of the [ladder post](post:col-er-2-ladder) are what the literature calls iterative or cascaded matching: a sequence of matchers from strict to loose, each layer handling only what the previous one did not resolve.

Plus: two-sided removal, a match is taken out of both A and B at once, the search space shrinks monotonically and one-to-one holds automatically with no conflict resolution afterwards; this came from the NA refill's "remove from the list on a hit". Minus: globally optimal assignment. In the literature one-to-one matching is maximum bipartite matching with a global optimum; my ladder is greedy, each stage takes the top score within the current threshold and fixes it at once, which is not always optimal in the looser stages later.

### Two: asking the AI, the active-learning sampling intuition, classification, human in the loop

In the ladder the AI is asked only about pairs whose score sits near the threshold, where the program dares not decide. The core intuition of active learning in the literature is the same: the labelling budget is limited, spend it on the most uncertain samples.

Plus: answers are stored including "no", keyed by the sorted name pair, each pair asked once and hit across years, so the cost of one round's 19,118 calls falls to almost nothing on a re-run; the literature focuses on which to ask and says little about how to store and reuse what was asked. Minus: the other half, feeding answers back to update the model. My thresholds are hand-set, and the verdict table was never used to re-estimate thresholds or train a classifier; the literature's loop is ask, learn, ask the next most uncertain; mine is ask, store, do not ask next time.

The year-later estimate in [the candidate, bind, verify post](post:col-er-5-na-refilling) and the platform version in [the ladder post](post:col-er-2-ladder) describe the same thing: the AI does not generate answers, it only chooses among the candidates the algorithm has filtered, and "none of these" is always an option. The literature's framing is rewriting open-ended generation as a classification problem: the answer space is finite, so the range of error is bounded.

Plus: "none of these" is always there, so the AI can answer that no candidate is right; after the platform switched to multiple choice the number of questions fell 87% and the cost 64%. Minus: the error rate of the multiple choice was never measured, and one benefit of classification is precisely that accuracy can be computed, which I cannot do without a labelled set.

The order human verdicts, AI verdicts, old answers later became the first stage of every matching pipeline on the platform, and a human "no" is obeyed by all later stages. The literature calls it human-in-the-loop or adjudication: the human is the highest-weighted source in the loop.

Plus: one work line has one verdict table, shared across features, recording which model, which question type and which feature produced each verdict; AI "uncertain" verdicts do not enter the history. Minus: no labelled set, so no precision and recall.

### Three: the data model, separating entities from mentions

[The one-table-three-jobs post](post:col-er-7-why-authority-is-hard) split the authority table into a name-variant table and a relation table. Two concepts in the literature correspond: entities and mentions must be kept apart, "NATL X UNIV HOSP" is a mention, the hospital it points to is an entity, and relations between entities are another layer; and in a knowledge graph relations are edges, and edges carry time and reason.

Plus: the relation table holds facts only, the program reads and never guesses, each relation is two rows in both directions, alliances are virtual nodes. Minus: the institution-wide database restructuring; the relation table reached five institutions and one read-only feature.

## How far it is verified

The largest thing the literature has and I did not do is verification itself.

Probabilistic record linkage, Fellegi–Sunter: for each compared field estimate two probabilities, that it agrees for a true match and that it also agrees for a false one, sum the ratios into a score, and derive the threshold from an acceptable error rate. All my scores are empirical; 0.975, 0.95, 0.9 and 0.8 are the experimental edges where mistakes began. Without a labelled set there are no two probabilities to estimate.

Cluster consistency: the transitive closure of union-find binds A like B, B like C into one group even when A and C are nothing alike. The literature has post-hoc corrections, cutting weak edges, re-clustering, requiring pairwise similarity within a group above a floor; I only had a cluster-size cap, in the November version.

An end-to-end evaluation framework: the literature uses precision, recall and F1, at pair level and at cluster level; my acceptance is parity, identical output cell for cell from old and new programs on the same input. That guarantees nothing was broken, not that it was right. In the eight method posts, apart from one rough estimate on 73 rows in the candidate, bind, verify post, assuming the student assistants were always right, no accuracy has been computed against a gold standard; almost every evaluation I have is a reconciliation, against last year's answers, against the original program's output, syntax trees compared token by token.

## What changed, what was not done

- Knowing the names, I know where to look for the next step: greedy ladder versus global assignment, hand-set blocking key versus learned key, ask-and-store versus ask-and-learn, each a documented upgrade path.
- I can tell apart what I reached independently and the literature also has from what the literature does not stress. The latter are two-sided removal, "none of these" always present, storing answers including "no" for cross-year hits, a verdict table shared across features, a relation table of facts only; they are no new algorithms, they are engineering decisions that make the division of labour between people and programs clear.
- A 1-to-N problem breaks the premise of two-sided removal and the whole ladder has to change; a research branch for "union-find plus multipartite maximum matching" has only been initialised.
- The largest thing not done is a labelled set. With it, every minus above could become a plus.

## Next

The eight posts, in the order the method took shape: [rules and scores](post:col-er-1-rules) → [bucketing and union-find](post:col-er-4-patent-bucketing) → [candidate, bind, verify](post:col-er-5-na-refilling) → [the ladder and the verdict cache](post:col-er-2-ladder) → [23.1 billion pairs](post:col-er-6-231-billion) → [one table, three jobs](post:col-er-7-why-authority-is-hard) → [extracted into a library](post:col-er-3-library) → this one. The methodology closes here; three sequels from October and November 2026 follow, on what this method looks like once it landed on the platform: [five flows gathered into one pipeline](post:col-er-9-aca-core), [feeding the dictionary](post:col-er-10-dictionary-gap), [the shell that stops once per stage](post:col-er-11-one-stop).
