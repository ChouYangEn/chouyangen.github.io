Two records both have an empty institution-name field. The result of matching them: the same, with a score of 1.0.

Nothing mysterious about the cause. When pandas reads Excel, an empty cell is NaN. The old code blocked only None, so NaN was turned into the string "nan". Two blanks became two identical strings and matched with full marks. The downstream tools each patched around it.

This episode is about extracting the cleaning and matching of institution names from the desktop tool into a standalone library: [MegaStringComparingToolKit](https://github.com/ChouYangEn/MegaStringComparingToolKit). It runs from April to November 2026, with 68 commits and 8 tagged versions. The early period (April to May, 52 commits) I designed and implemented myself, 2 of them with a Copilot co-author; the late period (October to November, 16 commits) all carry an AI co-author trailer, with me leading design and acceptance and AI-assisted implementation.

First, what it is not: **it is not a matching algorithm of my own invention.** Core computations such as edit distance come from rapidfuzz. What I did is the composition, the normalisation, the null policy and the compatibility: making every pipeline judge by the same rules, and locking those rules with tests.

## The problem

The tools in [the ladder episode](post:col-er-2-ladder) run on the same body of matching and cleaning code, and it was hard-wired into the desktop tool. Any other project that wanted it could only copy and paste.

Hard-wiring had a cost with a concrete number. At the inventory of December 2025 the underlying string SDK already had 17 matching strategies, while the desktop tool's dropdown listed only 11: the list in the interface was typed by hand, and every strategy added to the SDK needed someone to remember to update it. Nobody remembered, and the gap stayed.

Extraction brought a second problem. One library was shared by two downstream systems (a desktop analysis tool and a web data platform); to get round the same bug each side patched it separately, and their versions drifted apart too (0.4.6 on one side, 0.4.5 on the other). The result: on the question "do two blanks count as the same", the same data got different answers on the two sides.

## The options compared

**1. Leave it where it is and let each project copy.** Nothing to do. But one bug has to be fixed in several copies, and nobody ever knows whose copy is right.

**2. Extract a library with one function per kind of match.** Direct. But the algorithms keep growing, and each new one means changing the rule tree, the multi-stage matching and the interface above it.

**3. Extract a library where every kind of match has the same shape and is looked up by name.** The layer above knows only "a name and a threshold". The cost is one more level of indirection, and a registry someone has to maintain.

Where to fix bugs also has two options: **let each downstream keep patching for itself**, or **pull the fix back upstream**. The first is faster for each side; only the second gives the two sides a chance to agree again.

## The decision and why

### How it was extracted: one small step at a time

Before extracting, an inventory. On 15 April 2026 the desktop tool was broken into 51 extractable items, ordered by "will anyone else use it" and "what breaks if it moves", and laid out on a Gantt chart across April and May (the event system, type checks, exceptions and message logging first; the comparison tree, the cleaning module, the one-to-one module and the refill engine later).

[![The architecture inventory Gantt chart of 2026-04-15: 51 items across April and May, infrastructure first, the matching engine and refilling later](assets/posts/col-er-3-library/deck-arch-gantt.webp)](assets/posts/col-er-3-library/deck-arch-gantt.webp)

The extraction followed the strangler approach, not a single rewrite. First draw the boundaries: 5 extraction lines, each with its own seam file. Then split the work into about 30 numbered small steps (31 numbered commits from 2026-04-22 to 05-18), each touching one layer and each revertible alone. The project side keeps only a thin seam that absorbs the difference between old and new interfaces, so callers do not change. On upgrade every reference point was verified one by one; the handover document records 57 files and 63 places.

What was not finished is recorded as it is: 3 of the 5 lines are complete, with 4 separate packages extracted in all. The LLM line moved only the calling layer (key management was deliberately left behind, because the two sides' key models are incompatible), and the database line was never started.

Once extracted, on 28 April it got a workbench: 37 cleaning functions and 18 matching strategies; paste a query list on one side and a reference list on the other, pick a strategy, drag a threshold, click once and see the matches, then assemble the matched / only-in-A / only-in-B cases into an output. Its purpose is not production; it lets a person try one strategy on their own data before wiring it into a pipeline.

[![The workbench's header: 37 cleaning functions, 18 matching strategies, four tabs](assets/posts/col-er-3-library/shot-workbench-header.webp)](assets/posts/col-er-3-library/shot-workbench-header.webp)

### The strategy registry: the layer above knows only a name and a threshold

[![Downstream passes only a name and a threshold; the registry finds the strategy, and the null policy runs before scoring](assets/posts/col-er-3-library/layers.en.svg)](assets/posts/col-er-3-library/layers.en.svg)

- Every strategy has the same constructor, and `evaluate` returns the same kind of result: success or not, plus a score.
- A registry maps strategy names to classes, and the layer above fetches by string.
- Three API levels: give two lists, give a single pair of strings, or use the strategy classes directly.
- A table of parameter descriptions, from which the desktop workbench grows its settings form automatically.
- Cleaning functions are looked up by name as well, and can be chained and fed into a matching strategy.

The registry now has 25 keys, and there are 38 cleaning functions (31 without parameters, 7 with). Careful with the number 25: it is the count of registry keys, not "25 algorithms"; it includes 4 logic gates, 1 development key and 1 optional semantic-matching strategy. From 0.4.6 (2026-10-13) to 0.4.10a1 (2026-11-04) the keys went from 18 to 25 without the layer above having to change. That is what this shape buys.

### The null policy: missing data is not evidence

I did not plug the hole strategy by strategy. I defined one policy, and every two-column strategy passes through the same intercepting function before it scores.

First define what null means: None, NaN, NA, NaT; optionally also the empty string and custom tokens. Then three modes:

| Mode | One side is null | Both sides are null |
|:--|:--|:--|
| Never match (default) | No match | No match |
| Match only if both are null (`match_if_both`) | No match | Match |
| Compare as text (`as_text`, the old behaviour) | As before: converted to a string and compared | As before: two "nan" strings are equal |

The default is the most conservative one. The reason is a single sentence: **in entity resolution, missing data cannot be used as evidence.** Two records both having an empty field does not make them the same institution. A situation that really needs "blank equals blank" can turn on the second mode explicitly; the point is that the decision stays visible in the configuration.

This was a change of default behaviour, so three things were done: the "as text" mode was kept, which returns completely to the old behaviour; the documentation and the commit message list one by one which strategies' results change; tests lock the old semantics, for instance "an empty string is still text by default". 19 two-column strategy keys are registered as subject to the null policy; parametrised tests verify all three modes on 14 of the strategy classes one by one.

### Pulling downstream patches back upstream

This process had been rehearsed twice before the library existed, in December 2025, on the underlying string SDK: once for folding accented letters (ü, ñ, ł, é and the like back to their base letters, with one case set for foreign school names and one for general institution names, passing 5/5, 2/2 and 1/1); once for abbreviation exact match (only the shape "full name (ABBR)" counts as equal, never comma or dotted forms, 14/14 passing). Both times: write the failing cases first, then fix, then compare case by case.

[![Two cases sent back by downstreams: accent folding 8/8, abbreviation exact match 14/14](assets/posts/col-er-3-library/ink-unionletter-cases.en.svg)](assets/posts/col-er-3-library/ink-unionletter-cases.en.svg)

The process is fixed:

1. Downstream hands over with a **request ticket**: the problem, the specification, acceptance criteria, and a "do not do" list.
2. New tests are **first confirmed to fail on the old version**, then all pass after the fix, and the numbers go into the commit.
3. After the fix, results are **compared case by case** with the downstream patch's algorithm, to confirm they are the same.
4. Only the patch number is bumped, released as a git tag.

The three bugs fixed through this process are all of the kind that raises no error:

- **The logic gates read a field that does not exist.** Both downstreams got round it with a compatibility patch each. The fix adds 84 tests, all failing before and all passing after. The commit message also records that after the fix, 264 inputs were compared against the downstream patch actually loaded, with identical results; the parity test left in the repository is 4 gates times 15 boolean combinations.
- **A count threshold truncated to 0.** One strategy's threshold is "the number of shared words", and the code said `int(threshold)`. Someone passed 0.75 out of similarity-score habit; it was truncated to 0, "shared words ≥ 0" is always true, and every pair matched. The fix does not guess what the user meant: the constructor rejects non-integers, and the error message explains that this is a count threshold.
- **The rule table was left out of the package.** The built-in name-normalisation rule table was excluded by `.gitignore`; an install file built in a clean environment did not carry it, and the cleaning functions that use it raised nothing and quietly fell back to an empty table.

In three weeks (2026-10-13 to 11-04), 5 tagged versions went out, from 0.4.6 to 0.4.10a1.

### Old behaviour that cannot change: add a superset beside it

Institution names commonly differ in two ways: spacing ("Example Polytech" versus "Example Poly Tech") and reversed word order. The old strategy has a sorting step that in fact never takes effect. But the downstream multi-stage matching depends on its output cell by cell, so changing it would break agreement with historical results. And simply moving the sort earlier is wrong too: names that differ in spacing would hit or miss depending on alphabetical order.

So the old strategy was not touched by a line, and a new strategy was added:

- After normalisation the name is split into words; n words have n−1 gaps.
- Each gap is either kept or removed, enumerating 2^(n−1) combinations; each is sorted and joined into one representative string.
- Two names are the same if their sets of representative strings intersect.
- Beyond 12 gaps (that is, beyond 4,096 combinations) only two representative strings are kept, to avoid a combinatorial explosion.
- Batch matching takes candidates from a reverse index of representative strings, with no pairwise comparison, and gives the same result as pair by pair.

The combination with "every gap removed" equals the old strategy's result. So the new strategy is a superset of the old one: more matches, never fewer. This is verified on 400 name variants generated from a fixed random seed. All 7 acceptance cases in the request ticket were written as tests, one of which deliberately locks a current "does not match".

### Landing on the platform: the same ladder, merged only where both copies are identical

The library is the shared base under the desktop tool and the platform; the ladder itself later landed on the platform too, consolidated into a platform-side library on 27 October 2026. The rule for merging there was stricter than for extracting the library, in two tiers:

- **Tier one (parts)**: progress reporting, filtering and batch scoring were merged only where "the two copies in the two features are identical as abstract syntax trees", compared by syntax tree, not by eye; one differing character and the part stays on its own side.
- **Tier two (the matching loop itself)**: copied verbatim from the school-name feature as the template, with column names turned into parameters. `run_ladder` has four fixed stages: prior answers (`previous=`) → exact match → fuzzy plus AI verification (`verify=`, yes/no or multiple choice as the caller chooses) → unmatched rows handed to people with their reasons.

On 4 November three exact-match stages (strict to loose) were added in front, making 23 stages; the original 20 thresholds are untouched. What guards "behaviour did not change" is not a test framework (there is none there) but parity: the same input, output identical cell by cell before and after the switch, two cases, with the school-name feature taking the new path and behaving identically.

## Consequences

Gains:

- Every pipeline judges by the same rules; fix once, and both downstreams are in a position to delete their own patches.
- "Same behaviour" has parity tests as evidence, not a verbal assurance.
- A new algorithm only needs implementing and registering.

Costs:

- **For compatibility, old behaviour known to be less than ideal was kept**, and is made up for by documentation and the added strategy.
- **It is slow.** The simplest API level is a pure-Python N×M double loop, and each pair also builds a pandas object. It slows down as data grows, and batch acceleration has to be done separately.
- The return value is only success and a score, which is little to debug with.
- The registry, and the list of "which strategies take the null policy", are two lists maintained by hand. A new strategy can be missed in one of them.

## Not yet verified

- **The test counts are the record, not something I just ran.** The README and commit messages record tests growing from 325 at 0.4.6 to 637 at 0.4.10a2; counting test functions gives 327, the rest coming from parametrisation. The tests were not run when this record was compiled. There is also a second figure for 0.4.6 (a comment in the project configuration says 286).
- The latest 0.4.10a2 exists only on a local branch and is not merged back; the remote and the main line stop at 0.4.10a1.
- **Downstream adoption was not re-verified.** All this repository can prove is that commit messages and request tickets mention those two downstreams. Whether they actually deleted their patches, and how much faster anything ran, belongs to other repositories and is not cited here.
- **Chinese institution names are essentially unsupported.** Normalisation keeps only alphanumeric characters, so an all-Chinese string becomes empty; in the new superset strategy two names made entirely of non-alphanumeric characters still match each other. Abbreviation matching is unfinished and not registered.
- There is no performance benchmark at all.
- The optional semantic matching is just a registry key; I do not say it is in production.
- The built-in name-normalisation rule table is the workplace's working asset, and this post does not show its content.

## What a senior engineer would ask

**Why a strategy pattern with a registry rather than a pile of functions?**
Because the algorithms keep growing and the layer above should not change with them. Only with a uniform constructor and return object can the logic gates combine child results, and can the interface generate forms from the parameter descriptions.

**Why is the default "no match when either side is null"?**
Missing data is not evidence. The opposite behaviour can be switched on, but it has to be written in the configuration.

**Having changed a default, how do you confirm existing users are not broken?**
Keep the old mode, list the strategies that change, lock the old semantics with tests; downstream then runs old against new on its own data and confirms the differences appear only on nulls. That last step happens downstream, not in this repository.

**Does 2 to the power n−1 not explode?**
Institution names mostly have only a few words. The limit is 12 gaps; beyond that it falls back to two representative strings (everything joined, and everything kept then sorted), which is still a superset and still ignores word order, but no longer guarantees a match when only some of the spaces differ.

**Are the seams that remain not technical debt?**
They are, which is why each one is on record. The seam for the logic gates works round a bug in the library itself; the right fix is to push the correction back into the library and then delete the seam, and that item is on the closing checklist.

**The late period is all AI-implemented. How do you keep control?**
I own the specification and the rulings: which old behaviour must not move, what a threshold means, how the version number goes up, all written in the request tickets and commit messages. The AI implements and writes tests; every fix has to leave the number failing before, the number passing after, and the parity result. Whether to bump the version and whether to release is my decision.

## Where this series stands

By this episode the parts of the method are all in place: a single decision has to carry its reason ([episode one](post:col-er-1-rules)); volume has to be cut first ([bucketing](post:col-er-4-patent-bucketing), [23.1 billion pairs](post:col-er-6-231-billion)); a whole batch of matches has to be divided into the certain, the to-be-verified and the for-a-person ([the ladder](post:col-er-2-ladder), [author binding](post:col-er-5-na-refilling)); a table's responsibilities have to be split ([why authority control is hard](post:col-er-7-why-authority-is-hard)); a shared library has to make every pipeline give the same answer to the same thing (this one).

What has not changed is the boundary: there is not one accuracy figure in these posts, because I have no labelled set. What I have is reconciliation, parity and records. [The last episode](post:col-er-8-what-i-later-learned) is a postscript: a year on, what each of these methods is called in the textbooks, what I added, and what I left out.
