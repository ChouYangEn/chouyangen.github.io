This is me sorting out my thinking, not a tutorial. A partner and I are about to merge our projects and develop together. We each have our own way of working, and neither of us has used GitHub Actions much. Somewhere in our discussions I realised I was already convinced: CI/CD is worth setting up from the start, and worth setting up properly. This post records why I think so, and roughly what I think "properly" looks like.

First, where I stand. I know what CI/CD does and why it exists, and I have seen and used pipelines other people built, but I have never maintained a large pipeline myself. Where I get into GitHub Actions details below, I keep what I am sure of separate from what I only know as a concept.

## What I have seen

At a game company I worked for, the team used Jenkins. Once the game was ready you pushed, and it checked things automatically, built the APK or the iOS app, and then published it to the store. I was on the user's side of that: I did not build the pipeline, I just pushed code every day and watched it run.

I did not think much of it then. Looking back, its real value was that nobody had to remember the steps for building and releasing. There was no "who forgot to bump the version this time" and no "the build from my machine is different from yours", because everyone took the same road, and that road did not live in any one person's head.

## The pitfall a friend warned me about

Recently a friend introduced me to Docker and pointed out that CI/CD can build the image directly, instead of building it on your own machine and uploading it. With CI and CD chained together, GitHub handles this well.

He also shared a pitfall he had hit. At first, every push made GitHub run the full set of checks and a full build, even when only one line of documentation had changed, and a lot of Actions minutes went up in smoke. What they ended up doing was to set up the workflow in the `.github/` folder so that it first looks at which files the change touched: if only docs changed, no rebuild and no deploy; only changes to core code run the full build and release.

That made something click for me. CI/CD is not "run everything on every push". It is **writing down the decision of which change should lead to what**. Written well, it saves money and time. Written badly, it is a very expensive on/off switch.

## CI/CD is an engineering investment

I want to push for it not because it is fashionable, but because it pays off especially well for any team of two or more.

First, it takes the process off people's shoulders. The two of us work differently: when to run tests, how to build, how to ship, each of us has our own way. Rather than trying to convince each other, we can write down "what always happens after a push" as a file in the repo. **What we argue about is how that file should read, not whose habits are right.**

Second, it surfaces mistakes earlier and more cheaply. If tests fail, the PR turns red; nobody has to find out after the deploy.

Third, it stays. The configuration in `.github/workflows/` goes into version control with the code, so who changed what, and why, is in the commit history. A new person can read that file and know how this project ships.

The cost has to be counted too: it takes time to write at first, for a while it is slower than doing things by hand, and when it breaks someone has to understand it. But these are one-off costs, and in return nobody has to think about it on every push after that.

## What should trigger what

I now think a good pipeline is less about how complete its steps are and more about each kind of change going to the right place.

[![After a push, first look at which files changed: docs only stops there; core code runs the cheap checks, and only if they pass on the main branch does it build the Docker image and release](assets/posts/ci-cd-for-small-teams/trigger-flow.en.svg)](assets/posts/ci-cd-for-small-teams/trigger-flow.en.svg)

- **Keep cheap checks apart from expensive builds.** Linting and unit tests are usually quick and should run whenever code changes. Building the image, packaging and deploying are slow and eat minutes, so they run only when needed. Once they are separate, the cheap part can run every day without worry.
- **Docs-only changes do not rebuild the image.** When the README or something under `docs/` changes, nothing in the image changes, and rebuilding it is pure waste.
- **Only core changes reach a release.** And only from the right branch (for example `main`); a PR gets checked, not released.
- **Expensive steps come after cheap ones.** If the checks fail there is no need to build, so the most expensive stage is spent only on versions that are likely to work.
- **The pipeline definition lives in the repo.** Not on someone's machine, not in checkboxes on some web dashboard, but in a file everyone can see and change through a PR.

## The dumb, common bugs

None of these is hard. The hard part is not thinking of them at the start.

**Everything in one run.** Checks, build and deploy in a single job, so every change runs from start to finish. It is the quickest thing to write at first, but as the project grows every wait gets longer and the minutes keep burning.

**Editing docs triggers a full Docker rebuild.** This is exactly my friend's pitfall. Fix a typo, get a complete image build, maybe even a deploy. Without path filtering this happens every day.

**The game-development version of the same thing.** I only know this part as a concept, but the logic is the same and the cost is higher. A game often ships to several platforms at once, and building for each one is slow and heavy on machines. Building every platform on every push, or sending a build from the wrong branch to the store, wastes more than time. So "who can trigger a release" is usually much stricter than "who can trigger checks", for example only a specific branch or a version tag produces an official release.

## A minimal example

Below is an illustrative workflow, only there to show the ideas above. It has not been run on a real repo. I checked that a YAML parser can read it, but the commands and paths need to be replaced with your own.

```yaml
# .github/workflows/ci.yml (illustrative)
name: ci

on:
  push:
    branches: [main]
    paths-ignore:
      - "docs/**"
      - "**.md"
  pull_request:
    paths-ignore:
      - "docs/**"
      - "**.md"

# Several pushes to the same branch: keep only the latest run
concurrency:
  group: ${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: true

jobs:
  check:            # cheap: runs whenever code changes
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: ./scripts/check.sh      # lint + unit tests; use your own command

  image:            # expensive: only after checks pass, only on main
    needs: check
    if: github.event_name == 'push' && github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: docker build -t app:${{ github.sha }} .
      # pushing to a registry and deploying are left out
```

It maps onto the points above: `paths-ignore` means a push or PR that only touches docs does not run at all; `check` always runs; `image` waits for `check` to pass (`needs`) and builds only on a push to `main` (`if`); `concurrency` cancels older runs on the same branch once a newer push supersedes them.

A few things I remember but did not go back and confirm against the official docs this time. Check them yourself before relying on them:

- For a single event, I believe you cannot use `paths` and `paths-ignore` together; it is either an allow list or an ignore list.
- If the repo has required status checks, a workflow skipped by path filtering may leave a PR stuck waiting.
- When a version tag triggers the release, path filters behave differently from branch pushes, so it is better to put the release in its own workflow.

## What I know and what I don't

What I am sure of is the direction: the process lives in the repo, cheap and expensive steps are kept apart, docs changes do not trigger builds, and releases come only from the right place. I got there from what I have seen and used, and from hearing about someone else's pitfalls.

What I do not know yet is what happens at scale: how to set up caching so it actually saves time, how to schedule builds for several platforms, how to manage secrets and deploy permissions safely. I do not want to pretend to know these. Once we are actually running it and hit them, I will write about them.

The plan from here is simple. Start with a workflow that only runs checks, so both of our PRs go through the same process. Once that is stable, add the Docker build and the release. Let the process do the talking first, then decide whose habits need to change.
