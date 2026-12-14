In plain words a matching rule reads like this: "the institution name in the table to be matched, against the standard name in the authority table, has a letter-LCS similarity of at least 0.97, and the two countries are the same; or, the constraint conditions this authority term carries say it holds." The user has to be able to assemble that rule level by level on screen, save it, load it back next time, run it over hundreds of thousands of pairs, and see for every node why it came out true or false.

This is the hardest part of ACA and the place where I used the most patterns: Composite plus Strategy plus injected Contexts, with an Adapter on top that wraps a second tree. This episode first tells how it grew and how it runs, then names honestly where it is over-designed and where it loses on efficiency, and ends with what I would do now.

## Two versions in two days

2025-08-05, `src/lib/multi_condition_clean/data_structure/MatchingTree.py`, commit message "Rebuild entire comparison logic for multi-condition, multi-column comparisons (Mega 7 Commits)". It is a binary tree: one class per level, `MultipleConditionNode`, `MultipleColumnComparisonNode`, `MultipleComparisonMethodNode`, `SingleComparisonMethodTailNode`, each with only `left` and `right`. The docstring at the top of the file is my own: "Test code; too many things I don't know or am unsure of. Implementing it is far too abstract; build a simple structure first and adjust later."

Its problems were concrete: a rule's AND/OR can have any number of children, so a binary tree needs an extra level to express "AND of three conditions"; every level has its own node type, so adding a kind of rule means adding a class.

2025-08-07, `EntireCompareTree/` rewritten from scratch, commit message "rebuild and clean up PRIS Tree comparison logic and visualization (Mega 7 Commits)". The docstring at the top of `core.py` names three patterns: Strategy to encapsulate the computation, Composite to let nodes combine freely, Dependency Injection to pass a Context into a Strategy. Another Mega commit the same day added `iterator_framework.py`.


## An earlier road: borrowing the VB tokenizer

Before the binary tree of 5 August there was a road already being walked in July. In the existing in-house system, the constraints attached to every standard term in the authority table are a string, something like "SOME UNIV SAME NOT ($SOME PLACE$ OR $ITS VARIANT$)"; a toolkit written in VB over there cuts that string into a token stream and stores it in the database. The progress deck of 2025-07-08 lays out two integration routes side by side: "use the database as the medium, each program runs on its own", or "let Python run their C#/VB packages". The verdict then was the former, "relatively simple, phase-one test succeeded, expected to be adopted", with the drawback stated plainly: "hard to maintain later (Python, VB, C#, SQL)".

[![Token stream and binary tree of an authority-term constraint: nine tokens on top, TokenPattern, TokenDOP, TokenSOP, TokenLPT, TokenPattern, TokenDOP, TokenPattern, TokenRPT, TokenEnd; below, the binary tree built from them, root and, right subtree not over or; on the right, four dates of this road from 2025-07 to 10-31. Institution names replaced by placeholders.](assets/posts/col-aca-4-rule-tree/ink-token-tree.svg)](assets/posts/col-aca-4-rule-tree/ink-token-tree.svg)

The commit history walks that road for a little over three months: 07-15 "Successfully Run DLL Using Python", 08-08 building a C# object from the DLL, 08-14 turning the DLL into a library the main program could use, 08-15 the branch `VB_DLL_Python_Test` merged into `dev`; then the commit of 10-31 reads "try not to use dll in my project". What stayed is the token-stream format (that is how the database stores it) and `PRISTreeNode` on the Python side, which had a first version by 08-07; what did not stay is the VB tool that produces the tokens. The reason for dropping it is the drawback I had written down myself in July: changing one matching rule meant understanding four languages. The section "Hanging a second tree inside" below picks up from here: once the constraint tree is built in Python, how does it join the rule tree.

## The structure

[![UML class diagram of EntireCompareTree: the abstract Node aggregates zero or more child Nodes, holds one Strategy and a mutable result, and declares run_strategy, node_type and display_value; CompositeNode, LeafNode and PRISLeafNode extend it; the generic Strategy has evaluate returning StrategyResult and run returning bool, AndStrategy and OrStrategy take a ChildrenValueComparisonContext, string strategies such as LetterLCS take a TwoSeriesComparisonContext, PRISTreeWalkingStrategy takes a PRISTreeStructureContext; all three contexts implement IComparisonContext; TreeExecutor builds the contexts from a row pair, walks the tree in post-order with two stacks and injects by node_type; build_tree creates nodes from STRATEGY_TABLE; ComparisonEngine composes one TreeExecutor and runs N by M with a ProcessPoolExecutor in batches of 5000.](assets/columns/aca/rule-tree-classes.svg)](assets/columns/aca/rule-tree-classes.svg)

From config file to result, these are the steps:

**1. JSON is the source of a rule.** The outer object always has `"Rules"`, whose value is a list: item 0 is the logic operator, the rest are sub-rules; a sub-rule is a dict that may contain lists again. A leaf rule is a dict with `algo` and `standard`. The on-screen rule editor (`compare_matcher/v2/mega_complex_matchers.py`, 852 lines) uses four nestable component classes for the four levels: top condition group, condition group, column comparison, method and threshold; each component's `get_config_data()` collects downwards and assembles this JSON. The screen can load a config from a file or pasted text and print one out.


JSON and screen are bidirectional. Upwards is `get_config_data()`: each of the four component levels returns a dict or list, the level above tucks the result into its own `"Rules"`, and what the root collects is the whole config. Downwards is `_parse_config()`: a list builds a condition group, a dict with `algo` builds a method row, recursively rebuilding the same four levels. Loading has two entry points (a `filedialog` for a `.json`, or a pasted text run through `json.loads`); exporting is `_generate_config()` printing `json.dumps(config, indent=4)`. **The usual way** is a screen with its own model, serialised once more on save; **my way** was to make the JSON itself the model and the screen one view of it. The gain is that "save to file, load it back, run headless" do not need three formats; the cost is item 7 below: two programs read this JSON (`_parse_config` and `build_tree`), and they do not understand the same config the same way.

**2. `build_tree()` turns the JSON into a tree.** A `list` becomes a `CompositeNode` whose strategy is `STRATEGY_TABLE[operator]()`; a `dict` with `algo` becomes a `LeafNode` whose strategy is `STRATEGY_TABLE[algo](**flattened params)`; a `dict` with `PRIS_Tree` becomes a `PRISLeafNode`. Parameters are flattened downwards as `{**parent_params, **config_rule}`, so a leaf sees the `df1` and `df2` column names written at a higher level.

**3. Three nodes, three contexts.** `Node` is the abstract base (in [isd_str_sdk](https://github.com/ChouYangEn/MegaStringComparingToolKit), `base/AbstractNode.py`): it holds the child list, one `Strategy`, a mutable `_result`, and `_last_executed_context` kept for drawing. The three subclasses differ only in the `node_type` string and in which Context they accept:

| Node | `node_type` | Context it takes | What the strategy does |
|:--|:--|:--|:--|
| `CompositeNode` | `"Logic"` | `ChildrenValueComparisonContext(children_results)` | AND / OR / NotAND / NotOR |
| `LeafNode` | `"Comparison"` | `TwoSeriesComparisonContext(row1, row2)` | take `row1[df1]` and `row2[df2]`, compute similarity, compare with `standard` |
| `PRISLeafNode` | `"SpecialOperator"` | `PRISTreeStructureContext(source_row, root_node)` | hand the source string to another tree |

**4. `TreeExecutor` walks the tree and injects.** It does not recurse: the first stack does a depth-first pass pushing onto a second stack, and popping the second stack yields post-order. For every popped node `_process_node()` decides from `node_type` which Context to give it; a logic gate receives a Context built from the children's already computed `result`s. `CompositeNode.run_strategy()` still contains a commented-out recursion, with a note beside it: "this logic is now moving out to an external visitor, so that Nodes stay equal to one another, traversal is managed from outside, and the needed context can be injected precisely." That is the decision to move traversal out of the nodes into the executor.

[![A real rule tree and its post-order execution: on the left the JSON config, Rules starting with OR, the first subgroup an AND holding the two leaf rules institution name against authority name with LetterLCS at least 0.97 and country against country with EXACT, the second item a PRIS_Tree; on the right the built tree, root OR, left subtree AND with two leaves, right subtree the PRIS_Tree leaf; circled numbers mark the post-order LetterLCS, EXACT, AND, PRIS_Tree, OR; notes below say which Context each node kind receives and that every row pair rebuilds the contexts and walks the whole tree, N by M times.](assets/columns/aca/rule-tree-example.en.svg)](assets/columns/aca/rule-tree-example.en.svg)

**5. `ComparisonEngine` runs N by M.** The outer loop walks every row of the authority table; the inner loop cuts the table to be matched into batches of 5,000 rows and submits them to a `ProcessPoolExecutor`, with at most twice the CPU count of batches in flight. What runs in the child process is a module-level function, `_multiprocess_comparison_task`, which receives "the content of one authority row, a batch of source rows, the whole tree, the executor's class", creates a fresh `TreeExecutor()` in the child, and for every pair calls `set_primary_context().set_pris_tree_context().compile().execute_tree()`. Only pairs whose result is true are written out, first to CSV, then read back by `try_run()` with pandas and merged with the original tables. There is also a `GUITreeTraversalApp` that draws the traversal step by step in Tkinter, with results on the nodes, and can save it as an image.

## Hanging a second tree inside

Every standard term in the authority table carries its own set of constraints, for instance "the name must contain this word and must not contain that one". Those constraints already were a binary tree (`PRISTreeNode` in `PRISTree/PRISTreeNodeBase.py`, `left` the constraint, `right` the term itself); each node has its own strategy and a memoised result, and the `And` strategy evaluates the right side first and short-circuits when it is false.

Between 2025-10-31 and 11-03 I needed the rule tree to use those constraints, and there were two roads: convert the constraint tree into rule-tree JSON, or treat the whole constraint tree as one leaf of the rule tree. I chose the latter. The docstring of `PRISLeafNode` is blunt: "because the PRIS structure is hard to manage and convert (or at least I don't want to do it now), just treat this tree as a container." The implementation is three small things: a `PRISTreeStructureContext(source_row, root_node)`, a `PRISTreeWalkingStrategy` (its `evaluate()` simply raises `NotImplementedError`; only `run()` is implemented: `root_node.reset_results()` first, then `run_strategy_and_get_result(source_row[df1_col])`), and one more `set_pris_tree_context()` on the executor. This is the cheapest form of Adapter: change neither side, add a shell.

## Why Composite plus Strategy plus injected Context

A rule is an arbitrarily nested AND/OR tree whose leaves say "compare these two columns with this algorithm at this threshold". The matching patterns are almost the textbook answer: Composite for the tree, Strategy for the algorithm, and data handed in from outside rather than fetched by the strategy. But the same problem had other combinations:

| Option | How | What it loses or adds |
|:--|:--|:--|
| one recursive function | `eval_rule(rule, row1, row2)`: for a list do `all`/`any` over the children, for a dict look up the strategy table and score | twenty lines. Missing three things: nodes that keep their result (needed for drawing), a one-to-one mapping between screen components and nodes (needed by the rule editor), and a place to hang the constraint tree. All three were requirements at the time |
| compile to vector operations | each leaf rule computes an N by M score matrix over two columns in one go, thresholds become boolean matrices, logic gates become matrix `&` and `\|` | far faster. I did not think of it then, and the constraint-tree leaf cannot be vectorised and would need separate handling |
| Interpreter / Specification | this tree is in fact an [Interpreter](post:col-dpa-4-behavioral): the config is the sentence, `build_tree` the parser, `execute_tree` the interpret. [Specification](post:col-dpa-5-beyond) is its name when applied to business rules | not another option, another name for the same thing. I only realised it while writing this |

The three-plus-three comparison: Composite plus Strategy plus injected Context against a function plus a dict plus vectorisation. The former buys "every node is an object that can be drawn, queried and hung onto"; the cost is that every pair of rows walks an object tree.

Of the three requirements at the time, "see for every node why it is true" was the heaviest; it dictated that nodes keep state. Most of the efficiency problems below descend from that.

## Where it is over-designed and where efficiency is lost

Each item has a location, and I separate what I suspected then from what I see only now:

1. **A framework for arbitrarily nested loops that the production engine does not use.** `LoopCoordinator` in `iterator_framework.py` simulates nested loops of any depth with a stack and lets each level hook `on_item`/`on_exit`. `git grep` shows only the GUI engine uses it; `ComparisonEngine._core_logic` is two ordinary `for` loops. What survives is `UniversalIterator`, and what it does is `[IterationItem(idx, row) for idx, row in df.iterrows()]`: turn every row of the table into a `pd.Series` object and put them all in a list first. `iterrows` is one of the slowest ways to walk a frame in pandas. This one I see only now.
2. **Every pair rebuilds three contexts and walks the whole tree, with no short-circuit.** The commit of 2025-08-15, "Short-Circuiting Logic to skip the node which result will not effect final state anymore", once added short-circuiting to the executor: a parent that is AND with a false child gets marked and its remaining children are skipped. The `executor.py` on `dev` today is a two-stack post-order traversal without that part; judging from the history it was lost when the executor was rewritten between 2025-10-31 and 11-04 to accept the constraint tree 【inferred from history】. And the deck records that this version was marked cancelled the week it was measured: "skips nodes wrongly, the state machine needs fixing; the optimisation is broken, the numbers would be wrong" (see "What was measured in that week of August 2025" below). So when the first leaf of an AND is already false, the second leaf still computes a similarity.
3. **Nodes have state, so the tree cannot be shared.** For drawing, a node keeps `_result` and `_last_executed_context`. The cost is that two processes cannot walk the same tree, so every batch of 5,000 rows (the `DEFAULT_BATCH_SIZE` since 2025-11-06, overridable from the config) pickles the whole tree (strategy objects included) across to the child, and the child makes a new `TreeExecutor()`. The comment in `ComparisonEngine.py` is explicit: "since we are serialising through pickle, it is advised to use the lightest data possible." I knew serialisation was expensive, but I attributed it to the rows, not to the tree itself.
4. **Results take a detour through CSV.** The pairs returned by the children are first written to CSV (default file name a relative `wsr_report_raw.csv`, next to my own note `### REFACTOR: this code should use relative path, or it may contaminate core lib space ###`), then `try_run()` reads them back with pandas, casts and merges. Acceptable for hundreds of thousands of rows, but one full write and read more than needed.
5. **I suspected the wrong place.** Beside the line in `build_tree()` that flattens the parameters I wrote "expanding level by level flattens the inner arrays, but I feel the performance is not too good?" The tree is built once; that line is not a bottleneck at all. The real bottlenecks are 1 to 3 above, the ones paid once per pair. An example of a performance intuition pointed at the wrong spot; not measured then, not measured now 【to be measured】.
6. **Two result shapes held together by a shim.** `run_strategy_as_bool()` in `sdk_compat.py` tries `.run()` first and falls back to `.evaluate()` on the `AttributeError` "bool has no attribute success", because old strategies return a bool and new ones a `StrategyResult`. The same file overrides the four logic gates: in isd_str_sdk 0.4.6 `AndStrategy.evaluate()` read a field that did not exist on the Context, so any AND/OR raised `AttributeError` on first use; ACA papered over it with `Fixed*Strategy` and the SDK was fixed in 0.4.7 (the SDK's `logic_gate.py` docstring records this). Not a design flaw but a trace of evolution, and it lives in production code.
7. **Nobody checks the structural names.** The keys `"ColsCompare"` and `"method"` in the JSON are never looked at by `build_tree`; it only checks whether a value is a list or a dict. The screen's `_parse_config`, however, depends on those key names. The two sides read the same config in two different ways.
8. **My own verdict after the fact.** Twelve commits from 2026-04-22 to 05-04 are all titled "try clean up nasty `EntireCompareTree` in `lib`". The branch is named `strangler_pattern`.


## What was measured in that week of August 2025

Items 1 to 5 above describe what the code looks like now. The progress deck of the week of 2025-08-12 (the file is dated 08-12; the commits in the table run to 08-15) has one page of numbers that were actually measured then, and it is worth carrying over whole, because it explains why the short-circuit of item 2 could vanish:

[![Optimisation table from the 2025-08-12 deck: six optimisation attempts listed one by one with baseline time, optimised time, saving and whether adopted; two are marked cancelled.](assets/posts/col-aca-4-rule-tree/shot-2025-08-optimization-table.webp)](assets/posts/col-aca-4-rule-tree/shot-2025-08-optimization-table.webp)

Test condition: 2,000 × 100 pairs, **no parallelism**. Baseline 45.16 s. Six attempts stacked in order:

| Attempt | Time (s) | vs previous | Adopted |
|:--|--:|--:|:--|
| baseline | 45.16 | — | — |
| stop rebuilding the tree for every i×j pair | 39.44 | −12.67% | yes |
| buffer results before writing to file | 35.08 | −11.05% | yes |
| short-circuit in the post-order walk | 34.08 | −2.85% | **cancelled**: "skips nodes wrongly, the state machine needs fixing; the optimisation is broken, the numbers would be wrong" |
| fetch values through `pd.Series` | 49.75 | slower | **cancelled** |
| string-processor (strProcessor) optimisation | 1.95 | −94.29% | yes |

Six tried, four kept; on small data 95% saved, about 22×; the same page also admits "on large data 2.84× (reason to be investigated)". Three things show in the table:

- **The real 22× is not the tree's doing; it is the string-processing layer.** The two tree items (no rebuild, short-circuit) add up to under 16%. This is the other face of item 5 above, "I suspected the wrong place": it was measured then, the measurement pointed at the string layer, and attention still drifted back to the tree.
- **The short-circuit was marked cancelled the same week.** The commit in that row is `d628d76` of 08-15 itself, "Short-Circuiting Logic to skip the node which result will not effect final state anymore": it skipped nodes it should not have and produced wrong pairs, so once measured it was marked "cancelled". Whether the code was removed on the spot or survived until the executor rewrite of late October, the history has no revert to prove either way 【inferred from history】; what is certain is that today's executor has none of it. An optimisation that was measured, found wrong and guarded by no test disappearing like that is not surprising.
- **The I/O item also has a reversal in its history.** `52712d4` of 08-15, "optimize I/O logic", made the write buffer 10,000 rows; `7780ea0` of 08-18 reverted it whole. The `BATCH_SIZE` in today's code that writes every 5,000 rows, together with the `ProcessPoolExecutor`, only entered `ComparisonEngine` on 2025-11-06 with `7abc7c8`, "integrate new timer object", during the work on the address-matching tool for first-level authority control; that is when the batch size became `DEFAULT_BATCH_SIZE = 5000`, overridable from the config. So the "batches of 5,000 rows into a process pool" of item 3 and step 5 is the shape after November; the engine of that August week was single-process.

Candidates were listed before anything was measured. The same deck has a nine-row table with a benefit and a feasibility note for every idea considered: pandas/numpy vectorisation (benefit "huge", feasibility "strings probably cannot be vectorised, so no"), Cython (2 to 10×, hard), Numba (significant, "just a decorator, but unsure how maintainable"), tree-build optimisation, SKIP in the tree, the underlying iterator, strProcessor (the benefit column holds a question mark), post-order short-circuit, and the `pd.Series` get. Set against the results table, two things stand out: the row with the question mark is the one that gave 94%, and the row marked "no" (vectorisation) is exactly the second point under "What I would do now". "Strings cannot be vectorised" was taken as settled; it did not occur to me that a batch scoring function could turn each leaf into a matrix first.

[![Optimisation candidates table from the 2025-08-12 deck: nine ideas each with a benefit and a feasibility note; vectorisation marked as not feasible, strProcessor with a question mark for benefit.](assets/posts/col-aca-4-rule-tree/shot-2025-08-optimization-candidates.webp)](assets/posts/col-aca-4-rule-tree/shot-2025-08-optimization-candidates.webp)

Another page of the same deck is a different comparison: a colleague ran the same 3,221 × 6,403 matching with a pandas hash merge, 6,596 rows in under a second; ACA took 244.78 s for 6,594 (the two missing rows are pandas treating NaN as comparable where ACA filters blanks out). My own explanation on the slide was "what saves effort costs time": press a few buttons in a GUI and no engineer rewrites anything, at the price of O(N×M) against O(N+M). Half right. The other half is the same point again: the rule tree can be compiled into a hash stage followed by a pairwise stage.

## Module H: the Cartesian trap in merge and refill

What the rule tree produces is a flag table: one row per "row i of the table to be matched, row j of the authority table, matched or not". Module H (`src/main_window/core/module_h_data_process_logics/`, created 2025-07-11, first version complete 07-18) uses that table to join the two sides back together, in three modes: merge both tables (inner), refill table one from table two (left), refill table two from table one (right).

[![Module H merge window: choose the flag column and value, the lookup columns on both sides and the merge mode, with a preview of the result below, sample data.](assets/posts/col-aca-4-rule-tree/shot-module-h-merge.webp)](assets/posts/col-aca-4-rule-tree/shot-module-h-merge.webp)

**The usual way** is `df1.merge(flags).merge(df2)`, three lines. It has a quiet failure: when the flag table has one i matched to three j, or one j matched by five i, merge multiplies the rows. One institution name matched to three authority terms turns that paper into three rows, with no error message, only a larger total. For authority matching this is the norm, not the exception: loosen the similarity threshold a little and one-to-many is everywhere.

**My way** was split first, then join. `get_valid_matches()` keeps the rows whose flag is true and counts, on the way, how often each i appears (`source_count`) and each j (`target_count`); `split_match_types()` keeps the rows where both are 1 as `one_to_one` and drops the rest into `multi_match`. Only `one_to_one` goes into the join, and the join does not use `pd.merge`: `make_match_dict` turns i→j into a dict, `build_lookup` turns table two into a dict by its lookup column, and rows are looked up and assembled one at a time (columns with the same name get a prefix or suffix, `apply_affix`). `multi_match` goes through `summarize_multi_matches()`, where `classify_relation` labels it one-to-many, many-to-one or many-to-many, and the Excel output has three sheets: `one_to_one` (or `refilled` in refill mode), `multi_summary`, `multi_detail`, the last two for a person to judge (07-18 `9f050a6`, "export not-one-to-one summary as result").

The cost of this design: everything that is not one-to-one is pushed to a human. For an authority table that is right, since one-to-many is exactly what needs a human ruling; but the same program cannot be used for a genuine many-to-many relation. The other cost is assembling rows in a Python loop, slower than `merge`; the data here is tens of thousands of rows and the difference was never measured 【to be measured】. One more record shows how tightly it was coupled: on 08-19 the output format of module D changed and module H broke; the hotfix `98fa6fc` says "avoid errors when module_d returns; however, the function is still not working as expected", and the deck of the same week lists "ModuleH needs patching, 1 to 3 days" as a side effect. The contract between the two modules is "what the flag table looks like", and it was never written down.

## What I would do now

- Keep the JSON format and the on-screen rule editor; they are the part the user sees, and they are right.
- Compile the rules instead: each leaf rule computes the N by M score matrix for its two columns in one call (rapidfuzz has batch distance functions), thresholds give boolean matrices, logic gates become numpy `&`, `|`, `~`. The constraint-tree leaf still runs pair by pair, but only over candidates that already passed the earlier conditions. "Build three objects and walk a tree per pair" becomes "one matrix per leaf". Not measured on ACA's data, so I will not write a factor 【to be measured】.
- Nodes keep no state. Drawing records a separate trace (node id to result), so the tree can be shared across processes, or only the JSON is sent and each child builds its own.
- Bring short-circuiting back. Object tree or matrices, pairs already eliminated by the first condition of an AND should not be scored by the rest.

## Questions a senior engineer would ask

**Isn't the full N by M pairing the problem in itself?**
Yes. No blocking, no index, no cheap condition narrowing the candidate set first. `BATCH_SIZE` and "at most twice the CPU count in flight" let it finish; they do not make it fast. Pre-cleaning (module C) is the only means the user has to shrink the scale, by hand.

**Why do `Node` and `Strategy` live in an external package?**
In April 2026 they were extracted and published in [isd_str_sdk](https://github.com/ChouYangEn/MegaStringComparingToolKit); the whole of `EntireCompareTree` was also copied into that repository's `legacy/` folder. That is the only publicly readable version of this tree today.

**Tests?**
`EntireCompareTree/test/` holds a test file for one "IN-variant matcher"; the project has no unified pytest entry point, which its own `CLAUDE.md` says. Execution order, short-circuiting and context injection are guarded by no test, so nothing complained when the short-circuit disappeared.

**Did Composite make adding things easier?**
Adding a logic gate, yes: `NotAND` and `NotOR` only had to go into `STRATEGY_TABLE`, no node changed. Adding a kind of leaf (an algorithm), no: it means the SDK's strategy table and the screen's drop-down list `usable_methods_in_moduleDF_combo`, two places.

**That "visitor" comment; is it the Visitor pattern?**
Not really. The core of Visitor is double dispatch; here the executor branches on a `node_type` string. It is closer to "move traversal out of the nodes into an external iterator"; the name was borrowed, the structure was not.

## Next

The results of the rule tree and the tens of thousands of rows the user loads all end up in the same kind of table widget. [The next episode](post:col-aca-5-treeview) is about that widget: the virtual-scrolling idea was right, the three-mixin wrapping was wrong, and a year later the teardown left a list of eleven bugs.
