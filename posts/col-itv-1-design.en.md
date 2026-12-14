To scroll a table of a few hundred thousand rows in a desktop program, the obvious approach is to put every row into the table widget, and that is what `ttk.Treeview` in Tkinter (Python's built-in GUI toolkit) does. Loading a million rows took 7 seconds in my measurement, used almost 700 MB more memory, and every scroll step afterwards cost 62 ms. Yet the screen only ever shows a dozen or so rows.

The idea of a virtual table: build only as many cells as the screen shows, and on scroll fill new data into the same cells. Infinity Treeview is the table widget I built on that idea; the same data takes 0.04 s to build, 2.8 ms per scroll step, and almost no extra memory. This post is about how it is designed, the three things I changed when extracting it into a package, and how far it is verified. These numbers compare only against the built-in Treeview; the comparison with similar packages is in the next post, and it is less flattering.

Background first. ACA is a Tkinter desktop tool I wrote in the lab to map hundreds of thousands of inconsistently written institution names onto standard ones; the data is a pandas DataFrame (the usual tabular data structure in Python), and users scroll and tick columns in a table. I wrote the first version of this table for ACA in July 2025, with no AI involved; the date at the top of this post is the day of the first experiment, "ten Labels showing twenty items". In June 2026 I rewrote it and extracted it into a standalone package, [Python-Infinity-Treeview](https://github.com/ChouYangEn/Python-Infinity-Treeview): 4 commits, about 1,690 lines under `src/`, 15 tests, and everything below describes that version. Most of its code was written by an AI coding agent; what to solve, how to layer it, what stays in the core and how to accept it were mine.

## The problem

Every `insert()` into `ttk.Treeview` stores another copy of that row inside Tk. A few thousand rows are harmless; once hundreds of thousands arrive, build time, memory and scroll latency all grow together.

| Rows | `ttk.Treeview` build / one scroll step / extra memory | Infinity Treeview build / one scroll step / extra memory |
|--:|:--|:--|
| 10 k | 0.07 s / 2.5 ms / 10 MB | 0.05 s / 2.8 ms / 4 MB |
| 100 k | 0.64 s / 4.2 ms / 75 MB | 0.05 s / 2.9 ms / 1 MB |
| 1 M | 7.15 s / 62.5 ms / 694 MB | 0.04 s / 2.8 ms / 0 MB |

At ten thousand rows the built-in Treeview still scrolls faster; the gap opens from a hundred thousand. Method: a virtual display (Xvfb) in a cloud container, 4 columns, 12 visible rows; one scroll step is the mean of 200 consecutive steps, each cell ran once, so read orders of magnitude. Memory stays near zero because the DataFrame is already in memory and is never copied.

## What was mine to decide

These four roads are laid out in hindsight; when I wrote the first version I kept no record of comparing them.

| Approach | Example | Cost |
|:--|:--|:--|
| Insert everything into Treeview | the built-in | cost grows linearly with rows |
| Pagination | ttkbootstrap's Tableview | the user pages; selection and scrolling break across pages |
| Draw only visible cells on a Canvas | tksheet, pandastable | text, borders, selection and hit-testing all computed by hand |
| A fixed number of Labels, retexted on scroll | Infinity Treeview | columns are not virtualised; every scroll calls `config` on every cell |

The first version took the fourth, and that was my choice. I did not use the built-in Treeview because its column headings cannot hold a checkbox, and ACA needs people to tick, in the heading, which columns go into matching; for Labels over a Canvas, the reason I can give now is that each cell is a real Tk widget, so clicks, fonts and borders come for free and the code stays short. The cost is that the column direction saves nothing.

When I extracted the package the drawing stayed; the scope was to separate the widget from ACA and replace how it is extended, and ACA only pointed its imports at a compatibility layer. I changed three things: the window arithmetic moved into a class that never touches Tk, extension moved from inheritance to hooks, and plugins stopped computing grid coordinates themselves. I also set the rule that the core holds no knowledge of ACA: the old base class had an ACA-specific method merging cleaned paired columns back into the table, and I turned it into a pure function that ACA calls itself. Starting from scratch, I would draw on a Canvas, so that columns could be virtualised too.

## What I did

### One: scrolling changes a single integer

[![Virtual window diagram: on the left, a DataFrame of N rows, of which a window of visible_rows rows starting at start_index is current; on the right, the Label grid built once when the table opens and never resized, visible_rows rows by the data's column count. Scrolling adds or subtracts one from start_index and calls refresh to write the window's values into the matching Labels. infinity_scroll wraps start_index modulo N; head_tail_connect makes cell i show row (start + i) mod N.](assets/columns/infinity-treeview/virtual-window.en.svg)](assets/columns/infinity-treeview/virtual-window.en.svg)

The table's whole state is one `start_index`. Opening the table builds `visible_rows × columns` Labels; one wheel step down is `start_index + 1`, then `refresh()` writes `df.iloc[start_index + i]` into row i. The widget count has nothing to do with the row count.

The scrollbar has to be wired by hand: Tk's scrollbar only knows "what fraction of the whole", so dragging to 0.37 becomes `int(0.37 × N)` as `start_index`. The other meaning of Infinity is circular: with `infinity_scroll` on, scrolling past the end returns to row 0; with `head_tail_connect` on, a window crossing the end shows the last rows on top and row 0 below. The same row can then appear twice; switch on the index column to tell them apart.

All of this arithmetic lives in `TableDataModel`, which never touches Tk, so the empty table, the blank-row padding at the tail and the circular modulus are tested without a window.

### Two: ask once before acting

[![Hook pipeline diagram: an action such as set_data hands its main value in turn to the three callbacks of the before event. Returning None means do not intervene, the value passes on unchanged; returning a new value rewrites it and the next callback receives the new value; returning False or CANCEL cancels, the remaining callbacks do not run, the action does not happen, set_data returns False and the display is unchanged; a callback that raises is logged and skipped by default, or re-raised in strict mode. Only when all pass does the action run, after which emit notifies the after-event callbacks, which can only observe. 8 interceptable events, 7 notification events; one event may carry several callbacks.](assets/columns/infinity-treeview/hook-pipeline.en.svg)](assets/columns/infinity-treeview/hook-pipeline.en.svg)

A typical need is "check the data before it is swapped in". The old answer was to subclass the table and override a method; the new one is to attach a hook (a function called before or after an action), with the widget's source untouched.

One rule covers everything: `before_*` events run their callbacks in order through `pipe()`; returning `None` means stay out, a new value means rewrite, `False` or `CANCEL` means cancel, and the rest do not run and the action does not happen. `after_*` events use `emit()` and cannot cancel. A callback that raises is logged and skipped by default; during development, `strict_hooks=True` re-raises. Set data, redraw, scroll, select row, resize column, tick column, export and import, these 8 actions can all be intercepted.

```python
def validate(new_df, old_df):
    if "id" not in new_df.columns:
        return False                   # cancel this data swap
    return new_df.drop_duplicates()    # or rewrite, then apply

table.on(Events.BEFORE_SET_DATA, validate)
```

### Three: plugins do no coordinate arithmetic

In the old version the checkbox row and the exporter were each a mixin (a feature class stacked on by multiple inheritance), and each computed grid coordinates on its own. The checkbox layer shifted the data two grid columns right for a select-all box in the corner, another file's rebuild used the unshifted positions, and as soon as a user changed "rows shown" the data sat one column off from its heading.

Now coordinates are computed once, in the render layer. Each column takes two grid cells, one for the text and one next to it for the resize handle; with an index column the whole row shifts right. A plugin implements only `attach(table)`, where it registers hooks and adds buttons; one that needs space above the header declares how many rows, and the render layer pushes the header down and hands it the "which grid cell holds data column c" function. Plugins compute no coordinates, so several can be stacked without colliding.

The core is read-only throughout; selection records the data row, not the screen cell, so it survives scrolling away and back.

## How far it is verified

- The table under "The problem" was measured while writing this post; the script is not in the repo.
- 15 tests, 14 without a window (hooks, window arithmetic, three selection modes, column-width retention), 1 that builds a real table. All pass under the virtual display.
- Four problems fixed in the old version keep their numbers in code comments: empty-table division by zero, data swap wiping user column widths, wheel events leaking to the parent window, the export thread reading data mid-swap.
- Columns are not virtualised, and it shows. 20 k rows, 12 visible; every extra column adds 14 widgets:

| Columns | Infinity Treeview widgets / one scroll step | tksheet widgets / one scroll step |
|--:|:--|:--|
| 10 | 154 / 5.9 ms | 46 / 3.4 ms |
| 50 | 714 / 24.6 ms | 46 / 4.4 ms |
| 200 | 2,814 / 113 ms | 46 / 4.2 ms |

- Three things not verified: ten million rows (expected the same, not measured); whether selection still points at the right rows after a data swap (same row count, different order points at other rows, with no guard and no test); whether calling `after()` from the background export thread to update the progress bar is safe on every platform.

## Costs and what is not done

- Not done: cell editing, sorting, filtering, keyboard navigation, copy and paste, search, column virtualisation. Visible row count is picked from a dropdown (5, 10, 20, 30), not tied to window height.
- `False` is reserved for cancel, so a before hook cannot rewrite a value to `False`.
- Event naming is inconsistent: `on_row_select` can intercept, `on_select_all` only notifies, and the names do not say which.
- The README says `pip install infinity-treeview`, but it is not on PyPI; install from source.

## Next

I assumed "a table that scrolls endlessly in Tkinter" had not been done. It had: the earliest predecessor dates from 1997, and the strongest rival is seven years older than mine. The [next post](post:col-itv-2-landscape) lists them and checks, item by item, which of my original claims hold.
