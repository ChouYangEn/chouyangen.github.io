On 14 July 2025 I made table columns resizable by dragging, and ended the commit message with "(I LIKE IT !!)". Eleven months later an analysis document listed eleven bugs in the same widget, one of them "scroll once after loading an empty table and you divide by zero".

In this post I want to explain the table widget every section of ACA uses. The first half covers the version inside the main program in July 2025: why I drew it by hand and how I wrapped it; in June 2026 I tore it down and rewrote it, and the second half says why. How the rewritten widget itself is designed is in [Build only the cells on screen](post:col-itv-1-design), and is not repeated here.

A little background first. ACA is the Tkinter desktop tool I wrote in the lab in 2025 to map inconsistently written institution names onto standard names (authority control); one table of bibliographic data can hold tens of thousands of rows, and the user scrolls it, ticks columns and drags column widths. The 2025 version is my code; I handed the later analysis and rewrite to a coding agent, but what to analyse, where the rewrite's boundary lay and whether to accept the result were all my calls.

## The problem

Tkinter's `ttk.Treeview` can display a table, but two things I wanted it does not have: a checkbox in the column header (the user ticks which columns go into matching, the tick event in [the post on FSM plus event bus](post:col-aca-2-fsm-bus) is fired from here), and draggable column widths. Headers cannot hold widgets, which is the direct reason I decided to draw my own; as for how slow tens of thousands of rows would be in the built-in widget, I honestly did not measure it then.

I put the core idea into one line in the commit message of 11 July: "Try Build Virtual Render Treeview, Use 10 Object To Display 20 Items". Only `visible_rows` (default 10) times the column count of `tk.Label` are created; scrolling rebuilds no widget, it changes one `start_index` and writes `df.iloc[start_index : start_index + visible_rows]` back into that fixed batch of labels. Tens of thousands of rows, a few dozen widgets, always. I still think that idea is right today, and it survived the rewrite untouched.

## What was mine to decide

| Option | Cost |
|:--|:--|
| `ttk.Treeview` with an add-on checkbox row | Built in, nothing to draw; the header problem needs a workaround |
| Draw a virtual-scrolling table, stack features as mixins (small pieces of behaviour mixed into a class by multiple inheritance) | Least code, quickest to see working; every layer has to know how the others lay out the grid |
| Draw it, add features by composition (the table holds a set of plugins) | The cost comes first: the interface between plugin and widget has to be set |

In 2025 I took the second. Honestly, I did not seriously compare them then, and the only reason I can give now is "least code, quickest to see working". Put side by side, it is mixins plus a linked list plus a wide interface (`df` handed out as a reference, business methods hung on the widget) against Facade plus composed plugins plus hooks; the former runs fastest with one user and features still growing, the latter pays back on every later change. In 2026 I switched to the third.

Some things were not my decision: the checkbox and column dragging were usage requirements; most of the 2026 rewrite's code was written by a coding agent, as was the eleven-bug analysis.

## What I did

### One: a pile of features in three days, three mixins stacked

[![Before-and-after diagram of the table widget: on the left the July 2025 version, VirtualSimpleTreeViewWithHeaderCheckbox stacking ExcelExportImportMixin, HeaderCheckboxMixin and the base VirtualSimpleTreeView by multiple inheritance, each of the three layers with its own _create_headers_and_rows and _apply_column_widths and inconsistent grid column offsets; the base holds the project-specific proj_specific_module_cg__update_data, and the df property returns the internal reference and prints every time; beside it the DoublyLinkedList managing column order, calling gc.collect on every operation. On the right the June 2026 version, InfinityTable as a Facade composing TableDataModel, VirtualTableView, HookRegistry and SelectionManager, with HeaderCheckboxPlugin and ExcelIOPlugin attached by composition and grid geometry computed once in the View; merging paired edit columns is the pure function merge_edit_paired_columns; the project keeps a compatibility shim preserving the old class names and call style. The arrow in the middle reads rewrite, twelve headless tests, extracted as a pip package.](assets/columns/aca/treeview-before-after.en.svg)](assets/columns/aca/treeview-before-after.en.svg)

In those three days I built: data as a DataFrame or a list, a Y scrollbar, mouse wheel, Shift plus wheel for X, head-to-tail wrap, endless looping, an adjustable row count, column resizing. Ten days later the header checkboxes and a select-all in the corner were added, the commit message saying "by using mixin pattern"; the next day I wrote a separate `DoublyLinkedList` to manage column order.

The left half of the diagram is 2025. The class ACA used is one line of inheritance:

```python
class VirtualSimpleTreeViewWithHeaderCheckbox(
    ExcelExportImportMixin,    # adds "export / load Excel" buttons
    HeaderCheckboxMixin,       # checkbox per header, select-all in the corner
    VirtualSimpleTreeView,     # base: the virtual-scrolling table
): ...
```

Three classes chain `__init__` and `_create_headers_and_rows` through cooperative `super()`. The base is 1,139 lines, the linked list 699. The outward interface I thought well encapsulated at the time: `set_data(df)` as the single entry for swapping data; `df` as a property; one callback for column ticks; `proj_specific_module_cg__update_data(concat_df, prefix="[EDIT] ")` to merge the paired columns returned by modules C/G back into the table.

### Two: the analysis a year later

On 18 June 2026 I asked a coding agent to analyse the widget from scratch, with the goal written in `exps/new_infinity_treeview/README.md`: "pull the infinite-scroll Treeview out of the project and rebuild it in a clean, empty project as a more usable, API-shaped standalone tool with callbacks/hooks." The conclusions are not flattering, but here they are as they stand.

The mixin stack was the main reason to rewrite: `_create_headers_and_rows`, `_apply_column_widths` and `_rebuild_rows` each exist in the base and in a mixin; the base puts data cells at grid column `col*2`, the checkbox mixin shifts to `col*2+2` because the select-all takes two cells, and the `_rebuild_rows` overridden in another file writes `col*2` again. Once the user changes "rows shown" and triggers a rebuild, data and headers are one column apart.

An empty table also breaks outright: `start_index % data_len` divides by zero. The rest are quality problems: the `df` property `print`s every time it is read; selection records the screen row, so after scrolling the highlight stays put while pointing at other data; every `set_data` rebuilds everything and wipes the column widths the user dragged; the export thread reads `self._df` directly and goes inconsistent if the data is swapped mid-way.

The linked list is redundant: pandas' `df.columns` is already ordered, and every operation ends by rebuilding with `df[cols]`, cancelling the O(1) insertion it claimed, then calls `gc.collect()`; the proxy class that held it was never instantiated, dead code. The only thing of value is the domain logic merging paired `[EDIT]` columns, and that is a second implementation of the widget's `proj_specific_*`.

### Three: the rewrite and the compatibility layer

The commit of 22 June, "add layered InfinityTable widget to replace mixin-based treeview", was extracted two days later into the standalone pip package [Python-Infinity-Treeview](https://github.com/ChouYangEn/Python-Infinity-Treeview), and ACA switched to the 0.2.0 wheel. The right half of the diagram is its shape: `InfinityTable` is a [Facade](post:col-dpa-3-structural) composing a data model, a render layer, a hook registry and selection management (selection records data-row indices); the checkbox row and Excel import/export became plugins attached with `plugins=[…]`, overriding no method; merging paired `[EDIT]` columns became a pure function. Details are in [Build only the cells on screen](post:col-itv-1-design).

The change on ACA's side is small: three imports now point at a 133-line compatibility shim (the fourth, the state machine's, needed no change at all because the shim sits in the original location) that inherits `InfinityTable` and keeps the old class names, the old parameter order and `proj_specific_module_cg__update_data` (now calling the pure function); the dead code holding the linked list was deleted from the main window. What stayed in ACA is the boundary of the extraction, and I drew it:

| What stayed | Why |
|:--|:--|
| The 133-line shim: two old class names, old parameter order, the old `.df`/`set_data` method names | Its docstring says "this layer is deliberately kept in the application's source tree, because it is the only project-specific glue" |
| One callback per column (`set_header_checkbox_callback`) | The wheel's plugin has a single `on_change`; ACA's FSM routes by column name |
| `proj_specific_module_cg__update_data` | The callers (modules C/G) still use the name; the next step is to move it into the main window and delete this layer |
| Four import sites, all pointing at the shim | The FSM one is the red reverse edge on the dependency graph in [the opening post](post:col-aca-1-why) |
| The old experiment `exps/unlimited_treeview/` | To be deleted once the new version is stable; still there at the last merge in October 2026 |

## How far it is verified

- The rewrite commit carries twelve headless unit tests: hook cancel, rewrite, pipeline and fail-safe; empty table; head-to-tail wrap; three selection modes; column-width retention; paired-column merge. At extraction the package had 15 tests.
- Data and headers one column apart (each layer computing its own offset) is structurally impossible in the composed version; the empty table and the selection drifting after a scroll are guarded by tests.
- The old callers change nothing: three imports redirected, one `isinstance` check untouched, the main window almost unchanged, which is the boundary from [the post on FSM plus event bus](post:col-aca-2-fsm-bus) paying off.
- The analysis was written by the agent, but every bug carries a file name, line number and trigger that check out against the code; the trigger for the one-column shift (changing the "rows shown" dropdown) is in the list too.
- How slow `ttk.Treeview` is at many rows I did not measure in 2025; I only measured it when writing [Build only the cells on screen](post:col-itv-1-design): a million rows take 7 seconds to build, nearly 700 MB extra, and 62 milliseconds per row scrolled; the hand-drawn version takes 0.04 seconds and 2.8 milliseconds.
- Still open: whether anyone outside ACA uses the package, I do not know; whether `.df` should return a copy or a reference, I have not decided yet.

## Costs and what is not done

- Building a few dozen labels and swapping data on scroll is still in place today; what broke was the wrapping. The number of mixins was not the problem; every layer overriding the same methods and computing its own grid offset was. By that test, the day I added the second mixin was the day to switch to composition.
- "Encapsulation" was something I did not achieve then: the `df` property returns the internal reference, and the linked list's docstring tells users "never store `.df` in a variable", pushing memory management onto the caller by documentation.
- Business logic in a generic widget; the name `proj_specific_` already admits it.
- Deleting the shim means first changing four callers and the FSM reverse edge, and that edge has stood since the first version.
- The hook contract (`None`/`False`/new value, pipeline, fail-safe) is one more set of rules to remember; three structural bugs fewer, a net reduction, but not free.
- Looking back, the analysis I had the agent do first was worth more than the rewrite itself: more than half of the eleven bugs I did not know before rewriting; without that list, the selection drift would most likely have been carried over as it was.

## Next

The four lines are told. The [last post](post:col-aca-6-retro) is one table: what each line chose then, why, the cost seen now, what I would do now, and what to keep.
