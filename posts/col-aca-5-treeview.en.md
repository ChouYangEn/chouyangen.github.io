There is a commit from 2025-07-14 whose message ends with "(I LIKE IT !!)". The feature finished that day: table columns could be resized by dragging. Eleven months later, on 2026-06-18, another document listed eleven bugs in the same widget, two of which raise outright, one being "scroll once after loading an empty table and you divide by zero".

This episode is about the table widget every section of ACA uses: why it was drawn by hand, how it was wrapped at the time, why it was torn down and rewritten a year later, and what the word "encapsulation" taught me along the way.

## The problem: tens of thousands of rows that must scroll smoothly in Tkinter

One table of bibliographic data to be matched can hold tens of thousands of rows. Tkinter's `ttk.Treeview` can display a table, but two things I wanted then it does not have: a checkbox in the column header (the user ticks which columns go into matching, which is where [episode 2's](post:col-aca-2-fsm-bus) `OnTableCheckboxSelected` event comes from), and draggable column widths. I never measured how slow `ttk.Treeview` gets with tens of thousands of rows; the decision to draw my own was mainly about those two features 【inferred: the commit messages say what was built, not why the built-in was rejected】.

The core idea of drawing it myself is in the commit message of 2025-07-11: "Try Build Virtual Render Treeview, Use 10 Object To Display 20 Items". Only `visible_rows` (default 10) times the number of columns of `tk.Label` are actually created; scrolling rebuilds no widget, it changes one `start_index` and writes the values of `df.iloc[start_index : start_index + visible_rows]` back into that fixed batch of labels. Tens of thousands of rows, a few dozen widgets, always. That idea is still right today and survived the rewrite untouched.

Over the next three days (07-14) a pile of features grew: data as a DataFrame or a list, a Y scrollbar, mouse-wheel Y scrolling, Shift plus wheel for X, head-to-tail wrap (`head_tail_connect`), endless looping (`infinity_scroll`), an adjustable row count, column resizing. On 07-24 the header checkboxes and a select-all in the corner were added, the commit message saying "by using mixin pattern". On 07-25 a separate `DoublyLinkedList` was written to manage column order.

## How it was wrapped then

[![Before-and-after diagram of the table widget: on the left the July 2025 version, VirtualSimpleTreeViewWithHeaderCheckbox stacking ExcelExportImportMixin, HeaderCheckboxMixin and the base VirtualSimpleTreeView by multiple inheritance, each of the three layers holding its own _create_headers_and_rows and _apply_column_widths with inconsistent grid offsets; the base also holds the project-specific proj_specific_module_cg__update_data, and the df property returns the internal reference and prints every time; beside it the DoublyLinkedList managing column order and calling gc.collect on every operation. On the right the June 2026 version, InfinityTable as a facade composing TableDataModel, VirtualTableView, HookRegistry and SelectionManager, with HeaderCheckboxPlugin and ExcelIOPlugin attached by composition and grid geometry computed in the View only; merging paired edit columns is the pure function merge_edit_paired_columns; the project keeps a compatibility shim that preserves the old class name and call shape. The arrow in the middle says rewrite, twelve headless tests, extracted into a pip package.](assets/columns/aca/treeview-before-after.en.svg)](assets/columns/aca/treeview-before-after.en.svg)

The left half is 2025. The class ACA uses is called `VirtualSimpleTreeViewWithHeaderCheckbox`, and its definition is one line of inheritance:

```python
class VirtualSimpleTreeViewWithHeaderCheckbox(
    ExcelExportImportMixin,    # adds the export / load Excel buttons
    HeaderCheckboxMixin,       # a checkbox in every header, select-all in the corner
    VirtualSimpleTreeView,     # base: the virtual-scrolling table
): ...
```

The three classes chain `__init__`, `_pre_init` and `_create_headers_and_rows` through cooperative `super()`. The base `VirtualSimpleTreeView` lives in `exps/unlimited_treeview/infinity_custom_treeview.py`, 1,139 lines; `DoublyLinkedList` in `exps/tree_node_df_column_manager.py`, 699 lines. The outward interface I thought was well encapsulated at the time:

- `set_data(df)` is the single entry point for replacing data.
- `df` is a property; anyone who wants the table's current data reads it.
- Ticking a column has one callback: `on_checkbox_value_change_callback(header_name, is_checked)`.
- `proj_specific_module_cg__update_data(concat_df, prefix="[EDIT] ")`: when module C or G finishes cleaning it returns "the original column plus a new column prefixed `[EDIT]`", and this method merges the paired columns back into the table with strict validation.
- Excel export runs on a background thread with a progress bar and splits files above 1,040,000 rows automatically.

## Why mixins

What I wanted was "features that can be added and removed": some tables need checkboxes, some do not; some need the Excel buttons. Python's multiple inheritance made that look cheapest: write a mixin, inherit it where needed. The alternatives were composition (the table holds a set of plugin objects) or a single line of inheritance. The only reason I can give now for choosing mixins is "least code, quickest to see working" 【inferred: no record of a comparison】.

The three-plus-three comparison: mixins plus a linked list plus a wide interface (`df` hands out the reference, business methods hang on the widget) against a Facade plus composed plugins plus hooks. The former runs fastest while there is one user and features are still growing; the latter pays up front and collects on every later change.

## The analysis a year later

On 2026-06-18 I asked a coding agent to analyse the widget from scratch; the purpose is written in `exps/new_infinity_treeview/README.md`: "pull that endless-scrolling Treeview out of the project, rebuild it in a clean empty project as a more usable, API-shaped standalone tool with callbacks and hooks, then swap out the existing project's internal implementation." The analysis was written by the agent; what to analyse, the boundary of the rewrite and whether to accept it were my decisions. Its conclusions, as stated:

**The mixin stack is the main reason to rewrite.** `_create_headers_and_rows`, `_apply_column_widths` and `_rebuild_rows` each exist once in the base and once in a mixin; the base places data rows at grid column `col*2`, `HeaderCheckboxMixin` moves them to `col*2+2` because the select-all occupies two cells in the corner, and the `_rebuild_rows` overridden in `infinity_custom_treeview_2.py` writes `col*2` again. As soon as the user changes "rows shown" and triggers a rebuild, data and headers are off by one column. That is B1 on the list.

**Eleven bugs.** Besides B1, B5 also breaks outright: `start_index % data_len` divides by zero on an empty table. The rest are quality problems: the `df` property does `print("Get Reference Of Big Data !!")` on every read; the canvas and data frame keep debug blue and yellow backgrounds; a top-level import of a module used only in a comment; the selected row is recorded as "which row on screen" rather than "which data row", so after scrolling the highlight stays put while pointing at different data; pixel-to-character width conversion uses the magic number 7; every `set_data` rebuilds everything and wipes widths the user dragged; the export thread reads `self._df` directly, so swapping data mid-export is inconsistent.

**The linked list is redundant.** `DoublyLinkedList` keeps column-name order in a doubly linked list, but pandas' `df.columns` is already ordered, and every operation ends by rebuilding the whole frame with `df[cols]`, cancelling the O(1) insertion the list was supposed to offer; each operation also ends with `gc.collect()`; one branch uses the name `Node(...)` while the class is `LinkedListNode`, so reaching it raises `NameError`. It was held by a proxy class in `main_window_v2.py` that was never instantiated: dead code. The analysis's verdict was four words: "keep the concept, not the implementation." The only valuable part was the domain logic in `add_edit_paired_columns`, and that was a second implementation of the same thing as the widget's `proj_specific_module_cg__update_data`.

**Business logic inside a generic widget.** The name `proj_specific_module_cg__update_data` already admits it.

## The rewrite

The commit of 2026-06-22, "add layered InfinityTable widget to replace mixin-based treeview", then two days later extraction into a standalone pip package, public at [Python-Infinity-Treeview](https://github.com/ChouYangEn/Python-Infinity-Treeview); ACA switched to the 0.2.0 wheel. The right half of the diagram is its shape:

- `InfinityTable` is a [Facade](post:col-dpa-3-structural) composing four objects: `TableDataModel` (data, column order, widths, the scroll-window arithmetic), `VirtualTableView` (drawing only; grid geometry is computed in this one place), `HookRegistry`, `SelectionManager` (selection stores data-row indices and supports single, multiple and range).
- The checkbox row and Excel import/export became `HeaderCheckboxPlugin` and `ExcelIOPlugin`, attached with `plugins=[…]` and overriding no method. B1's "two classes each computing an offset" is structurally impossible now.
- Hooks come in two kinds with a fixed contract: a `before_*` hook may return `None` (do not intervene), `False` (cancel the action) or a new value of the same type (continue with it), and several hooks run as a pipeline in registration order; `after_*` hooks only notify. An exception inside a hook is logged and skipped by default and never brings the screen down.
- Merging paired `[EDIT]` columns became a pure function, `merge_edit_paired_columns(base_df, source_df, prefix, …)`, with no GUI and no `gc.collect()`.
- Twelve headless unit tests cover hook cancel, rewrite, pipeline and fail-safe, the empty table and head-to-tail wrap, the three selection modes, width preservation, and the paired-column merge.

The change on ACA's side was small: three imports now point at a compatibility shim (`src/main_window/gui/components/infinity_treeview_compat.py`) that subclasses `InfinityTable` and keeps the old class name, the old argument order (`callback` is the first positional argument) and `proj_specific_module_cg__update_data` (now calling the pure function); plus the dead code in the main window that held the `DoublyLinkedList` was deleted. This is the benefit [episode 2](post:col-aca-2-fsm-bus) described: between the table widget and the buttons there is only one event, so swapping the widget barely touched the main window.

## Looking back

- **The virtual-scrolling idea was right; the outer wrapping was wrong.** That is the cleanest one-line summary of this whole line.
- **Encapsulation is not just wrapping things up.** The old `df` property returned the internal DataFrame reference, and the `DoublyLinkedList` docstring warned users "do not store `.df` in a variable" or the garbage collector cannot free it. Pushing memory management onto the caller through documentation is not encapsulation. The same question for the rewrite (does `.df` return a copy or the reference) is in fact still undecided and sits on the open list.
- **One mixin is fine; three stacked are not.** The day the first mixin (checkboxes) went in, nothing was wrong; the trouble came when the second mixin needed to change the same methods. Cooperative `super()` works, but every layer has to know how the others lay out the grid, and that is no longer "add and remove".
- **The analysis was worth more than the rewrite.** More than half of the eleven bugs and six linked-list problems I did not know before the rewrite. Without that list the rewrite would very likely have carried B7 (selection stuck to the screen row) across unchanged.

Still open: `proj_specific_*` is still in the compat layer, not moved to the call site; whether the outward class name changes from the old one to `InfinityTable` is undecided; the old `exps/unlimited_treeview/` files are still there, to be deleted once the new version is proven.

## What is left on ACA's side after 2026-06

Once the widget became a wheel, it is worth listing item by item what stayed in ACA, because those items are the boundary of the extraction:

| What stayed | Where | Why |
|:--|:--|:--|
| the compat layer, 133 lines | `src/main_window/gui/components/infinity_treeview_compat.py` (moved from `exps/` into `src/` on 06-24, `afeaec8`) | two classes, `VirtualSimpleTreeView(InfinityTable)` and `VirtualSimpleTreeViewWithHeaderCheckbox(InfinityTable)`, keeping the old names, the old argument order (`callback` is the first positional argument) and the old method names `.df` / `set_data` / `get_header_checkbox_state`. Its docstring says so itself: "this lives in the application source tree on purpose: it holds the only project-specific glue" |
| one callback per column | same file, `set_header_checkbox_callback(header_name, cb)` plus a `_per_header_callbacks` dict | the wheel's `HeaderCheckboxPlugin` has a single `on_change`; ACA's FSM dispatches by column name, and that dispatch stays here |
| `proj_specific_module_cg__update_data` | same file, now calling the wheel's pure function `merge_edit_paired_columns(self.df, concat_df, prefix)` | the callers (the module C/G windows) still use this name; the docstring names the next step: "move the `proj_specific_*` call into the orchestrator, use the wheel's `InfinityTable` API directly at the call sites, drop these shims" |
| four import sites | `main_window_v2.py`, `main_window_v2_temp_objects.py`, the FSM's `tk_widget_builder_fsm_model_base.py`, and the compat layer itself | all point at the compat layer; none imports `infinity_treeview` directly. The FSM one is the red reverse edge on the dependency graph in [episode 1](post:col-aca-1-why) |
| one line of requirements | `infinity-treeview @ https://…/release_0.2.0/…whl` | pinned to a GitHub release wheel URL, not on PyPI |
| the old experiment | `exps/unlimited_treeview/` (README, `core/`, `imgs/`, `infinity_custom_treeview.py`) | to be deleted once the new version is proven; still there at the last merge in 2026-10 |

In one sentence: the wheel holds the generic table, ACA holds 133 lines of translation. Whether that boundary is right can be checked with one question: "take the wheel to another project; which line of the compat layer has to come along?" The answer is none, so the boundary is in the right place. Asked the other way, "when can ACA delete the compat layer?", the answer is after changing four call sites and the FSM, and that FSM reverse edge has been there since 2025-07.

## Questions a senior engineer would ask

**`ttk.Treeview` displays tens of thousands of rows already. Are you sure you needed your own?**
Not sure, because I never measured. What I am sure of are two feature needs: checkboxes in the header row and draggable widths. `ttk.Treeview` headings cannot hold widgets, and that was the direct reason at the time; "tens of thousands of rows would lag" is a reason I am adding now, with no data behind it.

**Isn't the rewrite just trading A's complexity for B's?**
Partly. The hook contract (`None`/`False`/new value, pipeline, fail-safe) is one more set of rules to remember. But B1, B5 and B7 are structural: offsets computed twice, division by zero on an empty table, selection recording the wrong thing. The composed version makes the first impossible by construction and guards the other two with tests. That is a net reduction, not a swap.

**Why keep a compatibility shim instead of changing the call sites?**
The call sites are three imports and one `isinstance` check. The shim lets the new widget ship first and the renaming happen later, two separate steps; it is the same idea as the rule-tree branch named `strangler_pattern`. The cost is that the name `proj_specific_*` is still alive.

**The analysis was written by an agent. How do you know it did not make things up?**
Every bug carries a file name, a line number and the situation that triggers it, and each can be found in the code; the trigger for B1 (changing the "rows shown" drop-down reaches the overridden `_rebuild_rows`) is written in the list. The opening sentence "the linked-treeview-table structure you remember is `DoublyLinkedList`" shows by its wording that it answers a question it was asked, not improvisation.

**Since it became a package, does anyone outside ACA use it?**
The repository does not say. The package's README and examples were written so that others could use it, but whether anyone does lies outside the evidence this series rests on.

## Next

All four lines are told. [The last episode](post:col-aca-6-retro) is one table: for each line what was chosen then, why, what it costs in hindsight, what I would do now, what to keep; plus a few things only visible when the four lines are put side by side.
