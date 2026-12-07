In plain words a matching rule reads like this: "the institution name in the table to be matched, against the standard name in the authority table, has a letter-LCS similarity of at least 0.97, and the two countries are the same; or, the constraint conditions this authority term carries say it holds." The user has to be able to assemble that rule level by level on screen, save it, load it back next time, run it over hundreds of thousands of pairs, and see for every node why it came out true or false.

This is the hardest part of ACA and the place where I used the most patterns: Composite plus Strategy plus injected Contexts, with an Adapter on top that wraps a second tree. This episode first tells how it grew and how it runs, then names honestly where it is over-designed and where it loses on efficiency, and ends with what I would do now.

## Two versions in two days

2025-08-05, `src/lib/multi_condition_clean/data_structure/MatchingTree.py`, commit message "Rebuild entire comparison logic for multi-condition, multi-column comparisons (Mega 7 Commits)". It is a binary tree: one class per level, `MultipleConditionNode`, `MultipleColumnComparisonNode`, `MultipleComparisonMethodNode`, `SingleComparisonMethodTailNode`, each with only `left` and `right`. The docstring at the top of the file is my own: "Test code; too many things I don't know or am unsure of. Implementing it is far too abstract; build a simple structure first and adjust later."

Its problems were concrete: a rule's AND/OR can have any number of children, so a binary tree needs an extra level to express "AND of three conditions"; every level has its own node type, so adding a kind of rule means adding a class.

2025-08-07, `EntireCompareTree/` rewritten from scratch, commit message "rebuild and clean up PRIS Tree comparison logic and visualization (Mega 7 Commits)". The docstring at the top of `core.py` names three patterns: Strategy to encapsulate the computation, Composite to let nodes combine freely, Dependency Injection to pass a Context into a Strategy. Another Mega commit the same day added `iterator_framework.py`.

## The structure

[![UML class diagram of EntireCompareTree: the abstract Node aggregates zero or more child Nodes, holds one Strategy and a mutable result, and declares run_strategy, node_type and display_value; CompositeNode, LeafNode and PRISLeafNode extend it; the generic Strategy has evaluate returning StrategyResult and run returning bool, AndStrategy and OrStrategy take a ChildrenValueComparisonContext, string strategies such as LetterLCS take a TwoSeriesComparisonContext, PRISTreeWalkingStrategy takes a PRISTreeStructureContext; all three contexts implement IComparisonContext; TreeExecutor builds the contexts from a row pair, walks the tree in post-order with two stacks and injects by node_type; build_tree creates nodes from STRATEGY_TABLE; ComparisonEngine composes one TreeExecutor and runs N by M with a ProcessPoolExecutor in batches of 5000.](assets/columns/aca/rule-tree-classes.svg)](assets/columns/aca/rule-tree-classes.svg)

From config file to result, these are the steps:

**1. JSON is the source of a rule.** The outer object always has `"Rules"`, whose value is a list: item 0 is the logic operator, the rest are sub-rules; a sub-rule is a dict that may contain lists again. A leaf rule is a dict with `algo` and `standard`. The on-screen rule editor (`compare_matcher/v2/mega_complex_matchers.py`, 852 lines) uses four nestable component classes for the four levels: top condition group, condition group, column comparison, method and threshold; each component's `get_config_data()` collects downwards and assembles this JSON. The screen can load a config from a file or pasted text and print one out.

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
2. **Every pair rebuilds three contexts and walks the whole tree, with no short-circuit.** The commit of 2025-08-15, "Short-Circuiting Logic to skip the node which result will not effect final state anymore", once added short-circuiting to the executor: a parent that is AND with a false child gets marked and its remaining children are skipped. The `executor.py` on `dev` today is a two-stack post-order traversal without that part; judging from the history it was lost when the executor was rewritten between 2025-10-31 and 11-04 to accept the constraint tree 【inferred from history】. So when the first leaf of an AND is already false, the second leaf still computes a similarity.
3. **Nodes have state, so the tree cannot be shared.** For drawing, a node keeps `_result` and `_last_executed_context`. The cost is that two processes cannot walk the same tree, so every batch of 5,000 rows pickles the whole tree (strategy objects included) across to the child, and the child makes a new `TreeExecutor()`. The comment in `ComparisonEngine.py` is explicit: "since we are serialising through pickle, it is advised to use the lightest data possible." I knew serialisation was expensive, but I attributed it to the rows, not to the tree itself.
4. **Results take a detour through CSV.** The pairs returned by the children are first written to CSV (default file name a relative `wsr_report_raw.csv`, next to my own note `### REFACTOR: this code should use relative path, or it may contaminate core lib space ###`), then `try_run()` reads them back with pandas, casts and merges. Acceptable for hundreds of thousands of rows, but one full write and read more than needed.
5. **I suspected the wrong place.** Beside the line in `build_tree()` that flattens the parameters I wrote "expanding level by level flattens the inner arrays, but I feel the performance is not too good?" The tree is built once; that line is not a bottleneck at all. The real bottlenecks are 1 to 3 above, the ones paid once per pair. An example of a performance intuition pointed at the wrong spot; not measured then, not measured now 【to be measured】.
6. **Two result shapes held together by a shim.** `run_strategy_as_bool()` in `sdk_compat.py` tries `.run()` first and falls back to `.evaluate()` on the `AttributeError` "bool has no attribute success", because old strategies return a bool and new ones a `StrategyResult`. The same file overrides the four logic gates: in isd_str_sdk 0.4.6 `AndStrategy.evaluate()` read a field that did not exist on the Context, so any AND/OR raised `AttributeError` on first use; ACA papered over it with `Fixed*Strategy` and the SDK was fixed in 0.4.7 (the SDK's `logic_gate.py` docstring records this). Not a design flaw but a trace of evolution, and it lives in production code.
7. **Nobody checks the structural names.** The keys `"ColsCompare"` and `"method"` in the JSON are never looked at by `build_tree`; it only checks whether a value is a list or a dict. The screen's `_parse_config`, however, depends on those key names. The two sides read the same config in two different ways.
8. **My own verdict after the fact.** Twelve commits from 2026-04-22 to 05-04 are all titled "try clean up nasty `EntireCompareTree` in `lib`". The branch is named `strangler_pattern`.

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
