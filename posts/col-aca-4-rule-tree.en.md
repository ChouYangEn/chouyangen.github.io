In plain words a matching rule reads like this: "the institution name in the table to be matched, against the standard name in the authority table, has a letter-LCS similarity of at least 0.97, and the two countries are the same; or, the constraint this standard term carries says it holds."

The user must be able to assemble that rule level by level on screen, save it, load it back next time, run it over hundreds of thousands of pairs, and see for every node why it came out true or false.

The idea itself is simple: arithmetic uses brackets and operators to combine numbers, and I use a tree to combine the real-world mix of "several conditions × several columns × several matching methods" into one rule.

This is the hardest part of ACA and the place where I used the most patterns: Composite plus Strategy plus injected Contexts, with an Adapter on top that wraps a second tree.

This post is about how I built it, how it runs, the round of performance work I did in August 2025, and, looking back, where it loses on efficiency.

Background first. ACA is the Tkinter desktop tool I wrote in the lab in 2025 to map inconsistently written institution names onto standard names (authority control).

Every standard term in the authority table carries a set of constraints ("the name must contain this word and must not contain that one"), stored in the existing in-house system as a string whose format was not mine.

The rule tree, the executor and the engine are my code; the two base classes `Node` and `Strategy` were extracted in 2026 into the public package [isd_str_sdk](https://github.com/ChouYangEn/MegaStringComparingToolKit), and a copy of the whole tree sits in that repository's `legacy/`, the only publicly readable version.

## The problem

Three requirements: a rule's AND/OR nests to any depth; rules must save to file, load back, and run headless; after every pair is evaluated, why each node came out true or false must be visible. The data is N rows of the table to be matched against M rows of the authority table, all pairs, N×M, hundreds of thousands of them.

The first version I wrote, on 5 August, was a binary tree: one class per level, four levels, each node with only `left` and `right`; at the top of the file I wrote: "too many things I don't know or am unsure of; build a simple structure first." Its problems showed up quickly: an AND of three conditions needs an extra level, and every new kind of rule needs a new class.

Two days later I rewrote it from scratch, and at the top of `core.py` I named the three patterns I would use this time: Strategy to encapsulate the computation, Composite to let nodes combine freely, Dependency Injection to pass a Context into a Strategy.

## What was mine to decide

| Option | Cost |
|:--|:--|
| One recursive function: `all`/`any` over a list, a strategy-table lookup for a dict | Twenty lines. Lacks three things that were all requirements then: nodes that keep results (for visualisation), a one-to-one mapping between screen components and nodes (for the rule editor), and a place to hang the constraint tree |
| Compile to vector operations: each leaf rule computes an N×M score matrix at once, logic gates become matrix `&` and `\|` | Far faster. I did not think of it at the time, and was convinced that "strings cannot be vectorised"; the constraint-tree leaf would also need separate handling |
| Composite plus Strategy plus injected Context | Every node is an object that can be drawn, inspected and hung onto; the cost is walking an object tree once per pair |

I took the third. Of the three requirements, "see why each node is true" weighed most: it was a hard requirement from my supervisor, and it forced nodes to hold state; looking back, most of the efficiency problems below come from there.

My compromise was two modes: day to day I run a headless mode that draws nothing and performs better; when I need to debug, I switch on the visual mode and follow the nodes one by one.

Not mine: the constraint string format and the token lists in the database belong to the existing in-house system; "every node's result must be visible" was my supervisor's requirement; the logic-gate strategy in package version 0.4.6 read a field that did not exist and 0.4.7 fixed it, with ACA overriding it in between, which is evolution on the package side.

## What I did

### One: the JSON is the rule's model

[![UML class diagram of EntireCompareTree: the abstract Node aggregates zero or more child Nodes, holds one Strategy and a mutable result, and declares run_strategy, node_type and display_value; CompositeNode, LeafNode and a constraint-tree leaf node inherit it; the generic Strategy has evaluate returning StrategyResult and run returning bool, AndStrategy and OrStrategy take a ChildrenValueComparisonContext, string strategies such as LetterLCS take a TwoSeriesComparisonContext, the constraint-tree walking strategy takes a constraint-tree Context; all three Contexts implement IComparisonContext; TreeExecutor builds Contexts from a pair of rows, walks post-order with two stacks and injects by node_type; build_tree creates nodes from STRATEGY_TABLE; ComparisonEngine composes one TreeExecutor and runs N×M on a ProcessPoolExecutor in batches of 5000.](assets/columns/aca/rule-tree-classes.svg)](assets/columns/aca/rule-tree-classes.svg)

The JSON always has an outer `"Rules"` whose value is a list: item 0 is the logical operator, the rest are sub-rules; a sub-rule is a dict that may contain another list; a leaf rule is a dict with `algo` and `standard`.

The on-screen rule editor (852 lines) uses four nestable components for those four levels. Upwards, each component's `get_config_data()` collects its children and assembles the whole JSON; downwards, `_parse_config()` rebuilds the components from the JSON by the same rules.

The usual way gives the screen its own model and serialises on save; I made the JSON itself the model, with the screen as one view of it, so "save, reload, run headless" do not need three formats.

`build_tree()` turns the JSON into a tree: a list becomes a `CompositeNode` whose strategy is `STRATEGY_TABLE[operator]()`; a dict with `algo` becomes a `LeafNode` whose strategy is `STRATEGY_TABLE[algo](**params)`; a dict marked as a constraint tree becomes the constraint-tree leaf.

Parameters are flattened downwards with `{**parent_params, **config_rule}`, so a leaf sees the column names written at a higher level. The three node kinds differ only in the `node_type` string and the Context they accept:

| Node | Context it takes | What the strategy does |
|:--|:--|:--|
| `CompositeNode` | the children's already-computed results | AND / OR / NotAND / NotOR |
| `LeafNode` | one pair of rows `(row1, row2)` | take two columns, compute similarity, compare with `standard` |
| constraint-tree leaf | the source string and the constraint tree's root | hand the string to the other tree |

### Two: the executor walks the tree from outside the nodes

[![A real rule tree with its post-order execution: on the left the JSON config, Rules starting with OR, the first sub-group an AND holding the leaf rules "institution name against authority name LetterLCS at least 0.97" and "country against country EXACT", the second item a constraint-tree leaf; on the right the built tree, OR at the root, an AND with two leaves on the left, a constraint-tree leaf on the right; circled numbers mark the post-order LetterLCS, EXACT, AND, constraint tree, OR; below, which Context each of the three node kinds receives, and that every pair of rows rebuilds the Contexts and walks the whole tree, N×M times.](assets/columns/aca/rule-tree-example.en.svg)](assets/columns/aca/rule-tree-example.en.svg)

`TreeExecutor` does not recurse: a first stack does depth-first and pushes onto a second, and popping the second yields post-order. For each popped node it reads `node_type` to decide which Context to hand over; a logic gate gets its children's finished results.

Inside `CompositeNode.run_strategy()` there is still a recursion I commented out, with the note I left beside it: "this logic is to move out to an external visitor, so that Nodes stay equal and traversal is managed from outside."

That was my decision to move traversal from the nodes into the executor; the name visitor is borrowed, and in practice the executor branches on a string.

`ComparisonEngine` runs N×M: the outer loop walks each authority row, the inner cuts the table to be matched into batches of 5,000 rows for a `ProcessPoolExecutor`, with no more than twice the CPU count in flight.

A child process receives "one authority row, one batch of source rows, the whole tree, the executor class", creates a fresh `TreeExecutor()`, and for every pair builds the Contexts and walks the tree. Only pairs that come out true are written, first to CSV, then read back with pandas and merged with the original table.

I also wrote a small program that draws the traversal step by step, with results on the nodes; that is the visual mode I switch on to debug.

### Three: hanging the other tree in as one leaf

[![Token list and binary tree of an authority term's constraint: the upper half shows nine tokens, TokenPattern, TokenDOP, TokenSOP, TokenLPT, TokenPattern, TokenDOP, TokenPattern, TokenRPT, TokenEnd; the lower half the binary tree built from them, root and, right subtree not above or; on the right, four dates on this road from 2025-07 to 10-31. Institution names are placeholders.](assets/posts/col-aca-4-rule-tree/ink-token-tree.svg)](assets/posts/col-aca-4-rule-tree/ink-token-tree.svg)

The constraint was already a binary tree (`left` the constraint, `right` the term itself), each node with its own strategy and memoised result, `And` evaluating the right side first and short-circuiting when it is false.

Before that, I had tried using the existing in-house system's VB/C# toolkit directly (it cuts the constraint string into a token list stored in the database); by July I could already see the drawback: Python, VB, C# and SQL all mixed together would be hard to maintain later.

More than three months on, at the end of October, I decided to stop depending on the dll ("try not to use dll in my project"), for exactly that reason. What stayed was the token-list format and the Python-side constraint-tree node.

In early November I wanted the rule tree to use these constraints, and there were two roads: convert the constraint tree into the rule tree's JSON, or treat the whole constraint tree as one leaf of the rule tree. I took the latter.

Honestly, the constraint tree's structure is hard to manage and hard to convert, and I said so plainly in the docstring, "or at least I do not want to right now", so I simply used the whole thing as a container.

Three small pieces: a Context holding the source string and the constraint tree's root, a Strategy implementing only `run()` (call `reset_results()`, then walk the constraint tree), and one extra method on the executor to set that Context. Neither side's code changed, only a shell was added; that is the Adapter.

### Four: after the rule tree, module H merges by splitting first

[![Module H merge window: choosing the flag column and value, the lookup columns on both sides and the merge mode, with a result preview below; sample data.](assets/posts/col-aca-4-rule-tree/shot-module-h-merge.webp)](assets/posts/col-aca-4-rule-tree/shot-module-h-merge.webp)

The rule tree emits a flag table: row i of the table to be matched, row j of the authority table, match or not. Module H uses it to join the two sides back together in three modes: merge both tables, refill table one from table two, refill table two from table one.

The usual way is `df1.merge(flags).merge(df2)`, three lines, with one quiet error: if one i matches three j, merge multiplies the rows, one paper becomes three, and no error is raised. In authority matching that is the norm; loosen the threshold a little and one-to-many is everywhere.

Mine splits first: filter the rows whose flag is true, count how often each i and each j appears, keep those where both counts are 1 as `one_to_one`, and drop the rest into `multi_match`.

Only `one_to_one` is merged, and not with `pd.merge`: dictionaries look up and assemble row by row. `multi_match` is labelled one-to-many, many-to-one or many-to-many and goes to Excel on three worksheets for a person to judge.

The cost is that everything not one-to-one is pushed to a person, right for authority tables and useless for genuine many-to-many relations; and Python loops assembling rows one by one are slower than `merge`; by how much at tens of thousands of rows, I never measured.

## How far it is verified

[![Performance optimisation table from 2025-08: the baseline and five optimisation steps each with time, optimised time, saving and whether adopted; two are marked cancelled.](assets/posts/col-aca-4-rule-tree/shot-2025-08-optimization-table.webp)](assets/posts/col-aca-4-rule-tree/shot-2025-08-optimization-table.webp)

In mid-August I did a round of performance work, and I recorded this table in my progress deck at the time: 2,000 × 100 pairs, no parallelism, baseline 45.16 seconds, five steps stacked in order:

| Step | Time (s) | vs previous | Adopted |
|:--|--:|--:|:--|
| Baseline | 45.16 | — | — |
| Stop rebuilding the tree per pair | 39.44 | −12.67% | yes |
| Buffer results before writing | 35.08 | −11.05% | yes |
| Post-order short-circuit | 34.08 | −2.85% | cancelled: "skips nodes wrongly, the state machine needs fixing. The optimisation is broken, the data will be wrong" |
| Fetch values via `pd.Series` | 49.75 | slower | cancelled |
| String-processor optimisation | 1.95 | −94.29% | yes |

- From 45.16 seconds down to 1.95, about 23× faster on small data (at the time I rounded it to about 22×). On large data, though, it was only 2.84× faster; I did not chase the cause then, and I still cannot say. In the "vs previous" column, the last row is computed against the cancelled 34.08 seconds.
- Nearly all of the saving came from the string-processing step (strProcessor); the tree itself saved only a little: the only tree-related step is "stop rebuilding the tree for every pair", 12.67%. The approach behind the string-processing step is one I wrote up in my progress decks that May and June and tested on patent-assignee name cleaning: first normalise each string (lower-case everything, unify company and university words, sort the words alphabetically, strip symbols) so that differently written forms of one name become the same string; then prefix bucketing: each name gets a few group labels from the first letters of its words and is compared only within its groups, which in a five-name example cut the comparisons from 20 to 5; groups are then merged across with a disjoint set, and the buckets can be processed in parallel. On patent-assignee cleaning that approach was estimated at 280× in theory; at the time my implementation stalled on splitting work across cores and actually reached 28×.
- I marked the short-circuit cancelled the week I measured it, because it skipped nodes it should not. The executor on `dev` today does not have it; whether I removed it on the spot or it vanished when I rewrote the executor at the end of October, I am no longer sure. And because no test guarded it, nothing warned me when it went.
- Before measuring I listed the candidates (below): I gave vectorisation a benefit of "huge" but wrote its feasibility as "strings probably cannot be vectorised, so no"; for the string processor's benefit I put a question mark. The question mark delivered 94%, and the item I marked "no" is exactly what I would do now.

[![Optimisation candidate table from 2025-08: nine approaches each with benefit and feasibility; vectorisation marked infeasible, strProcessor's benefit a question mark.](assets/posts/col-aca-4-rule-tree/shot-2025-08-optimization-candidates.webp)](assets/posts/col-aca-4-rule-tree/shot-2025-08-optimization-candidates.webp)

- Around the same time, I used a colleague's results to check that ACA matched correctly: on the same 3,221 × 6,403 matching, the colleague used a pandas hash merge, 6,596 matches in under a second; ACA took 244.78 seconds for 6,594. The two missing pairs come from pandas treating empty values as comparable, while ACA first filters out meaningless blanks. The two approaches differ like this: a hash merge builds one side into a hash table and looks the other side up row by row, roughly N+M work, but it can only do "exactly equal"; the rule tree evaluates every pair, N×M, and gets in return conditions a hash cannot express, similarity thresholds and constraints. That task happened to be an exact-equality one, so the results were nearly identical. The explanation I gave myself then was "save effort, spend time": new matchings can be assembled by clicking on screen without an engineer rewriting anything, and the price is time; looking back, what I should have done is a hash stage to drop most pairs, then pairwise work on the rest, and ACA never did it (listed under "Still open" in the summary post).
- I measured this batching later: the same scheme (5,000 pairs per batch, in-flight batches capped at twice the cores), in [23.1 billion pairs](post:col-er-6-231-billion): 1.2 million pairs on 16 workers in 30.28 seconds, 400 million pairs in 3 hours 23 minutes; the 23.1-billion run itself is an estimate and was never completed.
- A few things I never verified: the cost of `iterrows` objectification and of pickling the whole tree per batch; module H's loop against `merge`; execution order, short-circuit and Context injection have no tests, and the project has no single pytest entry point.

## Costs and what is not done

- The arbitrary-depth nested-loop framework in `iterator_framework.py` is unused by the production engine; what remains, `UniversalIterator`, uses `iterrows` to turn every row of the table into a `pd.Series` in a list up front, one of the slowest ways through pandas.
- Every pair rebuilds three Contexts and walks the whole tree with no short-circuit: when an AND's first leaf is already false, the second leaf still computes a similarity.
- Nodes hold state (the visual mode keeps each node's `_result`): with the visual mode on, one tree cannot be walked by two processes at once, and every 5,000-row batch pickles the whole tree to the child process. I knew serialisation was expensive, but blamed the data rows.
- Results detour through a CSV (a relative default path, with my own REFACTOR comment beside it).
- I suspected the wrong place: next to the parameter-flattening line in `build_tree` I wrote "performance seems not great", and that line runs once; the per-pair costs went unmarked.
- Old strategies return bool, new ones `StrategyResult`, and a shim in `sdk_compat.py` accepts both; `build_tree` never reads the JSON key names, while the screen's `_parse_config` depends on them, so two programs read one config two ways.
- If I rebuilt it today, I would keep the JSON and the editor; compile rules into matrices (rapidfuzz has batch distance functions), evaluating the constraint tree pairwise only for candidates that passed; keep nodes stateless, with a separate trace for visualisation; and bring the short-circuit back. I have not measured any of this on ACA's data, so I will not promise a multiplier. In April to May 2026 I spent twelve commits cleaning up this tree, on a branch called `strangler_pattern`.

## Next

The rule tree's results and the tens of thousands of rows the user loads end up in the same table widget. The [next post](post:col-aca-5-treeview) is about that widget: the virtual-scrolling idea was right, the three-mixin wrapping was wrong, and the rewrite a year later left a list of eleven bugs.
