On 2026-12-04 I handed over three manuals: rebuild from scratch, 56 pages; restore from backup, 15; daily maintenance, 12. The reader is not me but the next person to take over this lab server: someone who can use PowerShell, has never seen this machine, and may be doing it after I have left. The [previous post](post:lab-server-rebuild) is about why it was designed this way; this one is about how the steps are ordered, how the manuals are written, and which parts have not been tested. By the rule of that post, no addresses, hostnames, accounts or versions appear here.

Two routes first: the ops tool in the previous post folds the rebuild into five automated stages, the **automatic route**; these three manuals are the **manual route**, for when the tool will not run, or when the person taking over wants to understand every step first. The order is the same on both routes; the manual route adds "verify each stage before moving on".

## Who the reader is decides the page layout

Every page of the manuals does one thing, in four fixed boxes: what to do, where to run it, the expected result, what to do if it fails. Above every command it says on which machine and in which shell. The green box at the foot of the page is "expected result", the red one is "if it is not".

One more label: **untested**. Some steps in the manuals were derived from reading the code or the official documentation and were never run on the production machine; such pages are marked "not tested on the production machine" outright. Across the three manuals, 26 pages carry that label (counted in the text export; close to a third of 83 pages). Whoever takes over sees the label and knows that page has to be verified rather than copied.

## Six stages, each verified before the next

[![A six-stage rebuild: stage 0 backup, then firewall, reverse proxy, Git service, platform, external projects, test from outside machines, each with what to do and how to confirm, and a verification gate before the next stage](assets/posts/server-setup-notes/ink-six-stages.en.svg)](assets/posts/server-setup-notes/ink-six-stages.en.svg)

The order is firewall, reverse proxy, Git service, platform, external projects, test from outside machines, with a stage 0, backup, in front. Why this order: **close the door first, then move things in.** The firewall comes first because the moment it is up it shields everything not yet installed; the reverse proxy second because it is the only entry; the backends last, and since every backend listens on localhost only, nothing is exposed at the moment it is installed.

Each stage has two boxes: what to do, and how to confirm. Confirmation is written as observable facts: the firewall engine is running and all three profiles are on; the login page returns 200; the port is bound to loopback only; a repository can be fetched with a personal token and must fail without an account. There is no sentence of the form "it should be fine now".

The firewall and reverse-proxy stages use one particular technique: **verify each on its own, then together.** The reason is that with both fences up, all an outside client sees is a timeout, which does not say who blocked it. So once the proxy is installed, the firewall is turned off briefly to verify the proxy alone (outside should get the proxy's 403 page), then turned back on to verify both together (outside should time out). The firewall goes back on immediately afterwards; this step is done only on a new machine that is not yet live.

There is an even earlier problem: during the firewall stage the proxy is not installed yet, nothing listens on 80 or 443, and "does the firewall let traffic through" cannot be tested at all. The manual's answer is a temporary PowerShell TcpListener on 443, which must be stopped after the test. That page carries the untested label.

## What a block looks like: reading the symptom to find the fence

This is the page I estimate gets opened most often. The three fences and the backend each block in a different way:

| What you see | What it means | Where to look |
|:--|:--|:--|
| Timeout | The packet was dropped by the firewall | Firewall rules |
| Connection refused | The packet arrived, but nothing listens on that port | Whether the service is up |
| The proxy's 403 page | Reached the reverse proxy; the source is not on the allowlist | The proxy's allow list |
| Plain-text 403 "source IP not in the allowed range" | Past the proxy; blocked by the platform's own IP fence | The allowlist in the platform's config file |
| 502 | The proxy is alive, the backend does not answer | The backend service |

With this table, "can't connect" turns into "which fence" within five minutes.

## One script, five modes

All daily maintenance goes through one PowerShell script (673 lines) with five modes: `status`, `backup`, `restore -Check`, `restore` (optionally with `-TestIp`), and `services`. Run without arguments it shows a numbered menu. Why one script rather than five: the person taking over has to remember one file name, and the menu is documentation in itself.

A few design rules:

- **A backup must write a completion marker.** Check the repositories, stop the services that hold a database, copy, let the services come back; only when everything succeeded is a marker file written, and a backup without the marker must not be used. Next to it goes a manifest: software versions, the Python package list, firewall rules, service settings. On restore, versions follow the manifest.
- **`restore -Check` changes nothing.** It only verifies whether this backup is usable and what this machine is missing.
- **Restore is seven stages with fail-stop.** Preflight, prerequisite software, files back in place, Python environment, firewall, service registration, overall check; any failing stage stops, and after the fix the same command is run again. The backup itself is read-only, so a rerun cannot damage it.
- **`-TestIp` lets the rehearsal run on another machine.** It does four things: replaces the address in the config files with the rehearsal machine's, adds exactly one entry for it to the proxy's allow list, regenerates the certificate, and adds exactly one firewall rule for it. On the production machine the flag is never used.

To be stated honestly: **as of the handover, this script had not been run on the production machine**, and the first page of the manual says "rehearse on the standby machine first".

## A test instance: two of everything

To put a test instance on the same machine, the rule is two of everything: two copies of the code, two ports, two path prefixes, two service names, two login-signing keys, two copies of the data; the entry is the same 443, with no extra rules. The manual also lists four risks with their status: one wrong line connects to production data (to fill in: both sides currently share the same writable database account), cookie path conflicts (to confirm), automatic updates hitting production (to confirm), whether the data copy should be anonymised (to decide). The whole scheme is not deployed.

## A dedicated read-only account plus a token

When the platform pulls external projects' code from the Git service it uses a dedicated read-only account and its token, written in the platform's config file. Why not the operating system's credential manager: first, the browser OAuth flow does not know about the path prefix and ends in a 404; second, the service runs as the system account and cannot see credentials stored by the administrator account.

Something that actually happened: on 11-25 it turned out an external project was registered with a folder path on the development machine instead of a URL, so it broke the moment the machine changed. The manual therefore requires every registered entry to be a URL, and attaches a "things that will suddenly break" list: a certificate change, a revoked token, an address change, a new repository without read permission. Each entry has its symptom and its fix.

## The periodic checklist, and the blanks left on purpose

| How often | What to do | What you must see |
|:--|:--|:--|
| Weekly | Run `status`; look at the latest backup | All pass; the latest is under 2 days old and has the completion marker |
| Monthly | Run `restore -Check` on the copy moved off-site; certificate expiry; system-drive free space | All pass; more than a year left; more than 10 GB |
| Quarterly | Decide whether the token and the role passwords should be rotated | If rotated, update the config file and restart |
| Every six months | A full restore rehearsal on the standby machine | The rehearsal record is filled in |

One sentence in the manual matters more to me than the whole table: **a backup that has never been rehearsed is only "should be restorable".**

Several cells of the handover checklist are marked "to fill in": where the installers are kept, where backups are moved to, where passwords and tokens are stored, the date and result of the last rehearsal. I left them blank on purpose, because only the person responsible knows them; the manual says "fill these in before you leave". The rehearsal record is also blank: as of 12-14, no restore rehearsal has been done.

## How the manuals were written

The text of the three manuals was generated by AI agents and reviewed by me. Every page cites its source: which section of the handoff book, which config file, which live test. Anything not tested is labelled "untested"; anything derived from reading the code is written as "inference from the code".

One misjudgement stayed in the incident log: in August I had concluded that "the campus network makes the host firewall ineffective"; later the firewall was re-enabled and retested, and the conclusion was overturned. The manual states the retested conclusion, and the misjudgement itself stays in the incident log, not deleted. It is also where the rule "whenever the firewall, the proxy or the allowlist changes, test from the host itself, a campus machine and a mobile network off campus" comes from: drop one of the three positions and you reach that kind of conclusion.

## What is usually done, and what I did

The usual answer is Ansible, Docker Compose or cloud IaC: one configuration file that reproduces the whole machine. This is a single Windows machine, no containers, and the network administrators do not offer cloud, so PowerShell is what there is. What I could do was give every step in the manual an "expected result" so a person can verify it, and make every mode of the script idempotent so a person can rerun it without fear. IaC hands verification to a tool; I handed it to a person, and the difference is that a person needs a table.

## Numbers

- Three manuals, 56 + 15 + 12 pages (2026-12-04); 26 pages labelled "untested" (counted in the text export).
- Six stages plus stage 0; a seven-stage restore; a 673-line script with five modes.
- Four frequencies on the checklist, 5 "to fill in" cells on the handover list, 0 rehearsals recorded.

## What is not done

- The ops script has not been run on the production machine; backup and restore have not been rehearsed.
- The test instance is not deployed, and three of its four risks are to confirm or to decide.
- The temporary listener on 443 for the firewall test and the firewall-off proxy test are both still untested pages.
- The "to fill in" cells are for the person responsible, not for me.

## What a senior engineer would ask

**Why not Ansible or Docker?**
A single Windows machine, no containers, no cloud. If the environment allowed it I would use them; the "expected result" box in the manual stands in for what the tool would otherwise do.

**Why re-verify every stage instead of trusting a progress file?**
Between two runs the machine may have been changed by hand. Re-verifying costs speed and buys not building on a wrong premise.

**Is a 56-page manual too long?**
Yes. But it is one step per page, and the person taking over reads only the page they are stuck on. The thing that really has to be short is the handover checklist: one page, print it, tick it.

**Does a backup that was never rehearsed count as a backup?**
No. That is why the monthly `-Check` and the six-monthly rehearsal are the two most important items on the checklist, and an empty rehearsal record means the work is not finished.
