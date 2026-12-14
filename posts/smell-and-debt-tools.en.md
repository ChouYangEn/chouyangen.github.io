In [Vertical First, Then Horizontal](post:vertical-then-horizontal) and [Leaving Technical Debt on Purpose](post:tech-debt-deliberate) I said to refactor once the same thing has repeated two or three times and a stable pattern or some code smells have appeared. I left two questions open: how do you actually *see* a smell, and when does "technical debt" stop being a careful choice? You get used to the shape of your own code, wrong foundations breed wrong coupling, and duplication spread across different folders is easy to forget.

This piece opens a small series and does three things: it collects the bad smells and negative patterns I run into in practice; it explains what the signals tools give you can help with, and how they mislead; and it answers the second question: debt left on purpose should not be terrible code either. The next two pieces each go one direction further.

## Scope

The examples of smells and negative patterns are generic rewrites that point at no particular project, company or colleague; many are things I have written, or nearly written, myself. As for tools, I have only run them a few times on this site's own repository, never long-term on a team project, so I describe kinds of signal and the ways they misled me, and recommend no particular tool.

Three terms, kept apart so they do not blur:

- **Bad smell**: a symptom in the code. It is not necessarily wrong, but it often points at something deeper, such as a function so long nobody wants to read it. You have to read the code to know whether there is a real problem.
- **Negative pattern**: a way of working that keeps recurring and usually gets more expensive, such as copy-pasting and then editing each copy separately. It is bigger than one smell, with causes and typical consequences.
- **Technical debt**: a simplification chosen now that you will have to come back to. The key word is chosen: you know what you owe.

The series sits between two positions: do not over-engineer in pursuit of perfection, and do not use "technical debt" as an excuse to let code rot.

## Common bad smells in practice

These are the ones I see most, each with the signal that usually lights up first (the signals are covered in the next section):

- **Long functions that do everything.** One function reads config, queries data, computes, builds the view and writes logs. Complexity and length light up together. The problem is not the line count; it is that changing any one of those things means understanding the other four first.
- **Copy-pasted logic that slowly drifts.** The same calculation copied to three places, one copy with a bug fix and two without. Duplication detection finds it, but cannot tell deliberate duplication from duplication that has started to drift, and the latter is the landmine.
- **Hidden global state.** Mutable module-level variables, Singletons reachable from anywhere, functions that quietly mutate their arguments. Tools rarely report this directly; you usually find out when tests are hard to write or a change in call order breaks things.
- **Over-coupling and tangled dependency direction.** Low-level modules importing high-level ones, two modules importing each other, every change to one file dragging three others along. A dependency graph shows the cycles; git's "changed together" ranking exposes files that are always tied.
- **Shotgun surgery.** Adding one field means touching seven files: model, validation, serialisation, view, tests, docs, config. It is the other face of the previous item, and git history shows it most easily.
- **Magic numbers and strings used as types.** `if status == 3`, `if kind == "vip2"`, scattered everywhere and defined nowhere. Lint rules catch some; the rest takes reading.
- **Swallowed errors.** An empty `catch`, `except: pass`, returning `None` on failure and letting the caller guess. Tools catch the syntactically empty catch, not the "returned a normal-looking default".


## What four kinds of signal can tell me

Tools can help you see smells. Here they are by kind of signal, each with the way it misled me when I ran it on my own repository:

- **Duplication detection** (jscpd and similar): finds identical or similar fragments, but cannot tell deliberate duplication from duplication that has started to drift. Repeated page headers that exist so every page opens on its own are often false alarms; the same calculation copied three times, one copy with a bug fix, is what to look at. It also has a threshold, so smaller duplicates slip through.
- **Complexity and function length** (ESLint rules, lizard and similar): a high score does not mean hard to change. A long run of one-field-per-line checks scores high because every `&&` and `??` counts, yet reads like a checklist. A function with an ordinary score but state mutated all over the place is the one that is actually hard to follow.
- **Version history** (`git log` is enough): files that change often, and files that change together. Adding a data field and changing its validation and test in the same commit is healthy coupling; two unrelated files that always change together deserve a look. Limits: history may be truncated, and deleted files still get counted.
- **Dependency direction** (madge and similar): circular dependencies, and low-level modules depending on high-level ones. Finding nothing is a result too. Know its blind spots: entry points loaded from HTML look like orphans, and unusual import paths may not resolve.

What they share: a signal only says where to look. Whether it is a smell, a false alarm or debt you can leave takes someone reading the code. The actual commands are at the end, under "Try it yourself".

## Stacking the signals

Any one signal on its own throws up plenty of false alarms. Stacked, they are more useful: code that is both complex and frequently changed is where every change pays interest. I took this idea from Adam Tornhill's writing on hotspots, and I use only the most basic version: take the top twenty by complexity and the top twenty by number of commits, intersect them, and read what is in the intersection first.

Refactor by one ranking alone and you tend to start with the code that least needs it: the most complex function may not have been touched in six months, so its debt is not charging interest, while the most frequently changed file may score high and still read like a plain checklist.

[![Stacking signals: only the intersection of complexity × churn gets opened first](assets/posts/smell-and-debt-tools/ink-hotspot.en.svg)](assets/posts/smell-and-debt-tools/ink-hotspot.en.svg)

## All-in-one platforms

There is another class of platform that rolls all this up into a single "technical debt" figure. Take SonarQube: according to its documentation, each rule carries an estimated fix time in minutes, the total is the technical debt, and a day counts as 8 hours when it is shown in days. That debt is then compared with an estimated development cost to give an A-to-E maintainability rating. I have not actually used one of these platforms to deal with a problem; the above is only the concept as their documentation describes it, and the rating thresholds may have changed between versions.

I do think the mindset behind them, managing technical debt actively, is well worth spreading: once the debt is listed and has a number, it is harder to pretend it is not there. But I keep some scepticism about the number itself. Converting every issue into minutes and adding them up looks precise, but two functions with the same complexity of 60, one a checklist and one possibly truly tangled, cost very different amounts to fix.

## Debt left on purpose is still not terrible code

This is the point I most want to make clear. "It is technical debt, we will pay it back" is handy because it explains almost anything. But the more I look, the more deliberate debt and plain bad code can look identical from outside; the difference is what the writer did at the time.

The questions I use to tell them apart for now. The first three are the three conditions for "deliberate" from [the previous piece](post:tech-debt-deliberate): chosen, written down, with a time to repay. The last three are what I have added since:

- **Were alternatives compared?** Good deliberate debt compared at least two approaches and picked the simpler. Bad code took the first idea.
- **Can you give the reason?** One sentence on why this is enough for now. If you cannot, it probably was not thought through.
- **Is there a repayment trigger?** Written down, such as "when a third place needs this, pull it out" or "past ten thousand records, change the approach". Debt with no trigger is really a permanent design.
- **Does it have a boundary?** The simplification stays in a small area, such as inside one module or one piece of implementation; the interface and architecture stay clear, and failures are still visible. Bad code lets the problem spread outward into callers, into data, into other modules, until it is a global problem.
- **Is the cost visible?** When it gets expensive, something tells me: a test fails, a log warns, a metric crosses a line. Debt whose interest is invisible tends to be found last.
- **Is the floor held?** Deliberate debt can be simple, rough, support only one case; it should not drop correctness, error handling or basic readability.

Two generic examples. A small tool needs configuration. The good version hard-codes a constant table in one file with a comment: "two environments for now; switch to a config file when a third appears", and missing fields fail loudly. The other version reads environment variables separately in five functions, carries on with an empty string when one is missing, and nobody remembers the defaults. Both "skip the config system for now". The first owes a visible debt; in the second nobody knows how much is owed.

I do not want to draw the line too hard. Prototypes, one-off scripts and ideas to be tested by tomorrow can be rough on purpose; what you can write down there is "this is throwaway". What turns it into a problem is usually that the throwaway thing never got thrown away.

## How tools fit "vertical first, then horizontal"

My current understanding: a tool tells me **where to look**; a person decides **whether it is worth paying now**.

The rule from those two pieces was to abstract once something has repeated two or three times and the pattern is stable. Tools fill in the first half: they help me notice duplication and smells, including the ones I have stopped seeing in my own code. The second half is questions no tool can answer:

- **Will this code keep changing? Once it is pulled out, will callers be harder to follow?**
- **Pay now, or pay next time I actually have to change it? If I leave it, where will the cost and interest show up?**

So I treat a tool's output as a list of things to look at, not a list of things to do, and write down myself what the tools cannot catch. Debt I decide to leave after reading gets marked explicitly, with its trigger written down, and goes through the questions above once more. Done that way, most engineering trade-offs at least have a reason you can state, which is more useful than pushing the score under a threshold.

If I keep one sentence from this piece, it is this: **debt "left for now" has to have been looked at, chosen and written down.** If something stays only because nobody wants to touch it, that is not deliberate debt; it just has not failed yet.

## Try it yourself

These are the commands I ran on my own site's repository; swap the directory names (`core`, `layout` and so on) for your own. Install the tools outside the repository so that reports and config files stay out of it:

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

## The next two pieces

This one only sets the scope and the yardstick. The next two:

- [Habits That Drag a Team Down](post:smell-2-team-habits): from the team-management side, a few things junior and mid-level engineers commonly do in their workflow that cost the team the most.
- [Misusing Advanced Syntax and Design Patterns](post:smell-3-pattern-misuse): more advanced syntax and architecture, and design patterns used for the wrong reasons.
