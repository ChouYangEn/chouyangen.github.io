In [Vertical First, Then Horizontal](post:vertical-then-horizontal) I said to refactor once the same thing has repeated two or three times and a stable pattern or some code smells have appeared. What I did not answer is how you actually *see* the smells. You get used to the shape of your own code, and duplication spread across different folders is easy to forget.

Plenty of tools claim to find code smells and measure technical debt. I have no long-term experience with any of them, so this is not a recommendation. Instead I took this website's own repository as material, ran four kinds of signal over it, and wrote down what each tool said and whether I agreed after reading the code.

## Scope

The repository is a static site in plain HTML, CSS and JS, with no build step. The JS is ESM and the tests use Node's built-in test runner. There are 85 tracked `.js`/`.mjs` files, about nineteen thousand lines, plus the HTML pages and a few single-file mini-games.

I left out `posts/` (article text) and `assets/` (images and SVGs), since they are not code. All tools were installed in a scratch folder outside the repository, and no config files were added to it. Versions: jscpd 5.4.3, ESLint 10.16.0, madge 8.0.0, lizard 1.26.1 as a cross-check on complexity, and git 2.43.

## Signal one: duplication (jscpd)

jscpd scanned 122 files (85 JS, 29 HTML, 8 CSS) and found 100 duplicated blocks. Overall, 1.99% of lines are duplicated: 0.72% for JS, 3.20% for HTML and none for CSS.

The number on its own says little. You have to look at the blocks one by one:

- **Most of it is the top of each HTML page.** Pages like `column.html`, `post.html` and `writing.html` have nearly identical `<head>` sections: meta tags, the favicon, a run of modulepreload links. That is the price of having no build step: every page has to open on its own. Removing it would mean adding templates or a build, which costs more than it saves. I count it as a false alarm.
- **The mini-games share copies of the same small WebGL engine.** Matrix helpers (`perspective`, `lookAt`), shader compilation and a `Geo` class for building models each exist in castle-clash, egg-kitchen, sprout-crew, tiny-drive and others. Comparing `Geo` in `games/sprout-crew/src/gfx.js` and `games/tiny-drive/engine.js`, the two copies have already started to drift: one `quad()` does `return this` and the other does not. This is real duplication, already showing the "fixed one copy, forgot the other" symptom.
- **The four closing lines of each page in `layout/`.** jscpd only caught three near-identical `paint()` functions in `post.js`, `project.js` and `topic.js`, plus one pair in `log.js` and `writing.js`. I grepped for those four lines (remove the old footer, attach the new one, apply the theme, run the reveal animation) and found them in 13 of the 19 layout files. Because of its threshold (at least 50 tokens by default), the tool reported only part of it. There is more than it says.
- The block in `apps/shunda/index.html` that duplicates itself is the dark-theme CSS variables, written once for the system setting and once for the manual toggle. That is how it has to be written: a false alarm.

## Signal two: complexity and function length (ESLint)

I did not add an ESLint config to the repository; I turned on three rules from the command line: `complexity` above 15, functions longer than 80 lines (not counting blank lines and comments), and nesting deeper than 4. Result: 91 complexity warnings, 19 long functions and 48 deep nestings. Of the 91 complexity warnings, 49 are in the mini-games.

At the top are `render` in `games/tiny-drive/game.js` (complexity 140, 189 lines) and `stepEnemies` (125). Outside the games, the highest are three validation functions in `tools/content.mjs`, `validate`, `validateAbout` and `validatePosts`, all around 60. lizard gave almost the same numbers for the same functions, so this is not an ESLint quirk.

After reading the code, I see the two differently. `render` draws everything in one frame. Comments split it into sections (sky, tiles, car, objects, clouds), and it is long but reads straight through. The validators are a long run of `bad(condition, message)` lines, one field check per line, and every `&&`, `??` and `?.` in a condition adds to the complexity score. The score looks like tangled logic; the code reads like a checklist. A high score does not mean hard to change.

## Signal three: where the changes land (git history)

Nothing to install here: count how many commits each file appears in. At the top are `core/README.md` (41 commits), `HumanTestList.md` and a few JSON files under `data/`. Those are docs and data, and changing them often is normal. Among code files, the most frequently changed is `tools/content.mjs` (24 commits).

Next, count which pairs of files keep changing in the same commit. `tools/content.mjs` changed together with `tests/content.test.mjs` 14 times, and with `data/site.json` 14 times too. That is healthy coupling: add a data field, and the validator and its test change with it. `layout/gallery.js` and `layout/project.js` changed together 9 times, which deserves a closer look; there may be something shared that has not been pulled out yet. I have not looked into it.

Two limits of this signal showed up in practice. First, this repository's public history starts from an import, with 203 files in the first commit, so it only reflects the recent stretch. Second, the deleted `lab/f-atlas/` folder still ranks near the top: counting history counts dead files too.

## Signal four: dependency direction (madge)

madge processed 61 files and found no circular dependencies. The direction is clean as well: 29 edges from `layout/` to `core/`, 11 from `tools/` to `core/`, and `core/` depends on nothing outside itself. The tool found nothing here, and that is a result too.

The 18 "orphan" files it reported are actually page entry points loaded by `<script>` tags in the HTML; madge only follows JS imports and cannot see them. It also skipped 4 files, because `tools/studio/app.js` imports with site-root paths like `/core/site.js`, which it cannot resolve. You need to know a tool's blind spots yourself.

## Stacking the signals

Any one signal on its own throws up plenty of false alarms. Stacked, they are more useful: code that is both complex and frequently changed is where every change pays interest. I took this idea from Adam Tornhill's writing on hotspots; what I use here is only the most basic version of it.

| Where | Complexity | Commits | My call |
| --- | --- | --- | --- |
| `render` in `tiny-drive` | 140 | 2 | Cold; leave it for now |
| validators in `tools/content.mjs` | ~60 | 24 | Hot, but the score is inflated by the checklist; watch the file length (1,137 lines) |
| WebGL engine shared by games | duplicated | 1–2 each | Real duplication, rarely changed; leave it |
| four closing lines in `layout/` | 13 copies | spread out | A candidate; pull it out next time the footer changes |

The most complex function is barely touched, so its debt is not charging interest right now. The most frequently changed file scores high but is not hard to read. Had I refactored by the complexity ranking alone, I would have started with the code that least needed it.

## All-in-one platforms

There is another class of platform that rolls all this up into a single "technical debt" figure. Take SonarQube: according to its documentation, each rule carries an estimated fix time in minutes, the total is the technical debt, and a day counts as 8 hours when it is shown in days. That debt is then compared with an estimated development cost to give an A-to-E maintainability rating. I have not run any of these platforms; the above is only the concept as their documentation describes it, and the rating thresholds may have changed between versions.

I would keep some scepticism. Converting every issue into minutes and adding them up looks precise, but this exercise already showed that two functions with the same complexity of 60, one a checklist and one possibly truly tangled, cost very different amounts to fix.

## How tools fit "vertical first, then horizontal"

My current understanding: a tool tells me **where to look**; a person decides **whether it is worth paying now**.

The rule from the previous piece was to abstract once something has repeated two or three times and the pattern is stable. Tools fill in the first half: they help me notice duplication and smells, including ones I would not have spotted myself, like the 13 copies of the closing lines or the two drifting `Geo` classes. The second half is questions no tool can answer. Will this code keep changing? Once it is pulled out, can each game still open on its own? Pay now, or pay next time I actually have to change it?

So I treat a tool's output as a list of things to look at, not a list of things to do. For debt marked "leave it for now", writing down the trigger, such as "if I build another 3D mini-game, move the engine into `games/shared/`", is more useful than pushing the score under a threshold.

## Try it yourself

Install the tools outside the repository so that reports and config files stay out of it:

```sh
mkdir -p ~/scratch/tools && cd ~/scratch/tools
npm init -y && npm i jscpd eslint madge
T=~/scratch/tools/node_modules/.bin
cd your-repo
```

Duplication:

```sh
$T/jscpd -f javascript,css,markup -i "**/node_modules/**,posts/**,assets/**" \
  -r console,json -o ~/scratch/out/jscpd .
```

Complexity and length (no config file; rules turned on from the command line):

```sh
$T/eslint --no-config-lookup \
  --rule '{"complexity":["warn",15],"max-lines-per-function":["warn",{"max":80,"skipBlankLines":true,"skipComments":true}],"max-depth":["warn",4]}' \
  core layout tools games playground tests
```

Files that change most, and files that change together:

```sh
git log --no-merges --format= --name-only | grep -v '^$' | sort | uniq -c | sort -rn | head -20

git log --no-merges --format='--%h' --name-only | awk '
  /^--/ { for (i in f) for (j in f) if (i < j) c[i " & " j]++; delete f; next }
  NF    { f[$0] = 1 }
  END   { for (i in f) for (j in f) if (i < j) c[i " & " j]++; for (k in c) print c[k], k }' \
  | sort -rn | head -15
```

Dependency cycles and orphans:

```sh
$T/madge --circular --extensions js,mjs core layout tools games playground
$T/madge --orphans --extensions js,mjs core layout games
```

After that comes the step that takes the most time and is worth the most: open the code each tool pointed at, read it piece by piece, and decide whether it is a smell, a false alarm, or a debt you can leave for later.
