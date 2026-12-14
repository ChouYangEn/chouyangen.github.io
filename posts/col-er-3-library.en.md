Both records had an empty institution-name field, and the comparison said: identical, score 1.0. The cause is that pandas reads an empty Excel cell as NaN, the old program guarded only against None, NaN was converted to the string "nan", and two blanks became two identical strings. Each downstream tool patched around it on its own.

This post is about pulling the cleaning and matching of institution names out of the desktop tool into a standalone library, [MegaStringComparingToolKit](https://github.com/ChouYangEn/MegaStringComparingToolKit): how it was extracted, which policies were set, what was verified and what was not.

Background first. The batch of string-matching and cleaning code under the desktop tool is used by the ladder and the rule tree alike, but it was hard-wired into the tool, and another project could only copy and paste it. The extraction ran from April to November 2026; the date at the head of this post is when it began, and the text follows it through to November; in all 68 commits and 8 tagged versions: the first 52 commits are my own design and implementation, the last 16 all carry an AI co-author, with me leading design and acceptance. It is no matching algorithm of my own invention; core computations such as edit distance use rapidfuzz. What I did was composition, normalisation, null policy and compatibility, so that every pipeline uses the same judgement.

## The problem

The cost of hard-wiring has a number. At inventory time the underlying string SDK already had 17 matching strategies, and the desktop tool's dropdown listed 11: the list in the interface was typed by hand, and every strategy added to the SDK needed someone to remember to update it. Nobody remembered, and the gap stayed.

A second problem appeared after extraction. The same library was shared by the desktop tool and the web platform, the two sides each patched around the same bug, and the versions diverged, 0.4.6 on one side and 0.4.5 on the other. On "do two blanks count as equal", the same data got different answers on the two sides.

## What was mine to decide

| Approach | Cost |
|:--|:--|
| Leave it in place, each project copies | One bug has to be fixed in several copies, and nobody knows which copy is right |
| Extract a library, one function per kind of comparison | Algorithms keep growing; each new one changes the rule tree, the multi-stage matcher and the interface above it |
| Extract a library, every comparison the same shape, looked up by name | One more level of indirection; someone has to maintain the registry |

Where to fix bugs also had two options: let downstream keep patching, or pull the fixes back upstream. I chose the third row plus pulling fixes upstream.

Not mine: which old behaviours must not change is a constraint from the downstream multi-stage matcher, which depends on its output cell by cell; the core algorithms belong to rapidfuzz and the underlying string SDK; the acceptance cases in the request tickets were written downstream. Mine were the order of extraction, the shape of the registry, the null policy and its default, and how versions are bumped and released.

## What I did

### One: extract one small step at a time

Inventory before extraction: I broke the desktop tool into 51 extractable items, ranked them by "will others use it" and "will it break when pulled", and scheduled them over April and May. Event system, type checks, exceptions and logging came first; the comparison tree, the cleaning module, the one-to-one module and the refill engine came later.

[![Architecture inventory Gantt chart: 51 items scheduled over April and May, infrastructure extracted first, the comparison engine and refill later](assets/posts/col-er-3-library/deck-arch-gantt.webp)](assets/posts/col-er-3-library/deck-arch-gantt.webp)

The extraction followed the strangler approach rather than a rewrite. First draw the boundaries: 5 extraction lines, each with its own seam file. Then split into about 30 numbered small steps, each touching one layer and each independently revertable; on the project side only a thin seam absorbs the difference between old and new interfaces, and callers do not change. On each version bump every reference point is checked one by one; the handover document records 57 files and 63 sites.

3 of the 5 lines are complete, yielding 4 standalone packages. The LLM line moved only the call layer; key management was deliberately left because the two sides' key models are incompatible; the database line was not started.

After extraction it got a workbench: 37 cleaning functions and 18 matching strategies, paste a query list on one side and a reference list on the other, pick a strategy, drag the threshold and see the matches. It is not for production; it is for trying one strategy alone before wiring it into a pipeline.

[![The workbench header: 37 cleaning functions, 18 matching strategies, four tabs](assets/posts/col-er-3-library/shot-workbench-header.webp)](assets/posts/col-er-3-library/shot-workbench-header.webp)

### Two: the strategy registry and the null policy

[![Downstream passes only a name and a threshold; the registry looks up the strategy, and the null policy runs before scoring](assets/posts/col-er-3-library/layers.en.svg)](assets/posts/col-er-3-library/layers.en.svg)

Every strategy has the same constructor, and `evaluate` returns the same kind of result: success or not, plus a score. A registry maps strategy names to classes and upper layers refer to them by string; three API layers, two lists, one pair of strings, or the strategy class directly; a parameter-description table from which the workbench generates its settings form automatically; cleaning functions are looked up the same way and can be chained and plugged into a matching strategy.

The registry now has 25 keys, including 4 logic gates, 1 for development and 1 optional semantic matcher, and 38 cleaning functions. From 0.4.6 to 0.4.10a1 the key count went from 18 to 25 without the upper layers changing.

The null policy is not patched strategy by strategy; every two-column strategy passes through the same interceptor before scoring. First define null: None, NaN, NA, NaT, with empty strings and custom markers addable. Three modes:

| Mode | One side null | Both sides null |
|:--|:--|:--|
| Never match (default) | No match | No match |
| Match only when both are null | No match | Match |
| Compare as text (old behaviour) | Converted to string and compared | Two "nan" are equal |

The default is the most conservative: missing data cannot serve as evidence, and two records with the field empty does not mean they are the same institution. This changes default behaviour, so three things were done: "compare as text" is kept so the old behaviour is fully recoverable; the docs and commits list which strategies' results change; tests lock the old semantics, for example an empty string is still text under the default.

### Three: pull downstream patches back upstream

The procedure is fixed in four steps: downstream hands over a request ticket, problem, specification and acceptance criteria, plus a list of things not to do; new tests are first confirmed to fail on the old version and pass after the fix, with the numbers recorded in the commit; after the fix the result is compared group by group against the downstream patch's algorithm; only the patch version is bumped, released as a git tag. The procedure had been rehearsed twice on the underlying string SDK before the library existed, diacritic folding and abbreviation exact-match, each time writing failing cases first, fixing, then comparing group by group.

[![Two cases sent back by downstream: diacritic folding 8 of 8, abbreviation exact-match 14 of 14](assets/posts/col-er-3-library/ink-unionletter-cases.en.svg)](assets/posts/col-er-3-library/ink-unionletter-cases.en.svg)

The three bugs fixed this way were all the kind that do not raise:

- A logic gate read a field that did not exist, and two downstream projects each worked around it with a compatibility patch.
- A count threshold truncated to 0. One strategy's threshold is "number of shared words", the code said `int(threshold)`, someone passed 0.75 out of similarity habit, it truncated to 0, "shared words ≥ 0" was always true, and every pair matched. The fix rejects non-integers at construction, with an error message saying this is a count threshold.
- The rule table was left out of the package. The built-in name-normalisation rule table was excluded by `.gitignore`, a clean-environment build had no copy of it, and the cleaning functions involved did not raise; they quietly fell back to an empty table.

5 tagged versions in three weeks.

One old behaviour could not be changed. Institution names often differ in spacing and word order; the old strategy had a sorting step that in fact never took effect, but the downstream multi-stage matcher depends on its output cell by cell. So the old strategy stays untouched and a superset strategy was added: tokenise after normalisation, n words have n−1 gaps, each gap kept or removed, enumerate the 2^(n−1) combinations, sort each and join into one representative string; two names count as the same when their representative strings intersect; past 12 gaps only two representatives are kept.

The combination with every gap removed equals the old strategy's result, so the new one only adds and never loses. Batch matching takes candidates from a reverse index of representative strings instead of comparing every pair, with the same result as pairwise.

## How far it is verified

- Test counts are records, not something I just ran. README and commits record tests growing from 325 at 0.4.6 to 637 at 0.4.10a2, with 327 test functions and the rest from parameterisation; I did not execute them while compiling this. Another record gives 0.4.6's count as 286, and I have not re-run them to check.
- Null policy: 19 two-column strategy keys are registered for it, and parameterised tests check all three modes on 14 of those classes.
- Logic-gate fix: 84 new tests, all failing before and all passing after; the commit records 264 input results identical to the downstream patch loaded for real, and the comparison test left in the repo is 4 gates × 15 boolean combinations.
- Superset strategy: 400 name variants from a fixed random seed verify "only adds, never loses"; all 7 acceptance cases from the ticket are tests, one of them deliberately locking a current "does not match".
- The ladder itself later landed on the platform too, gathered into a platform-side library. The rule for admission was stricter than for the library extraction: a part is admitted only when the two copies in two features have identical syntax trees; the matching loop was moved verbatim with the school-name feature as the master and column names turned into parameters. What guards "behaviour unchanged" is parity, identical output cell for cell on the same input before and after the switch, two cases.

Not verified:

- Whether downstream really deleted its patches and how much faster it runs belongs to other repos and is not cited here.
- No performance benchmark of any kind.
- The latest 0.4.10a2 exists only on a local branch and is not merged into main.
- Chinese institution names are largely unsupported: normalisation keeps only alphanumerics, so an all-Chinese string becomes empty; in the superset strategy two all-non-alphanumeric names still match each other. Abbreviation matching is unfinished and unregistered.
- The optional semantic matcher is only a registry key; I do not claim it is live.

## Costs and what is not done

- For compatibility, old behaviours known to be poor are kept, remedied by documentation and added strategies.
- Slow: the simplest API layer is a pure-Python N×M double loop, and every pair builds a pandas object.
- The return value is only success and a score; little debugging information.
- The registry and the list of strategies subject to the null policy are two hand-maintained lists; a new strategy can be registered in one and missed in the other.
- Seams are technical debt, each one on record; the logic-gate seam works around the library's own bug, and the right fix is to push it back into the library and delete the seam.
- The later phase was AI implementation with me on specification and rulings: which old behaviours must not change, the semantics of thresholds, how versions are bumped, written in tickets and commits; every fix has to record failures before, passes after, and the comparison result.
- The built-in normalisation rule table is the unit's working asset and its content is not in this post.

## Next

By this post the methodological parts are all in place, and the boundary has not moved: I have no labelled set, and apart from one rough estimate on 73 rows in the candidate, bind, verify post, no accuracy has been computed against reference answers; what I have is reconciliation, comparison and records. The [next post](post:col-er-8-what-i-later-learned) closes the method part, looking back a year later at what each of these practices is called in the textbooks, what I did beyond them, and what I left out; the three after it show the methods landing on the platform.
