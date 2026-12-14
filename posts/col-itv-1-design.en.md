Tkinter's built-in `ttk.Treeview` keeps one item per row. Loading a million rows took 7 seconds in my measurement, used almost 700 MB more memory, and every scroll step afterwards cost 62 ms. The same data in Infinity Treeview: 0.04 s to build, 2.8 ms per scroll step, and almost no extra memory.

The whole difference is one decision: **build only as many cells as the screen shows.** This post is about where that decision came from, the three things I changed, what was verified and what was not.

Background first. In the lab I built a desktop tool whose job is to map hundreds of thousands of inconsistently written institution names onto standard ones. The data is a pandas DataFrame, and the people using it scroll, select rows and tick columns in a table. The table used to be bound into the main program and extended by stacking mixins. In June 2026 I extracted it into a standalone package, [Python-Infinity-Treeview](https://github.com/ChouYangEn/Python-Infinity-Treeview): 4 commits, about 1,690 lines under `src/`, 15 tests, tagged `release_0.2.0` on June 29. Most of the code in the extracted version was written by an AI coding agent; what to solve, how to layer it and how to accept it were mine.

## The problem

Every `insert()` into `ttk.Treeview` leaves another copy of that row inside Tk, from build until close. A few thousand rows are harmless; once a DataFrame of hundreds of thousands of rows arrives, build time, memory and scroll latency all grow together.

| Rows | `ttk.Treeview` build / one scroll step / extra memory | Infinity Treeview build / one scroll step / extra memory |
|--:|:--|:--|
| 10 k | 0.07 s / 2.5 ms / 10 MB | 0.05 s / 2.8 ms / 4 MB |
| 100 k | 0.64 s / 4.2 ms / 75 MB | 0.05 s / 2.9 ms / 1 MB |
| 1 M | 7.15 s / 62.5 ms / 694 MB | 0.04 s / 2.8 ms / 0 MB |

Method: a virtual display (Xvfb) in a cloud container, Python 3.12, Tk 8.6, 4 columns, 12 visible rows; "one scroll step" is the mean of 200 consecutive steps. Each cell ran once, so read orders of magnitude. The near-zero extra memory is because the DataFrame is already in memory and Infinity Treeview never copies it.

## What was mine to decide

Four roads were available:

| Approach | Example | Cost |
|:--|:--|:--|
| Insert everything into Treeview | the built-in | cost grows linearly with rows |
| Pagination | ttkbootstrap's Tableview | the user pages; selection and scrolling break across pages |
| Draw only visible cells on a Canvas | tksheet, pandastable | text, borders, selection and hit-testing all computed by hand |
| A fixed number of Labels, retexted on scroll | Infinity Treeview | columns are not virtualised; every scroll calls `config` on every cell |

I took the fourth. Each cell is a real Tk widget, so clicks, fonts and borders come for free and the code stays short. The cost is that the column direction saves nothing, and I measure that below.

"A fixed number of Labels, retexted" was not new this time. The old widget already drew that way; the first experiment in July 2025 was "ten Labels showing twenty items". What I changed in the extraction were three things: the window arithmetic moved into a class that never touches Tk, extension moved from inheritance to hooks, and plugins stopped computing grid coordinates themselves. The drawing layer was kept.

## What I did

### One: scrolling changes a single integer

[![Virtual window diagram: on the left, a DataFrame of N rows, of which a window of visible_rows rows starting at start_index is current; on the right, the Label grid built once when the table opens and never resized, visible_rows rows by the data's column count. Scrolling adds or subtracts one from start_index and calls refresh to write the window's values into the matching Labels. infinity_scroll wraps start_index modulo N; head_tail_connect makes cell i show row (start + i) mod N.](assets/columns/infinity-treeview/virtual-window.en.svg)](assets/columns/infinity-treeview/virtual-window.en.svg)

The table's whole state is one `start_index`. Opening the table builds `visible_rows × columns` Labels; one wheel step down is `start_index + 1`, then `refresh()` writes `df.iloc[start_index + i]` into row i. The widget count has nothing to do with the row count.

The scrollbar has to be wired by hand: Tk's scrollbar only knows "what fraction of the whole am I at", so dragging to 0.37 becomes `int(0.37 × N)` as the new `start_index`, and after each scroll `start_index / N` puts the thumb back. The other meaning of Infinity is circular: with `infinity_scroll` on, scrolling past the end returns to row 0; with `head_tail_connect` on, a window crossing the end shows the last rows on top and row 0 below. The same row can then appear twice, so an index column can be switched on to tell them apart.

All of this arithmetic lives in `TableDataModel`, which contains no Tk, so it is tested without opening a window: an empty table does not divide by zero, a short tail is padded with blank rows, the circular case takes the modulus.

### Two: ask once before acting

[![Hook pipeline diagram: an action such as set_data hands its main value in turn to the three callbacks of the before event. Returning None means do not intervene, the value passes on unchanged; returning a new value rewrites it and the next callback receives the new value; returning False or CANCEL cancels, the remaining callbacks do not run, the action does not happen, set_data returns False and the display is unchanged; a callback that raises is logged and skipped by default, or re-raised in strict mode. Only when all pass does the action run, after which emit notifies the after-event callbacks, which can only observe. 8 interceptable events, 7 notification events; one event may carry several callbacks.](assets/columns/infinity-treeview/hook-pipeline.en.svg)](assets/columns/infinity-treeview/hook-pipeline.en.svg)

The most common question was "I want to check the data before it is swapped in; where do I change that?" The old answer was to subclass the table and override a method; the new one is to attach a hook, with the widget's source untouched.

One rule covers everything: `before_*` events run their callbacks in order through `pipe()`; returning `None` means stay out, a new value means rewrite, `False` or `CANCEL` means cancel, and the rest do not run and the action does not happen. `after_*` events use `emit()` and cannot cancel. A callback that raises is logged and skipped by default; `strict_hooks=True` at construction re-raises, for development. Eight events can be intercepted (set data, redraw, scroll, select row, resize column, tick column, export, import); seven are notifications.

```python
def validate(new_df, old_df):
    if "id" not in new_df.columns:
        return False                   # cancel this data swap
    return new_df.drop_duplicates()    # or rewrite, then apply

table.on(Events.BEFORE_SET_DATA, validate)
```

### Three: plugins do no coordinate arithmetic

In the old version the checkbox row and the exporter were each a mixin overriding the table-building method, and each computed grid coordinates on its own. Adding a checkbox row pushed the header down a row, the other mixin did not know, and the layout went out of line.

Now coordinates are computed once, in the render layer: the offset g is 2 with an index column and 0 without; column c sits in grid column `g + 2c`, and `g + 2c + 1` next to it is the resize handle. A plugin implements only `attach(table)`, where it registers hooks and adds toolbar buttons; one that needs space above the header implements `HeaderDecorator`, declares how many rows with `row_count()`, and the render layer pushes the header down and hands it the "which grid column does data column c map to" function. Plugins never compute coordinates, so several can be stacked without colliding.

Data access, in passing: the core is read-only throughout, the display reads with `iloc`, export takes a `.copy()` first; `get_row(label)` goes through `.loc`, `get_row_at(i)` through `.iloc`; selection records the data row, not the screen cell, so it survives scrolling away and back.

## How far it is verified

- The tables above were measured while writing this post, once each, for orders of magnitude; the script is not in the repo.
- 15 tests, 14 without a window (hook rewrite, cancel, chaining, exception handling; window arithmetic; three selection modes; column-width retention), 1 that builds a real table and checks the index column. All pass under the virtual display.
- Four problems fixed in the old version keep their numbers in code comments: empty-table division by zero, data swap wiping user column widths, wheel events leaking to the parent window, the export thread reading data mid-swap. The original records are not in this repo.
- Columns are not virtualised, and it shows. 20 k rows, 12 visible:

| Columns | Infinity Treeview widgets / one scroll step | tksheet widgets / one scroll step |
|--:|:--|:--|
| 10 | 154 / 5.9 ms | 46 / 3.4 ms |
| 50 | 714 / 24.6 ms | 46 / 4.4 ms |
| 200 | 2,814 / 113 ms | 46 / 4.2 ms |

- Three things not verified: ten million rows (the window arithmetic is independent of row count, so I expect the same, but I did not measure it; the bottleneck will be the DataFrame itself); whether selection still points at the right rows after a data swap (same row count, different order points at other rows, with no guard and no test); whether calling `after()` from the background export thread to update the progress bar is safe on every platform.

## Costs and what is not done

- Not done: cell editing, sorting, filtering, keyboard navigation, copy and paste, search, column virtualisation. Visible row count is picked from a dropdown (5, 10, 20, 30), not tied to window height.
- Range selection is "click start, click end", not Shift-click.
- `False` is reserved for cancel, so a before hook cannot rewrite a value to `False`.
- Event naming is inconsistent: `on_row_select` can intercept, `on_select_all` only notifies, and the names do not say which.
- It is called Treeview but has no tree; the name comes from what it replaced.
- The README says `pip install infinity-treeview`, but it is not on PyPI; install from source.
- If I did it again I would draw on a Canvas, so that columns could be virtualised too.

## Next

I assumed "a table that scrolls endlessly in Tkinter" had not been done. It had: the earliest predecessor dates from 1997 and the strongest rival is seven years older than mine. The [next post](post:col-itv-2-landscape) lists them and checks, item by item, which of my original claims hold.
