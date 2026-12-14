My original claim about Infinity Treeview went like this: when I wanted a table in Tkinter, nobody had built a Treeview that could scroll without limit; someone had built something similar, but mine was better in how adjustable the interface is, in the design of its API, and in how complete its data access is.

This post takes that claim apart and checks it. The conclusion first: "nobody had built it" does not hold. Handling only the visible cells in Tk goes back to 1997; the strongest competitor, tksheet, went public in April 2019, more than seven years before my public repo. Of the three "better" points, I have no evidence for two, and the third can only be called "different".

Background first. Infinity Treeview is the Tkinter table widget I extracted from a desktop tool in the lab; the data is a pandas DataFrame, it builds only the cells visible on screen and retexts them on scroll; the [previous post](post:col-itv-1-design) is about its design. It became a standalone package in June 2026, 4 commits. This post is the look back at prior art after the design was written; the method and the conclusions are mine.

## The problem

Three sentences to check: had anyone done it, where is mine better, what is it still good for. Method:

- The date I compare against is the first commit of the public repo, 23 June 2026. The version inside the desktop program has no separate history and no date I can show; as long as it is later than April 2019, the conclusions stand.
- For each competitor's "first public" date, wherever I could clone the repo I read the date of its first commit, then checked PyPI's release records.
- "Is it virtualised" is judged not from marketing text but from the code of that year's version, looking for whether it draws only the visible rows.
- Not exhaustive. What I did not find may still exist; below I say only what I found.

## What was mine to decide

Having checked, there were three ways to write it:

| Option | Cost |
|:--|:--|
| Write it up as "the first to do it", as originally claimed | A better story; overturned by one search, taking the other claims down with it |
| Drop it and use tksheet | More features, virtualised both ways; existing code must be rewritten, interception has to be wrapped by hand, and its development has stopped |
| Keep it, positioned honestly: a small pandas-native, read-only widget that can intercept before every action | The "first" and "better" claims go; the remaining "different" points are scoped to the projects checked |

I took the third. Not mine this time: the widget was extracted from the desktop program, not chosen from scratch; I knew similar things existed and judged mine better, and this post checks that judgement.

## What I did

### One: the timeline

| Project | First public | Draws only the visible cells? | Where the data lives |
|:--|:--|:--|:--|
| Tktable (a C extension for Tcl/Tk) | v1.0 1996-12; `-command` added in v1.4 (1997-02-02) | Yes. With `-usecommand` each cell's value is fetched from your function at draw time, nothing stored up front. Python wrapper shipped from 2008 | Your function or a Tcl array |
| tkintertable | repo 2012-03-25 | Yes, from the commit of 2013-02-21 ("new code for large table drawing"): only visible rows and columns drawn on a Canvas | dict |
| pandastable | repo 2014-02-11, PyPI 2014-02-16 | Yes, `redrawVisible()` is in the first commit: compute the visible rows and columns, draw only those | pandas DataFrame |
| Tcl wiki "Virtual Scrolling" | page revisions 2016-11 to 2020 (from summaries) | Yes. A fixed number of row widgets refilled by callback on scroll; someone on the page reports a million rows working (summary) | callbacks |
| tksheet | repo 2019-04-20 | Yes. The 2019 version already finds the visible rows and columns by binary search and draws only those | list of lists, anything with `__str__` |
| ttkwidgets' Table | PyPI 2017-06 | No: a `ttk.Treeview` subclass with sorting and column dragging | Treeview items |
| ttkbootstrap's Tableview | ttkbootstrap 1.0 2021-12; the version that added Tableview not checked | Pagination, not virtualisation: one page inserts `pagesize` rows into an underlying Treeview | Treeview items |
| CTkTable (CustomTkinter) | PyPI 2023-06-21 | No: one button widget per row per column | list |
| Infinity Treeview | repo 2026-06-23 | Rows yes, columns no: a fixed `visible_rows × columns` of Labels, retexted on scroll | pandas DataFrame (read-only) |

A side note: in 2023 someone on Stack Overflow was still asking "how do I scroll a million records in Tkinter without a Label per record". The need was always there, but "nobody did it" and "many people did not know it had been done" are two different things.

### Two: the three closest competitors

tksheet's repo dates from April 2019. I read the version from June of that year: the drawing function first finds, by binary search, the first and last visible row and column, and draws grid lines and text only in that range; rows and columns virtualised at once, exactly the half Infinity Treeview still lacks. Today it edits cells in place, undoes, drags rows and columns, offers dropdowns, checkboxes, sorting and search, and 7.1.0 of March 2024 added a Treeview mode showing tree structures. Its README says development has stopped and only bugs are fixed.

pandastable existed in February 2014. In its first commit `Table` is already a Canvas subclass and `redrawVisible()` draws only the visible rows and columns; the data is a DataFrame, and it edits, sorts, filters and plots. "A DataFrame in Tkinter, drawing only what is visible" predates mine by twelve years.

The closest technique is not Python. The Tcl wiki has a page, "Virtual Scrolling": its author holds that a scrolled frame builds a pile of widgets and eats memory, while deleting and rebuilding on scroll is too slow; the approach is a fixed number of row widgets, one callback deciding how a row looks, another filling data on scroll. That is the same idea as my "fixed pool of Labels, retexted on scroll", with page revisions from 2016. I did not read the original page; the description comes from search summaries only.

### Three: checking the original claims one by one

| Original claim | Found | Verdict |
|:--|:--|:--|
| Nobody had built a Tkinter table that scrolls without limit | Tktable 1997, tkintertable 2013, pandastable 2014, tksheet 2019 all draw only the visible cells | Does not hold |
| The interface is more adjustable | tksheet changes colours, fonts, alignment, row height, column width, and has editing, dropdowns, checkboxes; mine adjusts column width, visible rows, the index column, circular scrolling | Does not hold |
| The API syntax is better designed | Mine is small and consistent; tksheet 7 has concise forms like `sheet["A1"].data` and an `edit_validation` that can rewrite or block before an edit | Only "different"; "better" was never measured |
| Data access is more complete | pandastable is the DataFrame itself and can edit it; tksheet has far more read and write functions | Does not hold; my advantage is convenience for pandas users |
| Not very practical, but others had not built it and I had | Others had, and more completely | First half holds, second half must be rewritten |

What still stands as "this is my design" after checking:

- One rule set for every action. Set data, redraw, scroll, select, resize, tick, import, export all go through the same before pipeline (return `None` to pass, a new value to rewrite, `False` to cancel). tksheet's `edit_validation` and `begin_`/`end_` events cover actions that change data; I did not find, in these projects, one rule set spanning "scroll", "redraw" and "set data".
- Plugins never touch coordinates. A plugin declares how many rows it needs and the render layer hands it "which grid column holds data column c"; this comes from the old mixins trampling each other's layout.
- Both pandas index styles are served: `.loc` and `.iloc`, an index column that can be toggled live, and nothing ever written back into your DataFrame.
- Circular scrolling. Past the last row back to row 0, and with head-to-tail wrap the same screen shows the tail followed by the head. I did not see it in the projects above; that is "not found", not "does not exist".

## How far it is verified

- I measured tksheet under the same cloud-container virtual display (4 columns, 12 visible rows, one run each): a million rows built in 0.35 s, one scroll step 3.3 ms; from 10 to 200 columns, one scroll step stays between 3 and 4.5 ms. Infinity Treeview at 200 columns is 113 ms (the table in the previous post).
- Scope: orders of magnitude only. tksheet takes a list of lists, so I converted the DataFrame first and charged the conversion time and memory to it; a rigorous comparison would run several times, separate the conversion cost, and measure on a physical desktop.
- Not verified: the Tcl wiki page was not read in the original; "the API is better designed" was never measured, only "different"; private projects, forum posts and repos not on PyPI were not checked, so every "different" point is scoped to these few; Tktable is a C extension for Tcl/Tk, and if "pure-Python Tkinter table" is required the earliest is tkintertable (2013) and the strongest tksheet (2019), same conclusion.

## Costs and what is not done

- Columns are not virtualised, so many columns are slow; tksheet and pandastable did this in 2019 and 2014.
- Far fewer features: no editing, sorting or filtering, no keyboard navigation.
- 4 commits, not on PyPI, no user but me; tksheet has 144 releases on PyPI.
- For a big table in Tkinter today I would suggest tksheet first; for editing or plotting a DataFrame, pandastable. Infinity Treeview fits a narrow case: the data is already a DataFrame, browsing only, few columns, and you want your own check before every action, which is exactly its job in the desktop program.
- What it proves is that I can take a widget bound into a program and split it into data, render, event and plugin layers with one consistent extension rule, and that row virtualisation really works; it does not prove I was first.
- Without correcting the claim, that one sentence is the easiest thing in the project to challenge; with the predecessors listed, the remaining "different" points become credible.

The accurate statement:

> Tkinter tables that draw only the visible cells were built before mine by Tktable, pandastable and tksheet. Infinity Treeview is my own version: row count does not affect speed, it is pandas-friendly, every action can be intercepted by one rule set, and plugins never touch coordinates; columns are not virtualised, and it has far fewer features than tksheet.

## Next

The [next post](post:col-itv-3-cython) is still being written: how much Cython and .pyd extension modules can speed this table up.
