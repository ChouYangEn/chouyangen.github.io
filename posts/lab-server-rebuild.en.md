Our lab has an internal server that used to open one port per service to the network, guarded by firewall rules one by one, with no verified backup procedure. After an incident, a repository read error, I re-planned it around a single entry and wrote it up as a handoff book the next person can take over.

How far it got, first. Verified on the host: access control, with all 80 checks of the verification script passing and every change retested from three positions. Handed over: a 20-chapter handoff book and a one-step-per-page guide. Not done: one full rebuild on the production machine and one restore from a backup; the ops tool for the rebuild is written but has never been executed, so wherever it appears below, it describes design requirements.

Background first. The machine runs a self-hosted Git service and a [research data platform](post:col-dp-1-workflow) (the platform is my own code, which is why the application-layer section below is something I could change); its users are colleagues on campus, connecting from authorised network ranges; it is a single Windows machine, no containers, and the network administrators do not offer cloud. This series covers two settings: this lab server, and opening the model on my own GPU to outside users; the shared principles are that backends listen on localhost only, there is a single way in from outside, and there is more than one line of defence. So as not to draw a map of this machine, the text gives no addresses, ports, hostnames, accounts or software versions. The design and the decisions are mine; much of the implementation of the handoff book, the guide and the ops tool was done with AI agents.

## The problem

That incident brought three things to the surface: backup, the logs needed to investigate afterwards, and the way services were rebuilt were all less reliable than they should be. Only after it did it become clear that how this machine was backed up and rebuilt rested on people remembering steps; the incident still has no root-cause conclusion, and what I can do is make sure the next one does not happen under the same conditions. In the re-plan the goals were written as three sentences: not open to casual attack from outside and no data leaking out; services only for authorised campus ranges, with HTTPS on campus too; cut off external access.

## What was mine to decide

| Approach | Benefit | Cost |
|:--|:--|:--|
| Keep one port per service and complete the firewall rules | The smallest change | Another set of rules per service; all protection rests on the firewall layer, and a rule deleted by mistake exposes the backend directly |
| One reverse proxy as the only entry, routing by path prefix, backends bound to loopback | The firewall manages one entry, users remember one URL, a new service is one more path | Every backend has to know its own prefix, which is not free with some software |

I chose the second, reduced to one principle: one entry, layered source filtering, backends that listen on localhost only. Also decided: the network layer and the account layer are separate, the firewall and the proxy decide whether you can connect and each service's login decides who you are; secrets live only in config files outside version control and documents list only variable names; no upgrades while migrating, and the old machine is kept offline as the way back.

Not mine to decide: which ranges count as campus and when the address switches are the network administrators'; the Git service and the task tracker are off-the-shelf software, and whether they accept a path prefix is up to them; a single Windows machine, no containers, no cloud are conditions set by the environment; the three backends' users and purposes carry over from the old machine.

## What I did

### One: a request passes three fences from outside in

[![Target architecture of the lab server: one entry, three source fences, loopback-only backends, with supervision, an ops tool and backup](assets/posts/lab-server-rebuild/architecture.en.svg)](assets/posts/lab-server-rebuild/architecture.en.svg)

Read the diagram from left to right as the path of one request; a connection from off campus is stopped at the first fence.

1. The host firewall (fence 1): only authorised ranges may reach the web entry.
2. The reverse proxy (fence 2, nginx): terminates TLS, checks the source again, redirects all HTTP to HTTPS, and routes by path prefix to a backend.
3. Backends bound to loopback only: the Git service, the research data platform, a task tracker; a test instance is also prepared (same machine, same entry, a different prefix) and not deployed yet.
4. The application layer: the research data platform has its own optional source check (fence 3), plus login.

Because the backends bind to localhost, a firewall rule deleted by mistake one day still does not let the outside reach them; and because nobody but the proxy can reach the backends, "headers forwarded by the proxy can be trusted" holds. Git always uses personal access tokens; when the platform pulls code from the Git service it uses a dedicated, restricted, read-only service account, never anyone's personal account.

The rules for secrets: they live only in each service's config file, outside version control; documents and templates list only variable names; production and test instances use different login-signing keys; credentials go in a config file, not in a URL.

### Two: the two doors in the application layer

![The permissions and identity table on the platform's help page: two doors, and what each of the four roles may do](assets/posts/lab-server-rebuild/help-two-doors.webp)

*The permissions and identity table on the platform's help page (a real screen). It is generated straight from the role table in the code, so it cannot drift from the code.*

Fence 3 is my own code, and it is the first of the platform's two doors: an IP fence at the very outside; even the login page and static files have to pass it. Its order is fixed, blocklist then localhost then allowlist; an empty allowlist means no restriction, so the platform starts with zero configuration; a badly written list fails immediately and is not saved.

The second is login: one password per role, so whichever password you type is the identity you get, and the session lives in a cookie the server has signed (HMAC), which is rejected if altered; the quota for concurrent jobs counts "active jobs of that role". The administrator can issue a temporary pass: only its hash is stored, the plaintext appears once, it vanishes on expiry and can be revoked early. Underneath is one rule that is not a door: not even the administrator can drop tables or wipe data through the platform; the data-access layer has DELETE, DROP, TRUNCATE and ALTER closed for every role. That is a limit in the platform's own code; the last line of defence is still the database account's own permissions, which belong to the administrators, as the [post on writing to the database](post:col-dp-7-write-paths) explains.

### Three: a 13-step rebuild folded into 5 stages, written but never run

A manual rebuild is 13 steps, and steps followed by hand are easy to miss, so there is an ops tool that folds the main line into 5 fixed stages: environment, platform code, Git service, reverse proxy, service registration. Most of its implementation was done by AI agents and I have not executed it; what follows is what it is required to do. The order itself is design: the entry opens only after the backends are ready; automatic start is set last, so that an error is not hidden by an automatic restart. The tool's rules: stages cannot be skipped, and before each step it re-verifies, live, the completion conditions of every earlier stage rather than trusting a progress file; actions are idempotent; the 6 third-party installers are pinned by SHA-256; a snapshot is taken before switching a service and a failure rolls back automatically; "force-kill a process" is statically forbidden in the code, so services are always stopped through their normal procedure. The manual route in the handbooks is cut into stages and ordered differently; that is in the [post on the handover manuals](post:server-setup-notes).

Services are registered as system services through a service wrapper and restart automatically when they exit. The backup procedure is designed to take an inventory of versions, copy the parts that need no downtime, briefly stop the services that have a database and copy the data, and verify that the backup set is complete before marking it "done"; only the latest 7 are kept, and it refuses to write to the system disk. The migration order is arranged so that any failing step can be backed out: prepare the new machine, announce downtime, stop writes on the old one, copy and confirm zero failures, restore and start the new one, switch the address, accept, and keep the old machine offline.

The handover comes in three pieces. The handoff book says "why": five parts, 20 chapters, 13 design decisions each with four columns (decision, alternatives, why, cost), 51 FAQ entries, 4 incident records; "current state" and "recommended target" are always written separately, there are only five status labels, and where there is no basis the text says "to fill in" rather than guessing. The guide says "how": one step per page, four fixed boxes for what to do, where to run it, the expected result and what to do if it fails, and above every command which machine and which shell.

## How far it is verified

- The access-control verification script passed all 80 checks, run on the host itself.
- Every time the firewall, the proxy or the allowlist is touched, everything is tested again from three positions: the host itself, on campus, and a mobile network off campus. This rule came from a misjudgement: in August I had concluded that "the campus network makes the host firewall ineffective"; re-enabling the firewall and retesting overturned it, and dropping one of the three positions leads to that kind of conclusion.
- Testing showed that one protection did nothing: a source allowlist on port 80. The evidence is in the access log, where hitting 80 from the host gets a 301 and hitting 443 gets the 403; nginx's `return` executes in the rewrite phase and the allow/deny of the access phase never gets its turn. So 80 can only be guarded by the firewall, and the second fence really lives on 443.
- With both fences up, all an outside client sees is a timeout, which does not say who blocked it; so once the proxy is installed, the firewall is turned off briefly to verify the proxy alone, and outside should get a 403; then it is turned back on to verify both together, and outside should time out. The allowlist lives in three places that change together: the firewall, the proxy configuration, the platform's config file; change one and miss two, and the symptom is a different error page.
- Another AI model was asked to cross-review the guide and the handoff book, and every finding is listed with its disposition: 1 blocking, 15 important, 24 minor; for all three operating routes the conclusion was "usable with conditions".

Not verified: the ops tool is about 13 thousand lines with 626 assertion calls, a static count, and I have not executed it; all 26 non-merge commits carry an AI co-author trailer, and the git history spans only two days. The rebuild has not been carried all the way through on the production machine, and "back up, then restore from the backup" has not been run once, so I cannot say the migration is complete, nor that the backups are reliable; the test instance is only a prepared configuration; 26 pages of the three operating manuals are labelled "untested", and the rehearsal record is blank.

## Costs and what is not done

- Path prefixes need every backend to cooperate, and browser login flows can fail under a sub-path, which is why Git always goes through personal tokens.
- Re-verifying earlier stages before each step makes the rebuild slower; in exchange, when a progress file has been corrupted the tool stops instead of carrying on from a wrong premise.
- Port 80 is not blocked on the proxy, and the documents state that 80 is guarded by the firewall alone; an allowlist that does nothing would only make the next person believe 80 is blocked.
- The three fences each stop a different mistake (a firewall rule deleted in error, a proxy setting written wrong, the application hit directly), and any one can be broken during some maintenance, so none is dropped just because the backends are bound to localhost.
- The handoff book still has items to do and to decide, each numbered and labelled with a status; because the machine is in use, their content is not listed here.

## Next

The manual rebuild of this server was written up as three operating manuals; how the steps are ordered and which parts are untested is in the [post on the handover manuals](post:server-setup-notes). The other setting in the series, [putting my own model on the wire](post:local-llm-behind-a-tunnel), moves to my own computer and applies the same principles to opening the model on my GPU to outside users.
