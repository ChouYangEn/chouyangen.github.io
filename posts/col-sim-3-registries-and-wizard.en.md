"The fast-convergence multiplier can only be changed in the popup during playback, not when opening a session; point value can only be changed in the settings window, not during practice." Both were reported in 2026-10, and neither was a missing feature. The same setting had its list copied by hand into two panels, and one copy was missing an entry.

This post is about how the frontend handles that class of problem with no framework: folding tools, settings and geometry judgements each into one registry that is the single source of truth, with three-way consistency tests blocking "set but unreachable" settings; and why, on 2026-10-29, the opening flow went from three tabs to a 4-step wizard, and why the mobile version shows one block at a time.

As usual: most of the code was written by several Claude Code sessions; what counts as a single source of truth, which tests must exist and what counts as done were my decisions. Dates follow the design and hand-over documents. The numbers in this post were counted on 2026-12-14 by loading the registries in node; they differ from the 10-29 hand-over figure (63 tools) because tools were added afterwards.

## The problem: hand-copied lists always drift

The frontend has three kinds of "list", and each was at some point copied by hand more than once:

- **Tools.** 66 drawing, marking and order tools. The toolbar must list them, the mobile version must list them, the tooltips need copy, and export has to know which backend kind each drawing type maps to.
- **Settings.** 19 settings. One panel when opening a session, one popup during playback, each with its own DOM-id map; the backend has its own `DEFAULT_SETTINGS` as well.
- **Geometry.** "Where does this line go": how far a trend line extends, the endpoints of a measurement, where a three-push projection lands. These judgements were scattered through the painting functions in `chart.js`, mixed in with canvas calls.

Hand-copied lists fail **silently**: a missing id throws no exception, the setting simply never appears; a tool missing from the toolbar raises no error, it is just not there. That is exactly where the two problems in the first paragraph came from.

## Constraints

- **Zero dependencies.** No schema library, no form generator, no build step; a registry can only be a plain JavaScript object.
- **`app.js` cannot be loaded in node.** It depends on the real DOM, WebSocket and fetch, so the only files a test can load are "pure data" files.
- **The same thing must appear in four places.** The desktop toolbar, the mobile tool grid, the docs, the export mapping; settings must appear in the opening panel, the playback popup, the docs and the backend.
- **Geometry judgements are the core asset of this project.** They are to be moved out of the frontend later; until then, at least the list of "which ones" must exist.

## What is usually done, and what I did

The usual answer is schema-driven UI: describe the settings in JSON Schema or a form library, generate the UI from the schema, validate from the schema. That road is closed under the zero-dependency rule, and it solves "generate the UI", not "do the two lists agree"; the backend's `DEFAULT_SETTINGS` is Python and no schema reaches it.

My approach: **the registry is a plain object, and the tests are the compiler.** Each registry is a pure-data file that node can load directly; everything that needs it (toolbar, wizard, docs) derives from it; and wherever two languages must agree, one test dumps both sides to JSON and compares them.

[![Three registries: ToolRegistry, SettingRegistry and Geom, what each is the single truth for, what it generates, and which test locks it](assets/posts/col-sim-3-registries-and-wizard/ink-registries.en.svg)](assets/posts/col-sim-3-registries-and-wizard/ink-registries.en.svg)

## The three registries

**`ToolRegistry`** (`tools.js`): 66 tools in 9 groups, each with an id, icon, name, tooltip, group, gesture, snap class (free / flex / required / undefined; only flex is adjustable), release status and export destination. 42 drawing types map to the backend's `_KIND`; the 7 that cannot be exported must state a reason in `NO_EXPORT` rather than be quietly ignored. The desktop toolbar, the mobile tool grid, the tooltips and `docs/DRAWING_TOOLS.md` are all generated from it.

**`SettingRegistry`** (`settings.js`): 19 settings, each with a key, name, hint, range, `where` (which panels it appears in), `live` (whether it can change during playback), `modes` (which practice modes read it) and `ids` (the DOM id in each panel). The 9 keys tagged `engine` are sent to the backend. The fix for the two opening problems was to derive the two panels' id maps from it instead of copying: `SETTING_IDS = engineIds('setup')`, `POP_IDS = engineIds('pop')`.

**`Geom`** (`geometry.js`): pure functions that take anchors plus bars and return coordinates and numbers, touching neither canvas nor DOM. On 2026-08-28 the judgements scattered through the painting functions were pulled back here, and in the process two functions, `tradeRangeStats` and `rrLevels`, turned out to have been broken and had to be restored. That is the cost of mixing judgement with painting. Each function carries a `@tier` annotation, `pro` or `open`, and `docs/TIER_MANIFEST.md` is generated from the annotations: currently 18 `pro` and 12 `open`. The `pro` ones are the core asset, and this post does not describe their contents; the list exists so that "what to move" is known when the move happens.

## The three-way consistency tests

`tests/settings_test.py` dumps `settings.js` to JSON in node and compares it with `index.html` and the backend's `engine.py`, in nine checks:

1. Every DOM id written in the registry really exists in `index.html`.
2. The reverse: every `id="set-*"` in `index.html` is registered, catching "added the DOM, forgot to register".
3. Every panel named in `where` has a matching id, and vice versa.
4. `modes` may only contain the four values of the backend's `PRACTICE_MODES`.
5. Groups and shape are legal.
6. The set of keys tagged `engine` equals the field set of the backend's `DEFAULT_SETTINGS`; in the backend but not the registry means a setting the user cannot reach, the reverse means a value that is sent and ignored.
7. Both panels cover all 9 engine settings, which directly blocks the two problems from the first paragraph.
8. `app.js` really derives both maps from the registry rather than copying them once more.
9. `index.html` loads `settings.js` before `app.js`.

`tests/tool_export_test.py` does the same for tools: `EXPORT_KIND` matches the backend kinds, `NO_EXPORT` entries carry reasons, no type appears on both sides, and a group with more than 14 tools fails (that group has become a junk drawer and should be split). `tests/docs_links_test.py` blocks "phantom docs", paths in the documentation that point at files that do not exist; the trigger was a `PRACTICE_API.md` that never existed yet was referenced from a dozen places. `tests/run_all.py` additionally checks that the three generated docs are not stale.

These tests do not prove the features are correct; they prove the lists agree. But the "set but unreachable" class of bug has not reappeared since.

## A 4-step wizard replaces the tabs

The opening flow used to be three tabs that could be visited in any order. The user's request was blunt: "next, next, next, and only then create, so the parameters are set correctly." On 2026-10-29 it became four steps: ① choose a practice mode → ② choose data → ③ parameters → ④ confirm.

[![Wizard step 1: three practice-mode cards](assets/posts/col-sim-3-registries-and-wizard/wizard-step1.webp)](assets/posts/col-sim-3-registries-and-wizard/wizard-step1.webp)

The wizard's state is one small object, `Wizard = {step, reached, mode, source, plistIndex}`. `wizardValidate(step)` returns `{ok, why}`; when it fails, `why` is written into `#wiz-why` so the person sees why they cannot continue. Changing the mode resets `reached` to 2, because the later parameters depend on the mode.

[![Wizard step 3: parameter rows show only the settings this mode reads](assets/posts/col-sim-3-registries-and-wizard/wizard-step3.webp)](assets/posts/col-sim-3-registries-and-wizard/wizard-step3.webp)

Step 3 is a direct consumer of the registry: every row carries a `data-skey`, and `app.js` filters with `s.modes.includes(mode)`, removing the row entirely rather than greying it out. Measured, the three modes show 11, 10 and 2 rows (the static full-chart mode keeps only timeframe and bar count). The foundation of this is check 6 in `wizard_test.py`: every row's `data-skey` really exists in `settings.js`, because a mistyped key turns into a row that never shows, with no error.

[![Wizard step 4: the overview table reads only the opening panel's inputs](assets/posts/col-sim-3-registries-and-wizard/wizard-step4.webp)](assets/posts/col-sim-3-registries-and-wizard/wizard-step4.webp)

The step-4 overview reads only the opening panel's inputs (`settingValue(s, true)`), never the playback popup; the two panels may hold different values, and the overview has to say "you are about to open with these".

A broken wizard is silent too: a missing step container becomes a blank page, a "next" button that cannot find its function does nothing when pressed. Since `app.js` cannot be loaded in node, `wizard_test.py` parses the HTML and checks structure instead: four step containers, four indicators wired to `wizardGo(N)`, back and next in the footer, `#start-btn` only in step 4, the persistent entries (continue this session, restore a save) outside every step, and the remains of the old tabs (`setupTab`, `#stab-*`) removed. Seven checks, all passing.

## Mobile: one block at a time, the chart never unmounted

The other thing done the same day was the mobile version. The desktop shows four blocks at once; mobile shows one at a time, switched with `hidden`, and the chart block is **never unmounted**; other pages are laid over it. Unmounting the canvas makes its container 0 wide and 0 high, `Chart.resize()` sets the canvas to 0×0, and zoom and view all have to be recomputed on the way back.

[![Three mobile screens: wizard step 3, the chart, the tool grid](assets/posts/col-sim-3-registries-and-wizard/mobile-three.webp)](assets/posts/col-sim-3-registries-and-wizard/mobile-three.webp)

Every rule in `mobile.css` is scoped inside `body.is-mobile`, so the desktop is untouched; the tool page is generated from the same `ToolRegistry`; touch events are translated into the same `onDown/onMove/onUp` as the mouse, so the interaction state machine needs no change. The viewport must declare `minimum-scale=1`, otherwise Chrome shrinks the whole page to fit the horizontally scrolling top bar. On 10-29 it was verified only under Chromium's iPhone emulation; the real-device fixes came later.

## Costs, and what was not done

**The inputs are still placed by hand.** The registry knows which panel each setting lives in and which id it maps to, but the `<input>` elements in `index.html` are still hand-written; the registry validates, it does not generate UI. That is the price of zero dependencies, and I accept it.

**The slider id convention is inconsistent.** The settings window's slider is `id + '-r'`, the playback popup's is `id + 'r'`; a historical leftover, derived by convention rather than registered.

**83 inline handlers remain.** `index.html` has 83 `on*=` attributes calling 57 global functions, which is why `app.js` cannot be split into modules; replacing them with `data-action` event delegation is scheduled for the next round (M4) and has not been done.

**Generated docs are committed.** `DRAWING_TOOLS.md`, `SETTINGS.md` and `TIER_MANIFEST.md` are generated but committed so people can read them directly; the cost is that every registry change requires rerunning the generators, and the staleness check in `run_all.py` is only a safety net.

**Geometry is still in the frontend.** As the first post said, the `pro` functions in `Geom` still run in the browser, which means no protection. Moving them out has been frozen since 2026-09-09, because I decided to postpone the public/paid split altogether: get the tool right first, decide what to hide later.

All three posts in this series say the same thing: the frontend is the brush and the backend is the hand that draws; and the brush's own lists need a guard too. The previous post is [tick-path iron rules and the three timeframes](post:col-sim-2-tick-path-rules); the first is [the snapshot protocol and (ts, price) positioning](post:col-sim-1-snapshot-protocol).
