My original claim about Infinity Treeview went like this: when I wanted a table in Tkinter, nobody had built a Treeview that could scroll without limit; someone had built something similar, but mine was better in how adjustable the interface is, in the design of its API, and in how complete its data access is. It is not very practical now, but it was something others had not built and I had.

This episode takes that claim apart and checks it. The conclusion first: **"nobody had built it" does not hold.** Handling only the visible cells in Tk goes back to 1997; pure-Python Tkinter tables did it in 2013 and 2014; the strongest competitor, tksheet, went public in April 2019, more than seven years before my public repo. Of the three "better" points, I have no evidence for two, and the third can only be called "different".

The version that holds up: **others had long since built Tkinter tables that draw only the visible cells; I built my own, and what differs is the way it is extended, not the virtualisation itself.**

## How I checked

- The date I compare against is the first commit of Infinity Treeview's public repo, 2026-06-23. The version inside the desktop application has no separate history and no date I can show; but as long as it is later than April 2019, none of the conclusions below change.
- For each competitor's "first public" date, wherever I could clone the repo I read the date of the first commit in its git history, then checked it against PyPI's release records.
- For "does it virtualise", I did not rely on marketing text; I read the code of the version from that time and looked for whether it draws only the visible rows.
- The Tcl wiki page could not be reached from my environment; what I say about it comes only from search-result summaries, and is marked as such.
- This is not exhaustive. Not finding something does not mean it does not exist, so below I say "what I found", not "this is all there is".

## Timeline

| Project | First public | Draws only the visible cells? | Where the data lives |
|:--|:--|:--|:--|
| Tktable (a C extension for Tcl/Tk) | v1.0 in 1996-12; `-command` added in v1.4 (1997-02-02) | Yes. With `-usecommand`, each cell's value is fetched from your function only when it is drawn, so nothing has to be stored first. A Python wrapper ships from 2008 | your function or a Tcl array |
| tkintertable | repo 2012-03-25 | Yes, from the 2013-02-21 commit ("new code for large table drawing"): only visible rows and columns are drawn on a Canvas | dict |
| pandastable | repo 2014-02-11, PyPI 2014-02-16 | Yes, `redrawVisible()` is in the first commit: it works out the visible rows and columns and draws only those | pandas DataFrame |
| Tcl wiki "Virtual Scrolling" | page versions from 2016-11 to 2020 (summary) | Yes. A fixed set of row widgets refilled by a callback on scroll; someone on the page reports a million entries working (summary) | callback |
| tksheet | repo 2019-04-20 | Yes. The 2019 version already uses binary search to find the visible rows and columns and draws only those | list of lists, any object with `__str__` |
| ttkwidgets' Table | PyPI 2017-06 | No: it subclasses `ttk.Treeview` and adds sorting and column dragging | Treeview items |
| ttkbootstrap's Tableview | ttkbootstrap 1.0 is 2021-12; the version that added Tableview not checked | Paginated, not virtual: each page inserts `pagesize` rows into an underlying Treeview | Treeview items |
| CTkTable (CustomTkinter) | PyPI 2023-06-21 | No: one button widget per row per column | list |
| Infinity Treeview | repo 2026-06-23 | Rows yes, columns no: a fixed `visible_rows × columns` pool of Labels whose text changes on scroll | pandas DataFrame (read-only) |

One more piece of circumstantial evidence: in 2023 someone was still asking on Stack Overflow how to scroll a million entries in Tkinter without building a Label for each. The need has always been there; but "nobody has built it" and "many people do not know someone already has" are two different things.

## The strongest competitor: tksheet

tksheet's repo was created on 2019-04-20. I read the June 2019 version: its drawing function first uses binary search to find the first and last visible rows and the first and last visible columns, and draws grid lines and text only in that range. In other words, in 2019 it already virtualised both rows and columns, the half that Infinity Treeview still does not do today.

Today it does far more than mine: direct cell editing, undo, dragging rows and columns, drop-downs, checkboxes, progress bars, hiding rows and columns, sorting, search, and nearly every colour and font can be changed. Version 7.1.0, released on 2024-03-24, added a Treeview mode that shows a tree. So "a Tkinter Treeview that scrolls through many rows" is also something it built before me.

I measured it in the same environment (4 columns, 12 rows on screen, one run each): a million rows built in 0.35 seconds and a one-row scroll took 3.3 milliseconds; going from 10 to 200 columns, a one-row scroll stayed between 3 and 4.5 milliseconds. Infinity Treeview takes 113 milliseconds at 200 columns. tksheet's memory figure includes converting the DataFrame to a list of lists, so it cannot be compared directly with mine.

Its README now says development has stopped except for bug fixes. That is one reference point for whether mine is "still useful", discussed below.

## The closest in data: pandastable

Judged only by "the data is a pandas DataFrame", the closest to mine is pandastable, which existed by February 2014. In its first commit, `Table` is already a Canvas subclass and `redrawVisible()` draws only the visible rows and columns. It can also edit, sort, filter and plot, and is far bigger than Infinity Treeview.

So the combination "put a DataFrame in Tkinter and draw only what is visible" predates mine by twelve years.

## The closest in technique: Tcl's Virtual Scrolling

The approach most like mine is not even Python. The Tcl wiki has a page called "Virtual Scrolling". From the search summaries: the author found that scrolled-frame approaches build a large number of widgets up front and use a lot of memory, and that deleting widgets as they leave the screen and recreating them is too slow; instead he keeps a fixed set of row widgets, with one callback that configures each row's appearance and another that fills in the data on scroll. That is the same idea as my "fixed pool of Labels whose text changes on scroll", and the page's versions start in 2016.

I could not read the page itself; this description comes only from search summaries.

## Checking the original claim point by point

| Original claim | What I found | Verdict |
|:--|:--|:--|
| Nobody had built a Tkinter table that scrolls without limit | Tktable 1997, tkintertable 2013, pandastable 2014 and tksheet 2019 all draw only the visible cells | Does not hold |
| More adjustable interface | tksheet can change colours, fonts, alignment, row heights and column widths, and has editing, drop-downs and checkboxes; what mine can adjust is column width, rows on screen, the index column and circular scrolling | Does not hold |
| Better API design | Mine is small with consistent rules; tksheet 7 has concise forms like `sheet["A1"].data`, and `edit_validation` to rewrite or block an edit before it happens | Only "different"; "better" was never measured |
| More complete data access | pandastable is a DataFrame itself and can edit it; tksheet has far more read and write functions | Does not hold; mine is convenient for pandas users, not more complete |
| Not very practical, but others had not built it and I did | Others had, and more completely | The first half holds; the second needs rewriting |

## What is genuinely different

After checking, these are the things I can honestly call my design, and they still stand after reading the projects above:

- **One set of rules for every action.** Replacing the data, redrawing, scrolling, selecting, resizing columns, ticking checkboxes, importing and exporting all go through the same kind of before pipeline: `None` passes, a new value rewrites, `False` cancels, and one event can chain many callbacks. tksheet's `edit_validation` and its `begin_`/`end_` events cover actions that change data: editing, moving, sorting, inserting and deleting. In the projects I checked, I did not find one set of rules that spans "scroll", "redraw" and "replace the data". The scope of that sentence is "the projects I checked".
- **Plugins never touch coordinates.** A plugin declares how many rows it needs, and the renderer hands it "which grid column column c lives in". This came from the old mixins trampling each other's layout.
- **Both of pandas' indexes are looked after.** Lookup by label (`.loc`) and by position (`.iloc`), an index column that switches between them live, and nothing ever written back to your DataFrame.
- **Circular scrolling.** Scroll past the last row and you are back at row 0; when head and tail are connected, one screen can show the end running into the beginning. I did not see this in the projects above; but I did not search every one of them exhaustively, so this is "not found", not "absent".

## Where it is weaker

- Columns are not virtualised, so many columns are slow. tksheet and pandastable did this in 2019 and 2014.
- Far fewer features: no editing, sorting, filtering or keyboard handling.
- Four commits, not on PyPI, no users other than me. tksheet has 144 releases on PyPI.

## What it is still good for

If you need a large table in Tkinter today, I would suggest starting with tksheet; if you want to edit and plot a DataFrame, look at pandastable. Even though tksheet's development has stopped, what it already does goes far beyond mine.

Infinity Treeview fits a narrow case: the data is already a DataFrame, you only browse it without editing, there are not many columns, and you want to insert your own check before every action. That is exactly what it was built for in my desktop application.

As for "it proves I can": what it proves is that I can take a component welded into a program and split it into four layers (data, rendering, events, plugins), define one consistent set of extension rules, and that the row virtualisation really works (a million rows built in 0.04 seconds). It does not prove I was first.

## The accurate version

> Tktable, pandastable and tksheet all built Tkinter tables that draw only the visible cells before I did. Infinity Treeview is my own version: the row count does not affect speed, it is convenient for pandas, every action can be intercepted under one set of rules, and plugins never touch coordinates; columns are not virtualised, and it has far fewer features than tksheet.

## What a senior engineer would ask

**If tksheet already existed, why write your own?**
This widget was extracted from the desktop application's existing table; it was not chosen from scratch. I knew something similar existed and judged mine to be better; after checking, that judgement does not hold for virtualisation or for features. If I started again today, I would evaluate tksheet first, then see whether its events are enough to wrap my own checks around it.

**Can "not found" be treated as "does not exist"?**
No. I checked the histories of a few major projects on GitHub, PyPI and a search engine. Private projects, forum posts and repos never published to PyPI may well have done the same thing. Every "different" point above is scoped to "the projects I checked".

**Can the million-row number be compared with tksheet?**
Only in order of magnitude. Both ran once each on the virtual display of the same cloud container; tksheet takes a list of lists, so I converted the DataFrame first, and the time and memory of that conversion are counted against it. A rigorous comparison would run several times, account for conversion separately, and measure on a physical desktop.

**Does Tktable count? It isn't Python.**
It is a C extension for Tcl/Tk; Python can use it only once the extension is installed, and a Python wrapper has shipped with it since 2008. If you restrict the question strictly to pure-Python Tkinter tables, the earliest is tkintertable (2013) and the strongest is tksheet (2019), and the conclusion is the same.

**Why write up the correction of your own claim?**
Because without it, that one sentence is the easiest thing in this project to challenge. Once the prior work is listed, the "different" parts that remain are the ones people can believe.
