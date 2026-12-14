Our lab has an internal server running a self-hosted Git service and the [research data platform](post:col-dp-1-workflow). It used to be kept alive by a few batch files and some manual steps: every service opened its own port to the network, guarded by firewall rules one by one; and backup had no reliable, verified procedure.

This post records how I re-planned it into a safer service architecture, and how I wrote it up so that the next person can take it over. The most important sentence of the conclusion first: **the design and the documents are done; the rebuild itself has not yet been carried all the way through on the production machine.** What is done and what is not are listed separately below.

(So as not to draw a map of this machine, the text gives no addresses, ports, hostnames, accounts or software versions, and does not say which protection is still unfinished. The design, decisions and acceptance are mine; much of the implementation of the documents and the tool was done with AI agents.)

## Starting point

One incident, a repository read error, made it clear that backup, the logs needed to investigate afterwards, and the way services were rebuilt were all less reliable than they should be. It was not one wrong setting; the whole machine was held together by people remembering steps.

That incident still has no root-cause conclusion. What I can do is make sure the next one does not happen under the same conditions.

## Goals and principle

The goals in three sentences: not open to casual attack from outside and no data leaking out; services only for authorised campus network ranges, with HTTPS on campus too; cut off external access.

Reduced to one principle: **one entry, layered source filtering, backends that listen on localhost only.**

## Options compared

**Keep one port per service and complete the firewall rules.** The smallest change. But each new service means another set of rules and another address for users to remember; and all protection rests on the firewall layer, so the moment a rule is deleted by mistake the backend is exposed directly.

**One reverse proxy as the only entry, routing by path prefix, with backends bound to loopback.** The firewall manages one entry, users remember one URL, and a new service is one more path on the proxy. The cost is that every backend has to know its own prefix, which is not free with some software.

I chose the second.

## Architecture

[![Target architecture of the lab server: one entry, three source fences, loopback-only backends, with supervision, an ops tool and backup](assets/posts/lab-server-rebuild/architecture.en.svg)](assets/posts/lab-server-rebuild/architecture.en.svg)

A request passes, from outside in:

1. **The host firewall (fence 1).** Only authorised ranges may reach the web entry.
2. **The reverse proxy (fence 2).** It terminates TLS, checks the source again, redirects all HTTP to HTTPS, then routes by path prefix to a backend.
3. **Backends bound to loopback only.** Three of them: the Git service, the research data platform and a task tracker. A test instance has also been prepared (same machine, same entry, a different prefix) and is not deployed yet.
4. **The application layer.** The research data platform has its own optional source check (fence 3), plus login.

"Backends listen on localhost only" is the most valuable line in this diagram. It stops the firewall from being the only line of defence; it is also the precondition for "headers forwarded by the proxy can be trusted", because nobody but the proxy can reach the backends.

**The network layer and the account layer are separate.** The firewall and the proxy decide "can you connect"; each service's own login decides "who you are and what you may do". Git always uses personal access tokens. When the platform pulls code from the Git service it uses a dedicated, restricted, read-only service account, never anyone's personal account.

## The two doors in the application layer

Fence 3 deserves a few more sentences, because it is my own code: I can change it and explain it. The platform has two doors of its own. The first is an IP fence at the very outside; even the login page and static files have to pass it. Its order is fixed: blocklist, then localhost, then allowlist; an empty allowlist means no restriction, so the platform starts with zero configuration; a badly written list fails immediately and is not saved. The second is login: a signed cookie (HMAC, cannot be tampered with), **one password per role**, so whichever password you type is the identity you get, and the quota for concurrent jobs counts "active jobs of that role", not people. The administrator can issue a temporary pass to an ordinary role: only its hash is stored, the plaintext appears once, it vanishes on expiry and can be revoked early. Underneath is one rule that is not a door: **the data-access layer has DELETE, DROP, TRUNCATE and ALTER closed for every role, the administrator included**, and that stays true after the SQL implementation is swapped.

![The permissions and identity table on the platform's help page: two doors, and what each of the four roles may do](assets/posts/lab-server-rebuild/help-two-doors.webp)

*The permissions and identity table on the platform's help page (a real screen). It is generated straight from the role table in the code, not copied by hand, so it cannot drift from the code.*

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

The restore steps are written up as well. Carrying "back up, then restore from the backup" all the way through on the production machine is the verification under way now.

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
- "Force-kill a process" is statically forbidden in the code: services are always stopped through their normal stop procedure, so the rebuild itself cannot damage data.

Every time the firewall, the proxy or the allowlist is touched, everything is tested again from three positions: the host itself, on campus, and a mobile network off campus.

## Six things learned the hard way

By 2026-12-04 the manual route of the rebuild had also been written up as three operating manuals (the step-by-step version is in [How to write the manual for the next person](post:server-setup-notes)). Six things in them were learned from mistakes or near-mistakes, and each has a reason that can be stated plainly:

1. **A source allowlist on port 80 does nothing.** On port 80 the proxy does one thing: redirect HTTP to HTTPS. But nginx's `return` executes in the rewrite phase, and the allow/deny of the access phase never gets its turn. The evidence is in the access log: hitting 80 from the host itself gets a 301, hitting 443 gets the 403. So 80 can only be guarded by the firewall, and the second fence really lives on 443.
2. **Verification has an order.** With both fences up, all an outside client sees is a timeout, which does not say who blocked it. So after the proxy is installed, the firewall is turned off briefly to verify the proxy alone (outside should get a 403), then turned back on to verify both together (outside should time out). Before the proxy exists nothing listens on 80 or 443, so even the firewall cannot be tested; the manual's answer is a temporary listener on 443, stopped after the test. This item came from a misjudgement: in August I had concluded that "the campus network makes the host firewall ineffective"; re-enabling the firewall and retesting overturned it. Drop one of the three test positions and you reach that kind of conclusion.
3. **The allowlist lives in three places and they change together.** The firewall, the proxy configuration, and the platform's config file (or the copy edited on the web page). Change one and miss two, and the symptom is a different error page; the manual has a table of "what you see means which fence".
4. **A backup must carry a completion marker.** The marker file is written only when everything succeeded, and a backup without it must not be used; next to it goes a manifest of software versions, the package list, firewall rules and service settings, which the restore follows for versions.
5. **Restore is seven fail-stop stages.** Preflight, prerequisite software, files back in place, Python environment, firewall, service registration, overall check; any failing stage stops, and after the fix the same command runs again; a check-only mode that changes nothing exists separately.
6. **Maintenance needs a periodic checklist.** Weekly: status and the latest backup; monthly: a check-only restore of the copy moved off-site; quarterly: rotate tokens and passwords; every six months: a restore rehearsal on the standby machine. One sentence from the manual: a backup that has never been rehearsed is only "should be restorable".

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

- **The design and the handoff book are done; the rebuild has not yet been carried all the way through on the production machine.** What is under way now is verifying the rebuild on the production machine, and running "back up, then restore from the backup" end to end. Until then I cannot say "the migration is complete", nor that the backups are reliable.
- The handoff book still has items to do and to decide, each numbered and labelled with a status; because this machine is in use, their content is not listed here.
- The test instance is only a prepared configuration, not deployed yet.
- The incident at the starting point has no root-cause conclusion.
- 26 pages of the three operating manuals are labelled "untested", and the rehearsal record is blank; that is the itemised list for the first bullet above.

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
- The ops tool is about 13 thousand lines; 626 assertion calls, which is a static count that I did not execute; all 26 non-merge commits carry an AI co-author trailer; the git history spans only two days (project inventory record).
- Three operating manuals, 56 + 15 + 12 pages, 26 of them labelled "untested"; a 673-line ops script with five modes (2026-12-04, counted in the text export).
- On the control-plane side: about 31 thousand lines, 1,091 test functions (a count, not a pass count), 50 decision records, a policy table of 24 categories and 77 rules, a 15-second reconcile cycle, a 60-second identity assertion (project inventory record, static re-check).

## What a senior engineer would ask

**The backends are bound to localhost. Why three fences as well?**
Each stops a different mistake: a firewall rule deleted in error, a proxy setting written wrong, the application being hit directly. Any single one can be broken during some maintenance.

**Aren't path prefixes a nuisance?**
Yes. Every backend has to know its prefix, and browser login flows can fail under a sub-path, which is why Git always goes through personal tokens. What it buys is one entry, one allowlist and one certificate.

**Why not trust the progress file?**
My reasoning: between two runs the machine's state may have been changed by hand. Re-verifying earlier stages before each step costs some speed and buys a tool that will not carry on from a wrong premise.

**Why not block port 80 on the proxy?**
Because it cannot be done there: the redirect runs before the source check. Rather than leave a rule that looks useful, it is better to state that 80 is guarded by the firewall alone. A rule that looks useful and does nothing is the hardest thing for the next person to debug.

**The rebuild is still being verified on the production machine. Does any of this count?**
The design and the documents count; "the rebuild is finished" does not. That is why every route in the handoff book carries a status (being verified, not verified, not tested) rather than being written up as done.
