Our lab has an internal server running a self-hosted Git service and the [research data platform](post:col-dp-1-workflow). It used to be kept alive by a few batch files and some manual steps: every service opened its own port to the network, guarded by firewall rules one by one; a backup script had been written, but it had never run to completion and was not scheduled.

This post records how I re-planned it into a safer service architecture, and how I wrote it up so that the next person can take it over. The most important sentence of the conclusion first: **the design and the documents are done; the rebuild itself has not yet been carried all the way through on the production machine.** What is done and what is not are listed separately below.

(So as not to draw a map of this machine, the text gives no addresses, ports, hostnames, accounts or software versions, and does not say which protection is still unfinished. The design, decisions and acceptance are mine; much of the implementation of the documents and the tool was done with AI agents.)

## Starting point

One incident, a repository read error, exposed three gaps at once:

- There was no usable backup.
- The Git service wrote no log to a file, so afterwards there was no way to see what had happened.
- The script that rebuilt a service force-killed processes.

That incident still has no root-cause conclusion. What I can do is make sure the next one does not happen under the same conditions.

## Goals and principle

The goals in three sentences: not open to casual attack from outside and no data leaking out; services only for authorised campus network ranges, with HTTPS on campus too; cut off external access.

Reduced to one principle: **one entry, layered source filtering, backends that listen on localhost only.**

## Options compared

**Keep one port per service and complete the firewall rules.** The smallest change. But each new service means another set of rules and another address for users to remember; and all protection rests on the firewall layer, so the moment a rule is deleted by mistake the backend is exposed directly.

**One reverse proxy as the only entry, routing by path prefix, with backends bound to loopback.** The firewall manages one entry, users remember one URL, and a new service is one more path on the proxy. The cost is that every backend has to know its own prefix, which is not free with some software.

I chose the second.

## Architecture

![Target architecture of the lab server: one entry, three source fences, loopback-only backends, with supervision, an ops tool and backup](assets/posts/lab-server-rebuild/architecture.en.svg)

A request passes, from outside in:

1. **The host firewall (fence 1).** Only authorised ranges may reach the web entry.
2. **The reverse proxy (fence 2).** It terminates TLS, checks the source again, redirects all HTTP to HTTPS, then routes by path prefix to a backend.
3. **Backends bound to loopback only.** Three of them: the Git service, the research data platform and a task tracker. A test instance has also been prepared (same machine, same entry, a different prefix) and is not deployed yet.
4. **The application layer.** The research data platform has its own optional source check (fence 3), plus login.

"Backends listen on localhost only" is the most valuable line in this diagram. It stops the firewall from being the only line of defence; it is also the precondition for "headers forwarded by the proxy can be trusted", because nobody but the proxy can reach the backends.

**The network layer and the account layer are separate.** The firewall and the proxy decide "can you connect"; each service's own login decides "who you are and what you may do". Git always uses personal access tokens. When the platform pulls code from the Git service it uses a dedicated, restricted, read-only service account, never anyone's personal account.

## Secrets

The rules are few, and each exists so that "the documents can safely be shown to people":

- Secrets live only in each service's config file, and config files are not in version control.
- Documents and templates list only the names of variables, never values.
- The config checker prints only "which one, and why it is wrong", never a value; the ops tool's log masks passwords.
- Production and test instances use different login-signing keys.
- Credentials go in a config file, not in a URL.

## Supervision and backup

Services are registered as system services through a service wrapper; programs managed that way restart automatically when they exit.

Backup is done by the ops tool in a designed order: take an inventory of versions, copy the parts that need no downtime, then briefly stop the services that have a database and copy the data, and finally **verify that the backup set is complete before marking it "done"**. Only the latest 7 are kept, and it refuses to write to the system disk.

The steps of a restore drill are written and labelled "not tested".

## Migration order and the way back

The order for moving to a new machine is arranged so that "any failing step can be backed out":

1. Prepare the new machine first, without touching the old one.
2. Announce downtime; the old machine stops accepting writes.
3. Copy the data and confirm zero failures.
4. Restore and start on the new machine.
5. Switch the address (coordinated with the network administrators).
6. Acceptance.
7. Keep the old machine, offline, as the way back.

Two accompanying disciplines: **do not upgrade while migrating**; and before changing any setting, back up the original file and reload only after a syntax test passes.

## Thirteen steps, folded into five stages that re-check themselves

A manual rebuild is 13 steps: take the data along, basic settings, install software and restore the Git data, fetch the platform code and its environment, certificates, Git service settings, platform settings, proxy settings, register services, firewall, Git remotes and tokens, overall verification, and final corrections.

Thirteen steps followed by hand are easy to get wrong. So there is also an ops tool that folds the main line into 5 fixed stages: environment, platform code, Git service, reverse proxy, service registration. The order itself is design: the entry opens only after the backends are ready; automatic start is set last, so that an error is not hidden by an automatic restart.

A few rules of the tool:

- **Stages cannot be skipped.** Before each step it re-verifies, live, the completion conditions of every earlier stage. It does not trust a progress file.
- **Actions are idempotent.** Running again does no damage.
- **Third-party installers are pinned by SHA-256**, all 6 of them.
- A snapshot is taken before switching a service, and a failure rolls back automatically.
- "Force-kill a process" is statically forbidden in the code, which answers the third gap at the starting point.

Every time the firewall, the proxy or the allowlist is touched, everything is tested again from three positions: the host itself, on campus, and a mobile network off campus.

## The handoff book

Harder than the architecture is making it something the next person can take over. I split it into three pieces, each doing one job:

- **The handoff book says "why".** Five parts, 20 chapters: understanding the system, rebuilding and moving, daily operations, the rest (FAQ, incident log, the master to-do list, the test matrix), and the installation tool and review results.
- **The guide says "how".** One step per page, each page with the same four boxes: what to do, where to run it, the expected result, what to do if it fails.
- **The ops tool automates the steps.**

A few ways of writing I will use again:

- 13 design decisions, each with the same four columns: decision, alternatives, why, cost.
- "Current state" and "recommended target" are always written separately. There are only five status labels: done, to do, to decide, investigating, to fill in. Where there is no basis the text says "to fill in" and does not guess.
- Above every command it says "on which machine and in which shell".
- 51 FAQ entries and 4 incident records.
- Another model was asked to review the guide and the handoff book independently, and every finding is listed with its disposition. The result: 1 blocking, 15 important, 24 minor; for all three operating routes the conclusion was "usable with conditions".

## What is not done

This section matters as much as the ones before it.

- **The ops tool has not yet been fully installed on a real server.** The current priority is verifying "back up, then restore from the backup"; the migration route is labelled "being verified" and the other routes "not verified". I cannot say "the migration is complete".
- **Scheduled backups and a restore drill on the production machine are not done.** A tool being ready is not the same as a backup existing.
- **There is no automatic alerting.** Monitoring is currently a manual "five-step health check": are the services running, are the backends bound to localhost only, is the firewall profile on, one round of requests from the host itself, and whom the proxy has blocked recently.
- The test instance is only a prepared configuration, not deployed; it still shares some external accounts and keys with production, which is listed in the risk table.
- The network layer and several service settings still have items to do and to decide. They are numbered in the handoff book (52 to do, 18 to decide, 20 pieces of system information to fill in); their content is not listed here.
- The incident at the starting point has no root-cause conclusion.

## The same principles in another setting

I have another project for my own use: a service control plane on a personal computer. To be clear: **it is not deployed on this lab server**, and the two sets of documents do not refer to each other. It is here because the two are answers to the same principles under different conditions.

What they share: backends on localhost only, a single entry, layered defences, documents that hold only variable names.

Where they differ is "what is trusted":

| | Lab server | Personal control plane |
|:--|:--|:--|
| Users | Several people, on campus ranges | One person |
| Inbound | A web entry open to authorised ranges | No inbound port at all; only a tunnel dialled outwards |
| Basis of trust | Network location: an allowlist of source ranges | Identity: the gate checks a one-time ticket, drops any incoming identity headers, then issues a short-lived Ed25519 identity assertion |
| Routing | One proxy, by path prefix | Each share has its own random URL and its own gate |
| Adding a service | One more path on the proxy | The service ships a declaration file; approval is pinned to the declaration's fingerprint, and changing the start command sends it back to pending |

The former trusts network location; the latter does not, and verifies identity instead. It also writes down the risks it deliberately accepts: the tunnel provider can see plaintext; the approval fingerprint does not cover the code itself; it is for one person, with no SLA.

## Numbers

- 3 source fences; 3 backend services plus 1 prepared, undeployed test instance (handoff book).
- 13 design decisions, a 13-step rebuild, 5 fixed stages, 20 chapters, 51 FAQ entries, 4 incident records (handoff book).
- The guide has 38 pages and 7 routes (guide).
- The access-control verification script passed all 80 checks, run on the host itself (handoff book).
- The ops tool is about 13 thousand lines of PowerShell; 626 assertion calls, which is a static count that I did not execute; all 26 non-merge commits carry an AI co-author trailer; the git history spans only two days (project inventory record).
- On the control-plane side: about 31 thousand lines, 1,091 test functions (a count, not a pass count), 50 decision records, a policy table of 24 categories and 77 rules, a 15-second reconcile cycle, a 60-second identity assertion (project inventory record, static re-check).

## What a senior engineer would ask

**The backends are bound to localhost. Why three fences as well?**
Each stops a different mistake: a firewall rule deleted in error, a proxy setting written wrong, the application being hit directly. Any single one can be broken during some maintenance.

**Aren't path prefixes a nuisance?**
Yes. Every backend has to know its prefix, and browser login flows can fail under a sub-path, which is why Git always goes through personal tokens. What it buys is one entry, one allowlist and one certificate.

**Why not trust the progress file?**
My reasoning: between two runs the machine's state may have been changed by hand. Re-verifying earlier stages before each step costs some speed and buys a tool that will not carry on from a wrong premise.

**The tool has never been installed on the production machine. Does any of this count?**
The design and the documents count; "the rebuild is finished" does not. That is why it is written in three states, being verified, not verified and not tested, rather than as done.
