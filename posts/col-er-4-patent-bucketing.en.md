68,829 patent-assignee names added over two years had to be merged back into 177,902 existing authority terms. Pairwise comparison is 12.2 billion pairs, which one machine cannot finish; deduplicating in Excel gave a unique count that did not agree with the program's.

This post is about how the May 2025 version cut N² down to per-bucket k²: how the bucket key was set, how union-find closed it, and which numbers are arithmetic and which are measured.

Background first. Authority control maps inconsistently spelled institution names onto standard ones, and patent assignees are one of its lines: in patent data one company appears in every variation of case, punctuation, abbreviation and company suffix, plus misspellings, and the names have to be grouped before deciding which are already known and which are genuinely new institutions. The program was a standalone script, never merged into any later repository, and every number here comes from the progress decks of the time. Names are always made-up examples.

## The problem

Volume: 68,829 times 177,902 is about 12.2 billion pairs, and fuzzy matching pair by pair, whatever the algorithm, is not something one thread finishes in days; no precise estimate survives, only the conclusion that it would not finish.

Shape: this is not a one-to-one problem. One new name may resemble several existing terms, and the existing terms already duplicate each other; if A resembles B and B resembles C the three must become one cluster, which is transitivity, and a single threshold cannot produce it.

And one thing no algorithm can cut: under one university there are campuses, legal entities and industry-academia foundations, and the names look like a prefix tree while the relation is a graph. More below.

## What was mine to decide

| Approach | Cost |
|:--|:--|
| Excel deduplication | The unique count disagreed with the program's (181,702 against 181,730) and the cause was never run to ground |
| Compare every pair, then add cores | Parallelism divides by the core count; N² stays N² |
| Train a model first | The LSTM conclusions of the previous post had pushed it down the list: few samples, and the problem had to be set correctly first |
| Blocking plus union-find | The blocking key is mine to design; a misspelled first character is missed |

I took the last: split names roughly into buckets with a cheap key, and compare finely only inside a bucket. I did not know at the time that the literature calls it blocking; that lined up a year later.

Not mine this time: the naming rules turned an existing manual SOP into a specification and were settled with colleagues; "do not force-merge affiliation" was decided after discussion with colleagues; which rows a person looks at in the end is the person's call. Mine were the bucket key, the threshold, closing with union-find, the parallel partition, and the two output columns.

## What I did

### One: naming rules first, then buckets, then union-find

[![First-letter bucketing, in-bucket comparison, union-find merge: cutting N² down to per-bucket k², 280× in theory and 28× measured](assets/posts/col-er-4-patent-bucketing/ink-bucketing-unionfind.en.svg)](assets/posts/col-er-4-patent-bucketing/ink-bucketing-unionfind.en.svg)

The bucket key is computed from the string. If people building new authority terms spell inconsistently, next year's matching is sabotaged by its own inconsistency, so the first step was turning the manual SOP into a specification: title case, institutional abbreviations in full capitals; company words unified, `CO LTD` becoming `INC`; `&` merged with `and`, `Technology` with `Tech`; marker words such as `B.V.` keep their dots; discriminating words such as `GmbH` stay as they are. Preprocessing runs in a fixed order: lowercase, unify company words, bucket, sort lexically, strip non-alphanumerics. Unify company words before bucketing, or `Co., Ltd.` and `Inc` never land in the same bucket.

The key is the first character of each word, over a character set of 47: 26 letters, 10 digits and 11 symbols that occur at the start of names. A name contributes at most its first 4 words plus 2 supplementary ones, so it enters several buckets: `Alpha Technologies, Inc.` goes into the A, T and I buckets. Comparison happens only inside a bucket, and the count drops from C(N, 2) to Σ C(k_b, 2); pairs already in the same cluster are skipped outright.

One name enters several buckets to catch word order: `UNIV BUNIOS AIRES` and `AIRES UNIV BUNIOS` start with different words, yet both appear in the U, B and A buckets. The cost is that the same pair is compared in several buckets, so union-find closes it: every name is a node, a pair above threshold inside a bucket is a union, the root each node finds at the end is its cluster id, and A like B and B like C fall into one cluster on their own.

This version had no cluster-size cap and relied on a strict threshold. With a low threshold, transitive closure chains the whole table into one cluster; that guard was added only in the November rewrite.

### Two: parallelism, the deck's 280× and 28×

Buckets have no dependency between them, so they can go to different threads and cores. The deck's theoretical figure was 280×, listing as factors 47 bucket keys, 4+2 words per name, 4 threads and 10 cores. The parallel half is 4 times 10, or 40×; the remaining 7× was credited to bucketing; the deck left no derivation, and I cannot reconstruct it now. What bucketing saves actually depends on the distribution of bucket sizes, not the number of buckets, so 280× can only stand as a rough figure of the time.

[![The matching program's window at the time: 132,556 rows to match against 177,904 authority terms, first-layer threshold 0.9, progress bar running](assets/posts/col-er-4-patent-bucketing/shot-progress-window.webp)](assets/posts/col-er-4-patent-bucketing/shot-progress-window.webp)

The deck records 28× as measured, without saying which version was the baseline or how many rows were timed. What is certain is that two years of patent data finished within a day. My explanation of the gap at the time was that bucket sizes were wildly uneven, the A, U and I buckets far larger, so once handed to cores the big buckets kept everyone waiting; and the cross-bucket merge step was serial. I never chased the missing 10×; more work was queued behind it.

### Three: do not force-merge affiliation, output two columns

A colleague brought a set of examples: one university with four spellings, "university", "university plus campus", "campus plus foundation", "university plus foundation". After clustering, should they count as one.

[![Four spellings of one school: split by string they form a prefix tree, in reality a graph, with the same foundation reachable by three paths](assets/posts/col-er-4-patent-bucketing/ink-affiliation-graph.en.svg)](assets/posts/col-er-4-patent-bucketing/ink-affiliation-graph.en.svg)

Split by string prefix it is a tree: the university at the root, the campus a child, the foundation below that. In reality the same foundation is reachable by three paths, and whether it belongs under the campus or is a legal entity at university level is not something a string can answer. After discussion it was settled: do not force-merge; clustering keeps the preliminary result, and hierarchy is handled when it is truly needed, by people. Eight months later that decision became the subject of [the post on one table doing three jobs](post:col-er-7-why-authority-is-hard).

The output has two cluster-id columns. D1 is the minimal clustering "the program will vouch for", merging only names identical after normalisation or at full similarity; D2 is a suggested clustering for people, D1's clusters merged further. For `APLE`, `APLES`, `APPLE`, `APPLES`, D1 gives two clusters and D2 suggests one. People edit D2; D1 stays as it is. These two columns are the ancestor of the "matched / suggested / unmatched" three buckets in every later matching tool.

## How far it is verified

There was one kind of verification: people reading D2 and the rows marked for them. The numbers come from the deck of the week the rules were settled:

| What was counted | Figure |
|:--|--:|
| 68,829 new names → matched to existing / to be added | 26,164 / 41,922 |
| Multi-match buckets → after cleaning → need people | 60,237 → 12,862 → 9,460 |
| Of the 9,460: full similarity / unique match / multi-match | 6,789 / 992 / 1,679 |
| Hand corrections at the end | 87 rows |

Three definitions need stating. In the second row the deck counts the first two figures in buckets and the last, 9,460, in rows, so they cannot be subtracted; what is certain is that 9,460 rows ended up with people and 87 were changed. The first run's "no match 41,923" and the settled "to be added 41,922" differ by one row because they are two runs. The total of authority terms fell from 181,730 to 141,269 within two weeks because the second cleaning applied company-word unification and `&`/`and` merging more thoroughly; no data was lost.

Not verified:

- No accuracy figure. Of the 9,460 rows for people, 87 were changed in the end, but nobody sampled D1, the rows "the program vouches for", for errors.
- Hash collisions were only estimated in a table; the conclusion that they are negligible at this scale is an estimate, not a measurement.
- How uneven the buckets were and how much time the large ones took was not measured; "core partitioning hit problems" describes a symptom.

## Costs and what is not done

- A name whose first character is misspelled never reaches the right bucket, and is missed for good.
- Comparing the same pair in several buckets is deliberate waste; pruning eats most of it, and what remained I did not measure.
- With ten times the data, the first move would be to split the large buckets one level further.
- The program was never merged into any repository. The union-find inside the desktop tool was written separately in November, with a cluster-size cap and three phases of coarse, fine and singleton re-assignment, and deleted again in December; the code details in this post rest entirely on the decks.
- Affiliation was not cut: it needs facts, not similarity.
- Learned or probabilistic blocking keys, MinHash and the like, I still have not done.

## Next

Bucketing solved volume; what it never touched was identity: whether two names look alike is one question, whether the same person or unit stands behind them is another. The [next post](post:col-er-5-na-refilling) is about authors in the paper data whose department is blank, and how they are recognised from years of records.
