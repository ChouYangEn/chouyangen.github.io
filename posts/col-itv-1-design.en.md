Put a million rows into Tkinter's built-in `ttk.Treeview` and, in the environment I measured this time, it takes 7.15 seconds, uses almost 700 MB more memory, and then each one-row scroll takes 62 milliseconds. Hand the same data to Infinity Treeview and it is built in 0.04 seconds, scrolls a row in 2.8 milliseconds, and uses almost no extra memory.

The difference is not a clever algorithm. It is one decision: **build only as many cells as the screen can show**.

This is the first episode of the series, on how it is designed. The project is [Python-Infinity-Treeview](https://github.com/ChouYangEn/Python-Infinity-Treeview), a table widget for Tkinter. The public repo's first commit is on 2026-06-23; its only tag, `release_0.2.0`, came on 2026-06-29. Four commits in all, about 1,690 lines in `src/`, 15 tests. It was extracted from a large desktop application I built in my lab (the NTU Authority Control Analyzer): there it was a table tied into the main program, with features stacked by multiple inheritance. That version has no separate git history, and I have no evidence of its dates. The extraction commit carries an AI co-author line, and most of the code was implemented by an AI coding agent; the problem, the layering, the trade-offs and the acceptance are mine.

Whether I was "the first to do it" is the [next episode](post:col-itv-2-landscape). The answer is no, and that episode lists the prior work one by one.

## The problem: Treeview keeps every row as an item

`ttk.Treeview` is used by calling `insert()` once per row. Every row becomes an item inside Tk, with its own id, values and tags, and stays in memory from creation until the window closes. A few thousand rows go unnoticed; my desktop application browses DataFrames that start at a few hundred thousand rows, and that is where it shows.

These numbers were measured for this article. The environment is a virtual display (Xvfb) in a cloud container, Python 3.12, Tk 8.6, pandas 3.1.2; the table has 4 columns and shows 12 rows; "one-row scroll" is the average over 200 consecutive scrolls, each letting Tk actually redraw. Every number is a single run: read the order of magnitude, not the decimals.

| Rows | Widget | Build | One-row scroll | Extra memory |
|--:|:--|--:|--:|--:|
| 10k | `ttk.Treeview` | 0.07 s | 2.5 ms | 10 MB |
| 10k | Infinity Treeview | 0.05 s | 2.8 ms | 4 MB |
| 100k | `ttk.Treeview` | 0.64 s | 4.2 ms | 75 MB |
| 100k | Infinity Treeview | 0.05 s | 2.9 ms | 1 MB |
| 1M | `ttk.Treeview` | 7.15 s | 62.5 ms | 694 MB |
| 1M | Infinity Treeview | 0.04 s | 2.8 ms | 0 MB |

Treeview's cost grows with the row count; Infinity Treeview's does not. A note on the memory column: the DataFrame is already in memory before the table is built, and Infinity Treeview does not copy it, so its "extra" is close to zero; Treeview stores every row a second time inside Tk.

## Four ways to do it

| Approach | Example | Gains | Costs |
|:--|:--|:--|:--|
| Insert everything into a Treeview | built-in `ttk.Treeview` | native look, tree structure, keyboard handling all included | cost grows linearly with rows; the table above is the evidence |
| Paginate | ttkbootstrap's Tableview (`paginated=True`) | smallest change, still a Treeview underneath | users turn pages; selection and scrolling break across pages |
| Draw only the visible cells on a Canvas | tksheet, pandastable | rows and columns both virtualised; cell count independent of data size | text, borders, selection and hit-testing all drawn and computed by hand |
| A fixed number of Labels whose text changes on scroll | Infinity Treeview | every cell is a real Tk widget, with fonts, borders and click events for free; short code | columns are not virtualised; every scroll calls `config` once per cell |

Infinity Treeview takes the fourth. That path already existed in the old widget: code comments keep the old version's fixes to the scrolling window (division by zero on an empty table, wheel events leaking out), and the extraction mainly changed how it is extended, carrying the screen layer over. Its gain is that a cell is a widget, so clicks, colours and fonts need no coordinate maths. The cost is in the last column, and the measurements below show that it really does hurt.

## The virtual window: scrolling changes one integer

[![Virtual window diagram: on the left a DataFrame of N rows, of which the slice starting at start_index and visible_rows long is the current window; on the right the grid of Labels built once when the table opens and never grown, visible_rows rows by the number of data columns. Scrolling only adds or subtracts one from start_index, then refresh writes the window's values into the matching Labels. infinity_scroll takes start_index modulo N, and head_tail_connect makes slot i show row start plus i modulo N.](assets/columns/infinity-treeview/virtual-window.en.svg)](assets/columns/infinity-treeview/virtual-window.en.svg)

The whole table's state is a single `start_index`. When the table opens, `visible_rows × columns` `Label`s are built; afterwards one wheel notch down is `start_index + 1`, and `refresh()` writes the values of `df.iloc[start_index + i]` into the Labels of row i. The number of widgets has nothing to do with how many rows the data has.


The idea "the number of widgets is fixed" was first written down in the progress deck of 2025-07-08, three days before the first commit. That page used the built-in `ttk.Treeview` as the contrast: the built-in "100% copy, a waste of RAM", the new one "copy 10 to 100 only, no matter how big the original data is"; it also listed four things the built-in lacks: column widths draggable on the header, `df` and list-of-lists both accepted directly, and three hooks, `pre_init`, `post_init`, `override_destroy`. The commit of 07-11, "Try Build Virtual Render Treeview, Use 10 Object To Display 20 Items", was the first experiment: ten `Label` objects showing twenty records, with scrolling swapping the content and not the objects. Those three hook names are gone now, but they are the ancestor of the `before_*` / `after_*` pipeline below: then there were three fixed points, before build, after build, on destroy; now every action has a pair.

The scrollbar is wired by hand too. A Tk scrollbar only knows "what fraction of the whole is in view", so dragging it to 0.37 becomes `int(0.37 × N)` as the new `start_index`, and after every scroll `start_index / N` puts the thumb back in the right place.

The "Infinity" in the name means two things. The first is no limit on rows. The second is **circular scrolling**: with `infinity_scroll` on, scrolling past the last row returns to row 0; add `head_tail_connect` and, when the window crosses the end, the top of the screen shows the last rows and the bottom continues with row 0. The same record can then appear twice on screen, so an index column can be shown on the left (`show_index=True`) to see at a glance which two rows are the same record.

All the window maths lives in `TableDataModel`, which contains nothing from Tk, so it can be tested without opening a window: no division by zero on an empty table, blank padding rows when the end is short, modulo in circular mode, each with a test.

## Ask once before acting: the hook pipeline

[![Hook pipeline diagram: an action such as set_data first hands its primary value to three before-event callbacks in turn. Returning None means no change and the value passes on; returning a new value rewrites it and the next callback gets the new value; returning False or CANCEL cancels, so the remaining callbacks do not run, the action does not happen, set_data returns False and the view is unchanged; an exception is logged and skipped by default and re-raised in strict mode. Only when all pass does the action run, then emit notifies the after-event callbacks, which can only observe. There are 8 interceptable and 7 notify events, and an event can have many callbacks.](assets/columns/infinity-treeview/hook-pipeline.en.svg)](assets/columns/infinity-treeview/hook-pipeline.en.svg)

Once it became a component, the most common question was: "I want to check the data before it is replaced. Where do I change that?" In the old version the answer was to subclass the table and override a method. In the new one, you register a hook and the widget's source stays untouched.

There is one set of rules, the same for every action that can be intercepted:

- `before_*` events call each callback in turn through `pipe()`. Returning `None` means "not my business" and the value passes unchanged to the next one; returning a new value means "rewrite", and the next callback receives the new value; returning `False` or `CANCEL` means "cancel": the remaining callbacks do not run and the action does not happen.
- `after_*` events notify through `emit()`; return values are ignored and nothing can be cancelled.
- If a callback raises, by default the error is logged and treated as if it had returned nothing; pass `strict_hooks=True` when building the table to re-raise instead, which helps during development.

```python
def validate(new_df, old_df):
    if "id" not in new_df.columns:
        return False                   # cancel this data swap
    return new_df.drop_duplicates()    # or rewrite, then apply

table.on(Events.BEFORE_SET_DATA, validate)
```

Eight events can be intercepted: replacing the data, redrawing, scrolling, selecting a row, resizing a column, ticking a column checkbox, exporting and importing. Seven are notifications. An event can carry many callbacks, chained in registration order; `once()` runs one a single time and `off()` removes it.

## Plugins by composition, not inheritance

The old version stacked features as mixins: one for the checkboxes, one for export, each overriding the method that builds the table. The trouble was that every mixin computed the grid coordinates itself; add a row of checkboxes and the header moved down one row, another mixin did not know, and the layout slipped.

The new version computes the grid coordinates in exactly one place, the renderer: the offset g is 2 when the index column is shown and 0 otherwise; column c's content goes in grid column `g + 2c`, and the column-resize handle sits next to it in `g + 2c + 1`. A plugin only implements `attach(table)`, where it registers hooks and adds buttons to the toolbar.

A plugin that wants an extra band above the header (a checkbox per column, say) implements `HeaderDecorator`: it first declares with `row_count()` how many rows it needs and the renderer pushes the header down; when cells are built, the renderer hands the plugin the function that maps column c to its grid column. The plugin never computes a coordinate itself, so several of them cannot trample each other.

## Data access: pandas' two kinds of index

The core is read-only over the data: the screen only reads with `iloc`, export snapshots a `.copy()` first, and nothing ever writes back into the DataFrame you passed in.

A DataFrame has two ways to find a row, and the table offers both:

- `get_row(label)` goes through `.loc`, by your own index label; `get_row_at(i)` goes through `.iloc`, by position.
- The index column on the left switches between "label" and "position" with a repaint, no rebuild.
- `get_selected_rows()` returns a DataFrame directly.

Selection records **which data row**, not which screen slot, so if you select row 5,000 and scroll on, it stays selected, and it is still there when you scroll back. There are three modes: single, multi (a click toggles) and range.

## The evidence, and where it stops

- The tables above were measured for this article, with the method stated above them. The measurement scripts are not in the repo.
- There are 15 tests. Fourteen need no window (hook rewrite, cancel, chaining and exception handling, window maths, the three selection modes, column widths kept, and so on); one builds a real table and checks the index column. I ran them under a virtual display and all 15 pass.
- Comments in the code keep the numbers of problems fixed in the old version: division by zero on an empty table (B5), user-dragged column widths wiped on every data swap (B9), wheel events leaking to the parent window (B10), the export thread reading data that was being replaced (B11). The original records of those problems are not in this repo.

I measured columns separately, and the result is not flattering. 20,000 rows, 12 on screen:

| Columns | Infinity Treeview widgets | One-row scroll | tksheet widgets | One-row scroll |
|--:|--:|--:|--:|--:|
| 10 | 154 | 5.9 ms | 46 | 3.4 ms |
| 50 | 714 | 24.6 ms | 46 | 4.4 ms |
| 200 | 2,814 | 113 ms | 46 | 4.2 ms |

Rows are virtualised; columns are not. Every column gets its own stack of `Label`s, and each scroll calls `config` once per cell, so the cost is proportional to the number of columns. Under a few dozen columns you will not notice; at two hundred it visibly stutters. tksheet, which draws on a Canvas, draws only the visible part in both directions, so more columns do not slow it down.

## What broke, and what is not there

- Not done: cell editing, sorting, filtering, keyboard navigation, copy and paste, search, column virtualisation. The number of rows on screen is picked from a toolbar drop-down (5, 10, 20, 30) and does not follow the window height.
- Range selection is two clicks, start then end, not the usual Shift-click.
- `False` is reserved for "cancel", so a before hook cannot rewrite a value to `False`.
- Event naming is inconsistent: `on_row_select` can be intercepted, while `on_select_all` only notifies; the names do not tell you which.
- It is called a Treeview, but it has no tree. The name comes from what it replaced, not what it does.
- The README says `pip install infinity-treeview`, but it has not been published to PyPI; for now it installs from source.

## What a senior engineer would ask

**Why Labels rather than drawing text on a Canvas?**
It is carried over from the old widget, clicks and appearance come for free, and the extraction did not rewrite that layer. The cost is the column table above. If I rebuilt it, I would draw on a Canvas, if only to virtualise columns too.

**Is the selection still right after the data is replaced?**
Not necessarily. A data swap only drops selections beyond the new row count. If the new DataFrame has the same number of rows in a different order, the selection stays at the same positions but points at different records. Nothing in the code guards against this, and no test covers it.

**Swallowing exceptions by default: doesn't that hide bugs?**
It does. By default it prints one line and carries on, because one broken hook should not stop the whole table from drawing. During development you should turn on `strict_hooks=True`. That is a trade-off, not a guarantee.

**Is export on a background thread safe?**
The data is copied on the main thread before the background thread gets it, so it cannot read data that is being replaced. The background thread updates the progress bar by calling `top.after(...)` to schedule work back on the main thread; whether Tkinter allows calling `after` from another thread depends on how Tcl was built, and I have not verified it across platforms.

**Can it really scroll ten million rows?**
I measured a million. The window maths does not depend on the row count, and the scrollbar mapping is one multiplication, so I expect more rows to behave the same; but I have not measured ten million, and that sentence is an assumption. The bottleneck would appear first in the memory the DataFrame itself takes, not in the table.

## Next

I used to think "a table in Tkinter that scrolls without limit" was something nobody had built. Looking it up, the earliest prior work dates from 1997, and the strongest competitor came seven years before mine. The [next episode](post:col-itv-2-landscape) lists them one by one and checks, point by point, which parts of my original claim hold up.
