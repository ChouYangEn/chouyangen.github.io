To scroll a table of a few hundred thousand rows in a desktop program, the obvious approach is to put every row into the table widget, and that is what `ttk.Treeview` in Tkinter (Python's built-in GUI toolkit) does.

Loading a million rows took 7 seconds in my measurement, used almost 700 MB more memory, and every scroll step afterwards cost 62 ms. Yet the screen only ever shows a dozen or so rows.

My approach: build only as many cells as the screen shows, and on scroll fill new data into the same cells. This is called virtual scrolling (some call it virtualisation): however much data there is, the number of cells built stays the same.

Infinity Treeview is the table widget I built on that idea; the same data takes 0.04 s to build, 2.8 ms per scroll step, and almost no extra memory.

This post covers how it is designed, the three things I changed when extracting it into a package, and how far it is verified. These numbers are against the built-in Treeview; the comparison with similar packages is in the next post, and it is less flattering there.

ACA is a Tkinter desktop tool I wrote in the lab to map hundreds of thousands of inconsistently written institution names onto standard ones. The data is a pandas DataFrame (the usual tabular data structure in Python), and users scroll and tick columns in a table.

I wrote the first version of this table for ACA in July 2025. Before 2026 I did not use vibe coding (letting AI write the code); I did the research and made the decisions myself.

In June 2026 I rewrote it and extracted it into a standalone package, [Python-Infinity-Treeview](https://github.com/ChouYangEn/Python-Infinity-Treeview), and everything below describes that version.

Most of this version's code was written by an AI coding agent: I stated what to solve and which architecture to use, the agent proposed, and I set the boundaries, such as "the core holds none of ACA's logic" and "no change to how it draws when extracting the package", both of which come up below.

## The problem

Every `insert()` into `ttk.Treeview` stores another copy of that row inside Tk. A few thousand rows are harmless; once hundreds of thousands arrive, build time, memory and scroll latency all grow together.

| Rows | `ttk.Treeview` build / one scroll step / extra memory | Infinity Treeview build / one scroll step / extra memory |
|--:|:--|:--|
| 10 k | 0.07 s / 2.5 ms / 10 MB | 0.05 s / 2.8 ms / 4 MB |
| 100 k | 0.64 s / 4.2 ms / 75 MB | 0.05 s / 2.9 ms / 1 MB |
| 1 M | 7.15 s / 62.5 ms / 694 MB | 0.04 s / 2.8 ms / 0 MB |

At ten thousand rows the built-in Treeview still scrolls faster; the gap opens from a hundred thousand.

I measured this table while writing the post, in a cloud container using a screenless simulated display (Xvfb): 4 columns, 12 visible rows, one scroll step being the mean of 200 consecutive steps, each case run once, so read it for orders of magnitude; the measuring script is not in the package.

Memory barely grows because the DataFrame is already in memory and the table makes no copy.

## Looking back at this design's trade-offs

Looking back at this design, it can be laid out as the four roads below.

| Approach | Example | Cost |
|:--|:--|:--|
| Insert everything into Treeview | the built-in | cost grows linearly with rows |
| Pagination | ttkbootstrap's Tableview | the user pages; selection and scrolling break across pages |
| Draw only visible cells on a Canvas | tksheet, pandastable | text, borders, selection and hit-testing all computed by hand |
| A fixed number of Labels, retexted on scroll | Infinity Treeview | only rows get virtual scrolling, columns do not; every scroll calls `config` on every cell |

This table is laid out now, looking back: at the time I only compared the built-in Treeview with building my own; the paging and Canvas roads were added later, when I looked into similar packages.

The first version took the fourth, and that was my choice. I did not use the built-in Treeview because its column headings cannot hold a checkbox, and ACA needs people to tick, in the heading, which columns go into matching.

For cells I used `Label` (Tk's simplest text widget), so each cell is a real Tk widget: clicks, fonts and borders come for free and the code stays short. The cost is that the column direction saves nothing: however many columns the data has, each row builds that many cells.

The checkboxes carry the design I care about most: since the first version in 2025, they could take a callback written by the user. When someone ticks or unticks a column, the table only hands "which column, ticked or not" to that function, and what happens next is up to whoever uses it.

ACA uses it to turn a tick into an event; the main window receives it, checks that columns are ticked in both tables, and only then enables the matching button. The table never has to know the main window; the two are joined only by events. When I extracted the package, this idea grew into the hooks described below.

When I extracted the package, the drawing stayed: in early July I was starting on a research data platform and had no time to rewrite it, so I did just two things: separate the widget from ACA and replace how it is extended, with ACA only pointing its imports at a compatibility layer.

I changed three things: the scrolling arithmetic moved into a class that never touches Tk, extension moved from inheritance to hooks, and plugins stopped computing cell positions themselves.

I also set one rule: the core holds none of ACA's logic. The old base class had an ACA-specific method merging cleaned paired columns back into the table; I had it turned into a pure function (one that depends on no table state and just maps input to output), which ACA calls itself.

Starting from scratch, I would draw on a Canvas instead, so that columns too build only the cells in view.

## What I did

### One: scrolling changes a single integer

[![Virtual window diagram: on the left, a DataFrame of N rows, of which a window of visible_rows rows starting at start_index is current; on the right, the Label grid built once when the table opens and never resized, visible_rows rows by the data's column count. Scrolling adds or subtracts one from start_index and calls refresh to write the window's values into the matching Labels. infinity_scroll wraps start_index modulo N; head_tail_connect makes cell i show row (start + i) mod N.](assets/columns/infinity-treeview/virtual-window.en.svg)](assets/columns/infinity-treeview/virtual-window.en.svg)

The table's whole state is one `start_index`, meaning "which data row is at the top of the screen".

Opening the table builds `visible_rows × columns` Labels; one wheel step down is `start_index + 1`, then `refresh()` writes `df.iloc[start_index + i]` into row i. The number of cells has nothing to do with the number of rows.

The scrollbar has to be wired by hand: Tk's scrollbar only knows "what fraction of the whole", so dragging to 0.37 becomes `int(0.37 × N)` as `start_index`.

The other meaning of Infinity is circular: with `infinity_scroll` on, scrolling past the end returns to row 0; with `head_tail_connect` on, when the screen crosses the end of the data, the top half shows the last rows and the bottom half continues from row 0. The same row may then appear twice; switch on the index column to tell them apart.

All of this arithmetic lives in `TableDataModel`, which never touches Tk, so the empty table, the blank-row padding at the tail and the circular modulus are all tested without a window.

### Two: ask once before acting

[![Hook pipeline diagram: an action such as set_data hands its main value in turn to the three callbacks of the before event. Returning None means do not intervene, the value passes on unchanged; returning a new value rewrites it and the next callback receives the new value; returning False or CANCEL cancels, the remaining callbacks do not run, the action does not happen, set_data returns False and the display is unchanged; a callback that raises is logged and skipped by default, or re-raised in strict mode. Only when all pass does the action run, after which emit notifies the after-event callbacks, which can only observe. 8 interceptable events, 7 notification events; one event may carry several callbacks.](assets/columns/infinity-treeview/hook-pipeline.en.svg)](assets/columns/infinity-treeview/hook-pipeline.en.svg)

A typical need is "check the data before it is swapped in". The old answer was to subclass the table and override a method; the new one is to attach a hook (a function called before or after an action), with the widget's source untouched.

One rule covers everything: `before_*` events run their callbacks in order through `pipe()`; returning `None` means stay out, a new value means rewrite, `False` or `CANCEL` means cancel, and the rest do not run and the action does not happen.

`after_*` events use `emit()` and cannot cancel. A callback that raises is logged and skipped by default; during development, `strict_hooks=True` re-raises. Set data, redraw, scroll, select row, resize column, tick column, export and import, these 8 actions can all be intercepted.

```python
def validate(new_df, old_df):
    if "id" not in new_df.columns:
        return False                   # cancel this data swap
    return new_df.drop_duplicates()    # or rewrite, then apply

table.on(Events.BEFORE_SET_DATA, validate)
```

### Three: plugins do no coordinate arithmetic

In the old version the checkbox row and the exporter were each a mixin (a feature class stacked on by multiple inheritance), and each computed cell positions on its own.

The checkbox layer shifted the data two cells right to make room for a "select all" box in the corner; another file rebuilt the table using the unshifted positions. So as soon as a user changed "rows shown", the data sat one column off from its heading.

Now cell positions are computed once, in the render layer (the layer that draws the data as cells). Each column takes two grid cells, one for the text and one as the handle for dragging the column width; with an index column the whole row shifts right.

A plugin (an add-on such as the checkboxes or the exporter) only writes an `attach(table)`, where it registers hooks and adds buttons; one that needs space above the header declares how many rows, and the render layer pushes the header down and tells it "which grid cell holds data column c". Plugins compute no positions themselves, so several can be stacked without colliding.

The core never modifies the user's data. Selection records the data row, not the screen cell, so it survives scrolling away and back.

## How far it is verified

- The package's current size (counted on 2026-12-16): version 0.2.0, 4 commits, 16 Python files under `src/` totalling 1,769 lines. That count includes blank lines and comments; without them it is about 1,405.
- 15 tests: 14 without a window (hooks, scrolling arithmetic, three selection modes, column-width retention) and 1 that builds a real table; all pass on the simulated display. At the rewrite there were 12; 0.2.0 brought it to 15.
- Four problems hit and fixed in the old version kept their fixes in the rewrite, numbered in code comments: division by zero on an empty table, a data swap wiping column widths the user had set, wheel events leaking to the outer window, and data being swapped out mid-export.
- Columns get no virtual scrolling, and with many columns it really is slow. At 20 k rows and 12 visible, every extra column adds 14 widgets:

| Columns | Infinity Treeview widgets / one scroll step | tksheet widgets / one scroll step |
|--:|:--|:--|
| 10 | 154 / 5.9 ms | 46 / 3.4 ms |
| 50 | 714 / 24.6 ms | 46 / 4.4 ms |
| 200 | 2,814 / 113 ms | 46 / 4.2 ms |

- Three things I have not verified, and would most like to: ten million rows should be just as fast by design, but I have not measured it; after a data swap with the same row count in a different order, selection points at other records, with no guard and no test; export calls `after()` from a background thread to update the progress bar, and I have not checked that this is safe on every operating system.

## Costs and what is not done

- Not built: cell editing, sorting, filtering, keyboard navigation, copy and paste, search, virtual scrolling for columns. Visible rows are picked from a dropdown (5, 10, 20, 30), not tied to window height.
- `False` is used to mean "cancel", so a before hook cannot rewrite a value to `False`.
- Event names are inconsistent: `on_row_select` can stop the action, `on_select_all` only notifies afterwards, and the names do not say which.
- The README says `pip install infinity-treeview`, but I never published it to PyPI; for now it installs from source.

## Next

I assumed "a table that scrolls endlessly in Tkinter" had not been done. It had: the earliest predecessor dates from 1997, and the strongest rival is seven years older than mine. The [next post](post:col-itv-2-landscape) lists them and checks, item by item, which of my original claims hold.
