At the end of April 2025 a new job landed on the desk: 68,829 patent-assignee names added over two years had to be merged back into 177,902 existing authority terms. In patent data one company appears in every variation of case, punctuation, abbreviation and company suffix, plus misspellings. They had to be grouped, and then sorted into "already known" and "genuinely new institution".

The usual approaches are two: drop everything into Excel and deduplicate, or write a loop that compares every pair. The first I measured to be wrong; the second is N² work that a single machine cannot finish. I took a third road: fix naming rules first, then put names into buckets by the first character of each word, compare pairwise only inside a bucket, merge across buckets with union-find, and output two columns at the end: what the program will vouch for, and a suggestion for people.

This episode is the derivation of that May 2025 version. It was a standalone script and was never merged into any later repository; every number here comes from the progress decks of the time. The "N² of clustering could not be finished" at the end of [the previous episode](post:col-er-1-rules) is this.

(Names are always made-up examples. The real assignee list and the naming rule table are the workplace's working assets and are not shown.)

## The problem

**Volume.** 68,829 times 177,902 is roughly 12.2 billion pairs. Fuzzy-matching pair by pair, whatever the algorithm, is not something one thread finishes in days. No precise estimate survives from the time, only the conclusion: it would not finish.

**Shape.** This is not a one-to-one problem. One new name may resemble several existing terms; the existing terms already duplicate each other (a hand-built table, accumulated year by year). If A resembles B and B resembles C, the three must become one cluster automatically. That is transitivity, and a single threshold cannot produce it.

**And one thing no algorithm can cut.** Under one university there are campuses, legal entities and industry-academia foundations; the names look like a prefix tree, but the relation is a graph. More on that below.

## The options compared

**Excel deduplication.** Fastest to start. But in the round of 6 May I measured that Excel's unique count did not agree with the program's (181,702 against 181,730; after a second cleaning, 143,646 against 141,269). I never ran the difference to ground (case, full-width characters or trailing spaces being judged differently are the likely causes), but the conclusion was clear enough: **do not count uniques in Excel.** It stayed in force from then on.

**Compare every pair, then add cores.** Parallelism divides by the number of cores; N² stays N². And duplicates among the existing terms also need handling, so the real pair count is more than N×M.

**Train a model first.** The LSTM conclusions of the previous episode had already pushed this down the list: few samples, unbalanced classes, and the problem had to be set correctly first.

**Blocking plus union-find.** Compare only what might be the same, and leave transitivity to a data structure. The costs: the blocking key is mine to design, and a misspelled first character is missed. I chose this. I did not know at the time that the literature calls it blocking; that only lined up [a year later](post:col-er-8-what-i-later-learned).

## The decision and why

### Naming rules first, matching second

The bucket key is computed from the string. If people building new authority terms spell inconsistently (all caps this year, title case next; `CO LTD` here, `INC` there), next year's matching is sabotaged by its own inconsistency. So the first step was not code; it was turning the manual SOP into a specification, settled on 6 May:

- Title case by default; institutional abbreviations in full capitals (`BK Technologies, INC.`).
- Company words unified: `CO LTD` ⇒ `INC`; forms with and without `INC` merged into the form with it; the Japanese "kabushiki kaisha" treated as a company word.
- `&` merged with `and`; `Technology` merged with `Tech`.
- Marker words such as `B.V.` and `S.A.S.` keep their dots and are not split.
- Discriminating words keep their form (`GmbH` and the like, which tell countries apart, stay as they are).
- Foreign words with two spellings keep a rule segment, for example `Supercomputaci[ó-o]n`, so later variants are easier to trace.

Preprocessing runs in a fixed order: lowercase → unify company words → bucket → sort lexically → strip non-alphanumerics. The order matters: unify company words before bucketing, or `Co., Ltd.` and `Inc` never land in the same bucket.

### First-letter buckets: one name goes into several

[![First-letter bucketing, in-bucket comparison, union-find merge: cutting N² down to per-bucket k², 280× in theory and 28× measured](assets/posts/col-er-4-patent-bucketing/ink-bucketing-unionfind.en.svg)](assets/posts/col-er-4-patent-bucketing/ink-bucketing-unionfind.en.svg)

The key is "the first character of each word". The character set has K = 47 members: 26 letters, 10 digits and 11 symbols that occur at the start of names. A name contributes at most its first 4 words plus 2 supplementary ones (α = 4+2), so one name enters several buckets: `Alpha Technologies, Inc.` goes into the A, T and I buckets.

Comparison happens only inside a bucket. The count drops from C(N, 2) to Σ C(k_b, 2), where k_b is the bucket's size. The toy example on the deck went from 20 comparisons to 5. Pairs already in the same cluster are skipped outright; that is the pruning inside N².

Why does a name enter several buckets? Because word order moves: `UNIV BUNIOS AIRES` and `AIRES UNIV BUNIOS` start with different words, yet both appear in the U, B and A buckets. Bucketing by the first word alone misses that; bucketing by every word catches it, at the cost of the same pair being compared in several buckets. Hence the next step.

Bucket keys live in a Python dictionary. I also drew up a table estimating hash collisions, to judge whether key collisions could affect correctness; the conclusion was negligible at this scale, but that is an estimate, not a measurement.

### Union-find: merge across buckets, transitivity for free

A pair judged "alike" in the A bucket and again in the T bucket has to become one result; A like B and B like C has to become one cluster. That is exactly what a disjoint set (union-find) does: every name is a node, a pair above threshold inside a bucket is a union, and the root each node finds at the end is its cluster id. With path compression each operation is close to constant time.

There is a trap I did not step on in May and only guarded against in the November rewrite: with a low threshold, transitive closure chains the whole table into one cluster (A like B, B like C, C like D… every step above threshold, the two ends nothing alike). The November version checks cluster size at union time and refuses above a cap. The May version had no such guard and relied on a strict threshold.

### Parallelism: 280× in theory, 28× measured

Buckets are a natural unit of partition: there is no dependency between buckets, so they can go to different threads and cores. The arithmetic was K = 47 bucket keys, α = 4+2, THREAD = 4, CORE = 10, for a theoretical 280×.

The measurement was 28×. My own note on the deck reads "core partitioning in the current implementation hit quite a few problems": bucket sizes were wildly uneven (the A, U and I buckets are far larger), so once handed to cores the big buckets kept everyone waiting, and the cross-bucket merge step was serial. I never chased the missing 10×, because 28× already finished two years of patent data within a day, and more work was queued behind it. That was a trade-off, not a solution.

[![The matching program's window at the time: 132,556 rows to match against 177,904 authority terms, first-layer threshold 0.9, progress bar running](assets/posts/col-er-4-patent-bucketing/shot-progress-window.webp)](assets/posts/col-er-4-patent-bucketing/shot-progress-window.webp)

### Affiliation: do not force-merge

A colleague brought a set of examples: one university with four spellings, "university", "university + campus", "campus + industry-academia foundation", "university + industry-academia foundation". After clustering, should they count as one?

[![Four spellings of one school: split by string they form a prefix tree, in reality a graph, with the same foundation reachable by three paths](assets/posts/col-er-4-patent-bucketing/ink-affiliation-graph.en.svg)](assets/posts/col-er-4-patent-bucketing/ink-affiliation-graph.en.svg)

Split by string prefix, it is a tree: the university at the root, the campus a child, the foundation below that. In reality the same foundation is reachable by three paths, and whether it belongs under the campus or is a legal entity at university level is not something a string can answer. I tried a pointer-style cut (a node with no children is a leaf, walk up for the parent); it can be drawn, but every university follows a different rule, so any cut needs human checking.

After discussion with colleagues on 20 May it was settled: **do not force-merge affiliation.** Clustering keeps the preliminary raw result; when hierarchy is truly needed it is handled then, and necessarily by people. Eight months later that decision became the subject of another episode, [why authority control is hard](post:col-er-7-why-authority-is-hard): because one table was managing names, levels and relations at once.

### Two output columns: D1 the program vouches for, D2 for people

The final output is not one "cluster id" column but two. D1 is the minimal clustering: it merges only names identical after normalisation or at full similarity, which the program will vouch for. D2 is a suggestion: D1's clusters merged further, for people to look at. For `APLE`, `APLES`, `APPLE`, `APPLES`, D1 gives two clusters and D2 suggests one. People edit D2; D1 stays as it is.

This two-column split is the ancestor of the "matched / suggested / unmatched" three buckets in every later matching tool.

## Consequences

All numbers come from the progress decks; dates are deck dates:

| Date | What was counted | Figure |
|:--|:--|--:|
| 04-29, first run | included directly / no match (new institution) / doubtful, for people | 12,648 / 41,923 / 9,459 |
| 05-06, settled | 68,829 new names → matched to existing / to be added | 26,164 / 41,922 |
| 05-06, settled | authority terms genuinely added after cleaning | 39,454 |
| 05-06, settled | assignee names in total, 177,902 → | 246,731 |
| 05-06, settled | authority terms in total, 140,981 → | 181,467 (+40,512) |
| 05-06, settled | multi-match buckets 60,237 → after cleaning → need people | 12,862 → 9,460 |
| 05-06, settled | of the 9,460: full similarity, no review / unique match / multi-match | 6,789 / 992 / 1,679 |
| 05-06, settled | hand corrections at the end | 87 rows |
| 05-20, re-clean v2 | names deduplicated 246,731 → 246,709; terms counted by program | −22; 141,269 |

Two definitions need stating. First, the "no match 41,923" of 04-29 and the "to be added 41,922" of 05-06 differ by one row because they are two runs, not one data set. Second, the drop in authority terms from 181,730 to 141,269 between 05-13 and 05-20 is because the second cleaning applied company-word unification and `&`/`and` merging more thoroughly, not because data was lost.

Gains: two years of patent data finished within a day; what needed human eyes shrank from sixty-odd thousand buckets to 9,460 rows, of which 6,789 were at full similarity and only needed a glance; the output carried D1 and D2, so people edit the suggestion and not the guarantee.

Costs:

- A name whose first character is misspelled never reaches the right bucket, and is missed for good.
- 280× was only arithmetic. The measurement was 28×, and the gap was never chased.
- The program was a standalone script and **was never merged into any repository**. The union-find inside the desktop tool was written separately on 28 November 2025, same structure and different details (a cluster-size cap, three phases of coarse, fine and singleton re-assignment), and that file was deleted again on 16 December. So the code details in this episode rest entirely on the decks, with no commit to check against.

## Not yet verified

- **No accuracy figure.** Of the 9,460 rows for people, 87 were changed in the end; but nobody sampled D1, the rows "the program vouches for", for errors.
- Hash collisions were only estimated in a table.
- How uneven the buckets were and how much time the large ones took was not measured; "core partitioning hit problems" describes a symptom, not a profile.
- Why Excel's deduplication disagreed was never run to ground.

## What a senior engineer would ask

**Why not sorted neighbourhood or MinHash?**
I had not read the literature; first-letter bucketing came from the intuition of how a person flips through a dictionary. Compared a year later, it is the plainest form of blocking; learned or probabilistic blocking keys such as MinHash I still have not done.

**Isn't comparing the same pair in several buckets a waste?**
It is, and deliberately so: to catch reversed word order. Pruning (skip pairs already in one cluster) eats most of it; what remained I did not measure.

**Why two output columns rather than one cluster id?**
Because people edit it. With one column, once someone edits you can no longer tell the program's guarantees from its suggestions; with two, people touch only D2, and D1 can always be checked against.

**Why not push 28× towards 280×?**
Because finishing in a day was enough and more work was queued. That is an engineering trade-off; with ten times the data, the first move would be to split the large buckets one level further.

**Can affiliation really not be cut algorithmically?**
Not at the string level. It needs facts (which legal entity belongs under which campus), not similarity. That is [episode seven](post:col-er-7-why-authority-is-hard).

## Next

Bucketing solved "volume"; what it never touched was "identity": whether two names look alike is one question, whether the same person or unit stands behind them is another. The next problem was exactly the latter: rows in the paper data where the author is known only to school level and the department is blank, to be recovered from years of records. That is [the next episode](post:col-er-5-na-refilling).
