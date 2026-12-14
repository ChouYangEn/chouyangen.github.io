"The fast-convergence factor can only be changed in the playback popup, not when opening a session; point value can only be changed in the settings window, not during practice." Both problems really happened, and both had the same cause: the same settings were hand-copied into two panels as two lists, and one list missed an entry. Fast convergence is one of the playback paces from the tick-path post, and point value is how much money one point of price movement is worth; the settings themselves are minor, the trouble is that a setting could not be reached and nothing reported it.

This post is about how the frontend handles that class of problem with no framework: collect tools, settings and geometry judgements into one registry each (a data list of every item, which everything else reads from), and let consistency tests block "set but unreachable"; and why the opening flow went from three tabs to a 4-step wizard, and why the mobile version shows one block at a time.

Background for anyone new here. This is a local trading-practice tool I built for myself. The posts on the snapshot protocol and the tick path covered state living in the backend and how a bar is played; this one is entirely frontend (vanilla JavaScript + Canvas, zero external dependencies). Most code was written by several Claude Code sessions; which things are the single truth, which tests must exist and what counts as done were mine. The counts in the text were taken in December by loading the registries in node, and are higher than the 63 tools in the handover documents because tools were added since.

## The problem

The frontend has three kinds of list, and each was once hand-copied more than once. Tools: 66 drawing, annotation and order tools; the toolbar lists them, the mobile version lists them, tooltips need copy, and export needs to know which backend kind each type maps to. Settings: 19 of them, one panel at session start and one popup during playback, each with its own DOM-id mapping, plus a `DEFAULT_SETTINGS` in the backend. Geometry: the "where does this line go" judgements were scattered through the drawing functions in `chart.js`, mixed with canvas calls.

Hand-copied lists fail quietly: a missing id throws nothing, the setting simply never appears; a missing toolbar entry raises nothing, the tool is simply not there. That is where the two opening problems came from.

Four constraints. Zero dependencies: no schema library, form generator or build step, so a registry can only be a plain JavaScript object. `app.js` depends on the real DOM, WebSocket and fetch and cannot load in node, so only pure-data files can be loaded in tests. The same thing has to appear in four places (desktop toolbar, mobile tool grid, docs, export mapping). The geometry judgements are this project's core asset, meant to move out of the frontend along with a future split into an open and a paid version, and until then at least the list of what they are has to exist.

JavaScript has no compiler to check whether two lists agree, so I let the tests do it; that is what "tests as the compiler" in the title means.

## What was mine to decide

| Approach | Cost |
|:--|:--|
| Schema-driven UI: describe settings in JSON Schema or a form library, generate UI and validation from the schema | Not possible with zero dependencies; it solves generating the UI, not whether two lists agree, and the backend's `DEFAULT_SETTINGS` is Python, out of the schema's reach |
| Registries as plain objects, tests as the compiler: each registry is a pure-data file node can load, everything that needs it derives from it, and where languages differ a test dumps both sides to JSON and compares | Inputs are still placed by hand; the registry validates, it does not generate UI |

I took the second. Mine: the scope of the three registries, what the consistency checks must check, that the wizard must be walked through all four steps in order before a session can start, the mobile chart never unmounting. Written by AI sessions: the registry field design, the tests, the wizard and mobile implementation, the doc generators.

## What I did

### Three registries

[![Three registries: ToolRegistry, SettingRegistry and Geom, what each is the single truth for, what it generates, and which test locks it](assets/posts/col-sim-3-registries-and-wizard/ink-registries.en.svg)](assets/posts/col-sim-3-registries-and-wizard/ink-registries.en.svg)

`ToolRegistry` (`tools.js`): 66 tools in 9 groups, each with id, icon, name, tooltip, group, gesture, snap class, release status and export target. 42 drawing types map to the backend's `_KIND`; the 7 that cannot be exported must state why in `NO_EXPORT`. The desktop toolbar, mobile tool grid, tooltips and `docs/DRAWING_TOOLS.md` are all generated from it.

`SettingRegistry` (`settings.js`): 19 settings, each with key, name, hint, range, `where` (which panels show it), `live` (changeable during playback), `modes` (which practice modes read it) and `ids` (the DOM id in each panel). The 9 keys marked `engine` go to the backend. The fix for the two opening problems was to derive both panels' id mappings from it, `SETTING_IDS = engineIds('setup')` and `POP_IDS = engineIds('pop')`.

`Geom` (`geometry.js`): pure functions that take anchors plus bars and return coordinates and numbers, touching neither canvas nor DOM. In late August of the same year the judgements scattered through the drawing functions were pulled back here, and in the process two functions, `tradeRangeStats` and `rrLevels`, turned out to have been broken and needed restoring, which is the cost of mixing judgement with painting. Each function carries an `@tier` annotation of `pro` or `open`, and `docs/TIER_MANIFEST.md` is generated from the annotations: currently 18 `pro`, 12 `open`. The content of the `pro` ones is not written here; the list exists so that when the move comes, it is known what to move.

### Three-way consistency tests

`tests/settings_test.py` dumps `settings.js` to JSON via node and compares three sides, it, `index.html` and the backend's `engine.py`, failing whenever a setting is missing on any side. The nine checks fall into three groups:

| Comparison | Checks |
|:--|:--|
| Registry ↔ `index.html` (four) | every registered DOM id exists; every `id="set-*"` in `index.html` is registered; the panels named in `where` and the ids agree in both directions; groups and shapes are valid |
| Registry ↔ backend (two) | `modes` may only be values registered in the backend's `PRACTICE_MODES`; the set of `engine` keys equals the field set of `DEFAULT_SETTINGS` |
| Derivation and loading (three) | both panels cover all 9 engine settings; `app.js` derives its two maps from the registry rather than copying again; `index.html` loads `settings.js` before `app.js` |

The check that directly blocks the two opening problems is "both panels cover all 9 engine settings". The second group blocks two other errors: a setting present in the backend but not the registry is one the user cannot change, and one present in the registry but not the backend is sent and ignored. The practice modes here are the ones chosen in step 1 of the wizard, a different set of options from the three playback paces in the tick-path post.

`tests/tool_export_test.py` does the same for tools: `EXPORT_KIND` matches the backend kinds, `NO_EXPORT` has reasons, no type appears on both sides, and a group of more than 14 tools turns red (that group has become a junk drawer). `tests/docs_links_test.py` blocks documents that are referenced but do not exist, after a `PRACTICE_API.md` that never existed was referenced from a dozen places. `tests/run_all.py` also checks whether the three generated documents are stale.

### The 4-step wizard and the mobile version

The opening flow used to be three tabs that could be visited in any order. In late October it became 4 steps: choose practice mode → choose data → parameters → confirm.

[![Wizard step 1: three practice-mode cards](assets/posts/col-sim-3-registries-and-wizard/wizard-step1.webp)](assets/posts/col-sim-3-registries-and-wizard/wizard-step1.webp)

The wizard's state is a small object, `Wizard = {step, reached, mode, source, plistIndex}`, where `reached` records the furthest step the user has got to. `wizardValidate(step)` returns `{ok, why}`, and on failure `why` is written into `#wiz-why` so the person sees why the next step is blocked; changing the mode resets `reached` to 2, because the later parameters depend on the mode.

[![Wizard step 3: parameter rows show only the settings this mode reads](assets/posts/col-sim-3-registries-and-wizard/wizard-step3.webp)](assets/posts/col-sim-3-registries-and-wizard/wizard-step3.webp)

Step 3 is a direct consumer of the registry: each row carries `data-skey`, and `app.js` filters with `s.modes.includes(mode)`, so a setting this mode does not read loses its whole row instead of merely being greyed; the three modes show 11, 10 and 2 rows.

[![Wizard step 4: the overview table reads only the opening panel's inputs](assets/posts/col-sim-3-registries-and-wizard/wizard-step4.webp)](assets/posts/col-sim-3-registries-and-wizard/wizard-step4.webp)

The step 4 overview reads only the opening panel's inputs (`settingValue(s, true)`), never the playback popup, because the two panels may hold different values and the overview has to say "you are about to start with these".

The mobile version was done the same day. Desktop shows four blocks at once; mobile shows one at a time, switched with `hidden`, and the chart block never unmounts while the other pages are laid over it. Unmounting a canvas sets the container's width and height to 0, `Chart.resize()` in `chart.js`, my own chart module, follows by sizing the canvas 0×0, and zoom and view have to be recomputed on return.

[![Three mobile screens: wizard step 3, the chart, the tool grid](assets/posts/col-sim-3-registries-and-wizard/mobile-three.webp)](assets/posts/col-sim-3-registries-and-wizard/mobile-three.webp)

All of `mobile.css` is scoped under `body.is-mobile`, so not one desktop line is affected; the tool page is generated from the same `ToolRegistry`; touch events are translated into the same `onDown/onMove/onUp` as the mouse, so the interaction state machine is unchanged. The viewport must declare `minimum-scale=1`, or horizontal scrolling of the top bar shrinks the whole page.

## How far it is verified

- The nine checks of `settings_test.py`, plus `tool_export_test.py` and `docs_links_test.py`, are all green; I have not run into a "set but unreachable" bug since.
- `wizard_test.py` parses the HTML and checks structure, seven items: four step containers, four indicators wired to `wizardGo(N)`, the bottom row's back/next, `#start-btn` only in step 4, the persistent area (continue this session / restore a save) outside every step, the old tabs' remnants removed, and every row's `data-skey` really present in `settings.js`. The last one catches a mistyped key, which would make the row vanish for good without an error. All pass.

Not verified:

- These tests catch a list that was copied incompletely; they cannot catch wrong behaviour after a click: the wizard's behaviour (does pressing next actually move) has no test, since `app.js` cannot load in node and only the structure is verified.
- The mobile version was checked only in Chromium's iPhone emulation; fixes on real devices came later.

## Costs and what is not done

- Inputs are still placed by hand: the `<input>` elements in `index.html` are hand-written, and the registry validates without generating UI; that is the cost of zero dependencies.
- Slider id conventions are inconsistent: `id + '-r'` in the settings window, `id + 'r'` in the playback popup, a legacy difference inferred by convention rather than registered.
- Inline event handlers remain: `index.html` has 116 `on*=` attributes calling 79 global functions (the December figure), which is why `app.js` cannot be split into modules; the switch to `data-action` event delegation is scheduled for the next round and not done.
- Generated documents are committed: the three generated files are in the repo so people can read them directly, at the cost of rerunning the generator on every registry change.
- Geometry is still in the frontend: the `pro` functions of `Geom` run in the browser, which is no protection; moving them out is frozen for now, because I postponed the open/paid split as a whole, getting the tool right first and deciding what to hide later.

## The series so far

The posts on [the snapshot protocol and (ts, price) positioning](post:col-sim-1-snapshot-protocol) and [tick-path iron rules and three timeframes](post:col-sim-2-tick-path-rules) are about dividing work between frontend and backend: state lives in the backend, and the backend decides how to draw. This one is the frontend's own discipline: keep one copy of each list, and let a test fail when the copies disagree.
