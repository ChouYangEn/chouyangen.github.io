"The fast-convergence factor can only be changed in the playback popup, not when opening a session; point value can only be changed in the settings window, not during practice." Both were reported, and both had the same cause: the same settings were hand-copied into two panels as two lists, and one list missed an entry.

This post is about how the frontend handles that class of problem with no framework: collect tools, settings and geometry judgements into one registry each as the single truth, and let three-way consistency tests block "set but unreachable"; and why the opening flow went from three tabs to a 4-step wizard, and why the mobile version shows one block at a time.

Background for anyone new here. This is a local trading-practice tool I built for myself (FastAPI backend, vanilla JavaScript + Canvas frontend, zero external dependencies); the first two posts covered state living in the backend and how a bar is played, and this one is entirely frontend. Most code was written by several Claude Code sessions; which things are the single truth, which tests must exist and what counts as done were mine. Dates follow the design and handover documents; the counts were taken in December 2026 by loading the registries in node, and are higher than the 63 tools in the late-October handover because tools were added since.

## The problem

The frontend has three kinds of list, and each was once hand-copied more than once. Tools: 66 drawing, annotation and order tools; the toolbar lists them, the mobile version lists them, tooltips need copy, and export needs to know which backend kind each type maps to. Settings: 19 of them, one panel at session start and one popup during playback, each with its own DOM-id mapping, plus a `DEFAULT_SETTINGS` in the backend. Geometry: the "where does this line go" judgements were scattered through the drawing functions in `chart.js`, mixed with canvas calls.

Hand-copied lists fail quietly: a missing id throws nothing, the setting simply never appears; a missing toolbar entry raises nothing, the tool is simply not there. That is where the two opening problems came from.

Four constraints. Zero dependencies: no schema library, form generator or build step, so a registry can only be a plain JavaScript object. `app.js` depends on the real DOM, WebSocket and fetch and cannot load in node, so only pure-data files can be loaded in tests. The same thing has to appear in four places (desktop toolbar, mobile tool grid, docs, export mapping). The geometry judgements are this project's core asset, to be moved out of the frontend later, and until then at least the list of what they are has to exist.

## What was mine to decide

| Approach | Cost |
|:--|:--|
| Schema-driven UI: describe settings in JSON Schema or a form library, generate UI and validation from the schema | Not possible with zero dependencies; it solves generating the UI, not whether two lists agree, and the backend's `DEFAULT_SETTINGS` is Python, out of the schema's reach |
| Registries as plain objects, tests as the compiler: each registry is a pure-data file node can load, everything that needs it derives from it, and where languages differ a test dumps both sides to JSON and compares | Inputs are still placed by hand; the registry validates, it does not generate UI |

I took the second. Mine: the scope of the three registries, what the nine consistency checks must check, "next next next before create" for the wizard, the mobile chart never unmounting. Written by AI sessions: the registry field design, the tests, the wizard and mobile implementation, the doc generators.

## What I did

### Three registries

[![Three registries: ToolRegistry, SettingRegistry and Geom, what each is the single truth for, what it generates, and which test locks it](assets/posts/col-sim-3-registries-and-wizard/ink-registries.en.svg)](assets/posts/col-sim-3-registries-and-wizard/ink-registries.en.svg)

`ToolRegistry` (`tools.js`): 66 tools in 9 groups, each with id, icon, name, tooltip, group, gesture, snap class, release status and export target. 42 drawing types map to the backend's `_KIND`; the 7 that cannot be exported must state why in `NO_EXPORT`. The desktop toolbar, mobile tool grid, tooltips and `docs/DRAWING_TOOLS.md` are all generated from it.

`SettingRegistry` (`settings.js`): 19 settings, each with key, name, hint, range, `where` (which panels show it), `live` (changeable during playback), `modes` (which practice modes read it) and `ids` (the DOM id in each panel). The 9 keys marked `engine` go to the backend. The fix for the two opening problems was to derive both panels' id mappings from it, `SETTING_IDS = engineIds('setup')` and `POP_IDS = engineIds('pop')`.

`Geom` (`geometry.js`): pure functions that take anchors plus bars and return coordinates and numbers, touching neither canvas nor DOM. In late August of the same year the judgements scattered through the drawing functions were pulled back here, and in the process two functions, `tradeRangeStats` and `rrLevels`, turned out to have been broken and needed restoring, which is the cost of mixing judgement with painting. Each function carries an `@tier` annotation of `pro` or `open`, and `docs/TIER_MANIFEST.md` is generated from the annotations: currently 18 `pro`, 12 `open`. The content of the `pro` ones is not written here; the list exists so that when the move comes, it is known what to move.

### Three-way consistency tests

`tests/settings_test.py` dumps `settings.js` to JSON via node and compares it with `index.html` and the backend's `engine.py`, nine checks: every DOM id in the registry exists in `index.html`; in reverse, every `id="set-*"` in `index.html` is registered; every panel named in `where` has a matching id and vice versa; `modes` may only be the four values of the backend's `PRACTICE_MODES`; groups and shapes are valid; the set of `engine` keys equals the field set of the backend's `DEFAULT_SETTINGS` (present in the backend but not the registry means a setting the user cannot change, the reverse means a value sent and ignored); both panels cover all 9 engine settings, the check that blocks the two opening problems directly; `app.js` really derives its two maps from the registry rather than copying again; `index.html` loads `settings.js` before `app.js`.

`tests/tool_export_test.py` does the same for tools: `EXPORT_KIND` matches the backend kinds, `NO_EXPORT` has reasons, no type appears on both sides, and a group of more than 14 tools turns red (that group has become a junk drawer). `tests/docs_links_test.py` blocks phantom documents, after a `PRACTICE_API.md` that never existed was referenced from a dozen places. `tests/run_all.py` also checks whether the three generated documents are stale.

### The 4-step wizard and the mobile version

The opening flow used to be three tabs that could be visited in any order. In late October it became 4 steps: choose practice mode → choose data → parameters → confirm.

[![Wizard step 1: three practice-mode cards](assets/posts/col-sim-3-registries-and-wizard/wizard-step1.webp)](assets/posts/col-sim-3-registries-and-wizard/wizard-step1.webp)

The wizard's state is a small object, `Wizard = {step, reached, mode, source, plistIndex}`. `wizardValidate(step)` returns `{ok, why}`, and on failure `why` is written into `#wiz-why` so the person sees why the next step is blocked; changing the mode resets `reached` to 2, because the later parameters depend on the mode.

[![Wizard step 3: parameter rows show only the settings this mode reads](assets/posts/col-sim-3-registries-and-wizard/wizard-step3.webp)](assets/posts/col-sim-3-registries-and-wizard/wizard-step3.webp)

Step 3 is a direct consumer of the registry: each row carries `data-skey`, and `app.js` filters with `s.modes.includes(mode)`, removing the whole row rather than greying it; the three modes show 11, 10 and 2 rows.

[![Wizard step 4: the overview table reads only the opening panel's inputs](assets/posts/col-sim-3-registries-and-wizard/wizard-step4.webp)](assets/posts/col-sim-3-registries-and-wizard/wizard-step4.webp)

The step 4 overview reads only the opening panel's inputs (`settingValue(s, true)`), never the playback popup, because the two panels may hold different values and the overview has to say "you are about to start with these".

The mobile version was done the same day. Desktop shows four blocks at once; mobile shows one at a time, switched with `hidden`, and the chart block never unmounts while the other pages are laid over it. Unmounting a canvas sets the container's width and height to 0, `Chart.resize()` follows by sizing the canvas 0×0, and zoom and view have to be recomputed on return.

[![Three mobile screens: wizard step 3, the chart, the tool grid](assets/posts/col-sim-3-registries-and-wizard/mobile-three.webp)](assets/posts/col-sim-3-registries-and-wizard/mobile-three.webp)

All of `mobile.css` is scoped under `body.is-mobile`, so not one desktop line is affected; the tool page is generated from the same `ToolRegistry`; touch events are translated into the same `onDown/onMove/onUp` as the mouse, so the interaction state machine is unchanged. The viewport must declare `minimum-scale=1`, or horizontal scrolling of the top bar shrinks the whole page.

## How far it is verified

- The nine checks of `settings_test.py`, plus `tool_export_test.py` and `docs_links_test.py`, are all green; no "set but unreachable" bug has appeared since. These tests prove the lists agree, not that the features are correct.
- `wizard_test.py` parses the HTML and checks structure, seven items: four step containers, four indicators wired to `wizardGo(N)`, the bottom row's back/next, `#start-btn` only in step 4, the persistent area (continue this session / restore a save) outside every step, the old tabs' remnants removed, and every row's `data-skey` really present in `settings.js` (a mistyped key makes the row vanish for good without an error). All pass.

Not verified:

- The mobile version was checked only in Chromium's iPhone emulation; fixes on real devices came later.
- The wizard's behaviour (does pressing next actually move) has no test; `app.js` cannot load in node, so only the structure is verified.

## Costs and what is not done

- Inputs are still placed by hand: the `<input>` elements in `index.html` are hand-written, and the registry validates without generating UI. That is the cost of zero dependencies, and I accept it.
- Slider id conventions are inconsistent: `id + '-r'` in the settings window, `id + 'r'` in the playback popup, a legacy difference inferred by convention rather than registered.
- 83 inline event handlers remain: `index.html` has 83 `on*=` attributes calling 57 global functions, which is why `app.js` cannot be split into modules; the switch to `data-action` event delegation is scheduled for the next round and not done.
- Generated documents are committed: the three generated files are in the repo so people can read them directly, at the cost of rerunning the generator on every registry change.
- Geometry is still in the frontend: the `pro` functions of `Geom` run in the browser, which is no protection; moving them out has been frozen since September of the same year, because I postponed the open/paid split as a whole, getting the tool right first and deciding what to hide later.

## The series so far

The three posts are three faces of one rule: state lives in the backend, the backend holds the pen, and the frontend's own lists need a guard. The previous post is [tick-path iron rules and three timeframes](post:col-sim-2-tick-path-rules), and the first is [the snapshot protocol and (ts, price) positioning](post:col-sim-1-snapshot-protocol).
