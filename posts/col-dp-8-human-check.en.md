Every matching feature on the platform, whether it uses rules, similarity or an AI, ends with a batch of cases the program does not dare to decide. The project lead's principle is one sentence: **every authority-control flow must have one round of human judgement before it hands over its final answer.** So the "③ human review" tab existed on the platform early on. The trouble is that there were five of it, one hand-written by each feature.

This episode is about how it went from five copies to one page of the platform: why I deliberately did not act the first or second time it appeared and only extracted on the third; why the extraction took only "deciding and recording" and not "stopping"; and the six questions the project lead ruled on a month later, which made the screen, the stop point, the finish, the permissions and the corrections the platform's business.

## The problem

Human judgement here is not exception handling; it is the main case. What a review page has to solve is the same every time:

- Where the pending list comes from, what one item looks like, which candidates it has.
- Where a decision is stored, whether it survives closing the browser, whether two people deciding at once overwrite each other.
- Who produces the final file after the decisions, and whether the contracts are still checked when it is produced.
- Whether a wrong decision can be changed, and whose it is once changed.
- Who may decide, and who may press "confirm".

Each of the five hand-written pages was missing one thing: one did not check permission at the finish, one opened an unsupervised background thread to finish, one locked itself after the decisions so that any change meant a rerun. The most expensive lesson came on 2026-10-19: a progress file could not be read, the program treated it as empty, the next decision wrote the empty version back, and **everyone's progress was wiped out**.

## Options compared

**Build a generic review component from the start.** The approach that looks most like "having an architecture". The trouble is that when the first case appears I know only one shape; a generic component built on it has the first sample's shape, and the second case forces an interface change.

**Each feature writes its own, forever.** The fastest, and the reality of the first three months. The cost is the five pages above, each missing one thing, plus one more page for every new feature.

**Wait until the same shape appears a third time before extracting, but reserve the place first.** This is what I chose, and it was written down as a rule.

## Decision one: reserve the place, not the interface

A decision of 2026-08-12 (when to extract an abstraction) set the rule of three: abstract from fewer than three real cases and what you extract is the shape of the first sample. At the time the first case was the last step of second-level back-filling, the second was expected to be the cell-by-cell review of reports, and the third had not appeared.

But the place is reserved first. The SDK has a `reserved.py` with a placeholder for `IHumanCheck`, stating "where it first appeared, how many more cases are needed, what has to be answered at extraction". A placeholder **is not an interface contract**: it is not in `__all__`, not read by introspection, and every method raises `NotImplementedError`. Declaring it has no effect whatsoever. That rule exists so that the placeholder cannot rot into dead code: it is a note, not a promise.

The third case came in October, and not alone: one-to-one mapping, new institutions, the platform version of second-level back-filling, generic matching and dictionary cleaning all grew a "what the program dares not decide goes to a person" section within two weeks.

## Decision two: deciding and recording go into the SDK; stopping stays put

A decision of 2026-10-29 turned the placeholder into a real interface. The most important sentence: **it is the interface for "deciding and recording", not for "stopping".** The list a job hands over for decision, each item's decision, and writing the verdict table at the finish are its business; whether the job stops at "awaiting review" is still the feature's own decision. The stop semantics were left alone because existing features had a "stop / don't stop" option and workflows had locks hanging on it; changing that would change behaviour.

A feature writes only three things: `build_items()` (read the pending list from this job's outputs; **the only required one**), `write_verdicts()` (write the verdict table at the finish, only if it has one) and `finish()` (what finishing does). Everything else belongs to the SDK and the platform:

- **An item has only three decisions plus one undo**: adopt a candidate, none of them, leave it for now; and revert to undecided. Bulk operations can only mark the undecided as "leave it" or "none", never touch the decided ones. A feature may narrow this (for example "skipping not allowed", "dropping needs a note") but may not add new ones.
- **One shape for the progress file**, `runs/<job_id>/human_check/review_progress.json`, holding per item the decision, the candidate, the note, who and when. **Unreadable is never treated as empty**: the broken file is backed up first, then an explicit error is raised. Every write is "write a temporary file, then `os.replace`", with one lock per job. Those two lines are the direct product of the 10-19 incident.
- **Several people at once**: every decision is saved as it is made; the screen fetches the latest decisions every 15 seconds; each cell records the display name the user typed, because under shared accounts a role is not a person.
- **One generic route and one generic tab**: a feature that declares `human_check` gets a "③ human review" tab in the generic layout without writing a template.
- **Finishing is allowed only to the same role that submitted the job, or root**; viewing and deciding are open to anyone logged in.

What was deliberately not done that day was written down too: no change to stop semantics, no change to the three hand-written review pages that already worked (the old ones must keep running), no "carry in decisions from an old job", no "search the whole authority table". Each was followed by "wait for the second case of the same shape".

## Decision three: six rulings

A month later the second cases all arrived. On 2026-11-04 I wrote up the ways the eight features differed as six questions, each with options and a recommendation, and asked the project lead to rule:

| Question | Ruling |
|:--|:--|
| Stop point | "② run" always runs to the end; whether ③ stops becomes a switch declared by the feature, **default on ("stop here")**, which a person may turn off; each feature's existing default is kept |
| Who produces the final file | Three routes become platform templates: produce directly / go back to the worker to finish the rest / run a check first. The feature declares which one |
| Deciding row by row inside an item | Promoted to the platform: an item can split into rows, each row has its own decision words, the item's answer is derived from the rows |
| Carrying in from an old job | Promoted to the platform: the feature declares a stable cross-job identity; on carry-in the candidate is checked to still exist |
| Permissions | Deciding = any login; confirming = the submitter's role or root; another job running on the same work line → 409 |
| A decision turns out wrong | The verdict table gains a retraction event and keeps history; **a retraction counts as a human verdict** |

The second question deserves two more sentences. Producing the file in the web process is the least work, but it has no progress, no event stream, **runs no contracts**, and the workflow does not learn that it finished. The go-back-to-the-worker route is: at the finish, atomically claim a stamp and resubmit the same job; the feature's run function sees the stamp and goes to its own `finish()`, and the contracts, the three panels and the workflow notification all come back for free. The third route (check first) returns a sentence, which the platform turns into a 409: "another job is still running on this line" and "the doubtful-answer group is not cleared yet" are both that sentence.

[![The state machine of human review: ② runs to the end, the stop is a switch on the form, the worker is released while awaiting review, the generic ③ tab and the progress file, three finish routes, ④ done and the closing step, the verdict table and history-first on the next round](assets/posts/col-dp-8-human-check/ink-human-check.en.svg)](assets/posts/col-dp-8-human-check/ink-human-check.en.svg)

The rulings went into the SDK the same day: decision words declared by the feature (`DecisionWord`), retraction, paging of the list at 500 per page, and "🔁 rerun once and check" (the same job goes back to the worker, applies the human decisions, recomputes one round and stops at ③ again, the previous round moved into `rounds/<n>/`). Five days later (11-09) the most complex feature, the platform version of second-level back-filling, was connected: the decision screen unchanged, "produce the final result" turned into the same job going back to the worker, ④ done allowing "go back and change" in both directions, and a new "⑤ close out" that merges the AI checkpoints into the same ledger (conflicts stop for a person to choose) and then **locks for good**.

By December, 10 features declare `human_check` (a static count of declarations). There is no screenshot to show: every item on a review page is a real institution name, so this episode has only the diagram.

## The Excel round trip: the same decide()

Some colleagues prefer to decide in Excel rather than click item by item on a web page. Export and import were added on 2026-11-25: the export has three sheets, "to decide" (one item per row, the decision column a drop-down), "row by row" (if any) and "notes", plus a hidden "export info" sheet recording the job, the time, the count and the list's digest. Each row is matched back to its item through hidden `_key` / `_serial` columns (`_rid` for row-by-row), **never by row position**, so a sorted sheet is fine.

Import has two stages. `plan()` only reads: it loads the file, works out "what each item would become", and shows a preview. `apply()` follows the plan and calls **the same `decide()` the web page uses**. The route hands out a digest at preview time and recomputes the plan at apply time; if the digest differs (someone decided on the web page after the preview) the request is sent back for a fresh preview.

The three-way comparison exists because decisions keep arriving on the web page after the export: each item has the value at export, the value filled in Excel, and the value on the web now. Unchanged in Excel: leave it. Changed in Excel and unchanged on the web: apply. Changed on both sides: a conflict, **the web version kept by default**, and the conflicts listed for a person. There are 58 checks, including "export and re-import unchanged equals no change", "a sorted file still matches", and "a file not exported from ③ is refused".

## Consequences and costs

- **A new feature connecting to ③ writes three things.** Screen, stop point, permissions, carry-in, correction and the Excel round trip are the platform's. Eight duplicated foundations became one.
- **All three finish routes exist.** That is the price of not changing existing features' behaviour; a new feature should in theory use only the go-back-to-the-worker route.
- **The stop is a switch, but old features have different defaults.** The screen can read it, but "does this one stop by default" still depends on the feature.
- **Using Excel and the web at the same time produces conflicts for a person to look at.** This is deliberate: the platform does not decide which side is right.
- **The first case (the original second-level back-filling) was not connected.** It is the read-only reference template, under the first clause of the rule of three: take its shape as the standard, but do not touch it.

## Numbers

- Three decision records: 2026-08-12 (rule of three and placeholder), 10-29 (`IHumanCheck` made real), 11-04 (six rulings); the platform version of second-level back-filling connected on 11-09, the Excel round trip on 11-25.
- 5 hand-written review pages; 10 features declaring `human_check` (static count, 2026-12).
- 3 decisions plus 1 undo per item; the list pages at 500; the screen syncs every 15 seconds.
- 58 checks for the Excel round trip.
- The 10-19 incident: one corrupt progress file, everyone's progress wiped once.

## Not yet verified

- Several people deciding at once has only been tried with two browsers on one machine; two real people have never decided a whole round at the same time.
- Retraction events are in the verdict table, but "how the next round treats a retracted entry when it reads the table" has been exercised on one feature only.
- The rule of three looks right in hindsight; had the third case come half a year later, the cost of five pages each missing one thing would have been higher. The timing cannot be proven optimal.
- How many times colleagues have actually used the Excel round trip is not recorded.

## What a senior engineer would ask

**Why not build the generic one from the start?** Because the first time, only one shape is visible. Only at the third can you see what is shared (deciding and recording) and what is particular (whether to stop, row-by-row inside an item). A generic component built first would force the first shape onto the other two.

**Why separate "deciding and recording" from "stopping"?** Because "stopping" pulls on the locks in the workflows and the options of existing features, and changing it changes behaviour; "deciding and recording" pulls on one tab. Extracting what can be extracted separately means the first version of the interface does not have to wait for every ruling.

**Why two stages, `plan()` and `apply()`, and a digest?** Because import is not instantaneous: a person downloads, fills in, uploads, and two days may pass. What happened on the web page in those two days is only known at the moment of import; the digest is the machine version of "what you saw in the preview is what happens when you apply".

**Why not just treat an unreadable progress file as empty and start over?** Because that is exactly what happened on 10-19. "Treat as empty" raises no error; it quietly writes over what someone else decided all afternoon. Back up the broken file, fail loudly, let a person look: nothing matters more.

**What happens on Linux?** No difference. The progress file, the atomic replace and the lock all use the standard library; `os.replace` is atomic on both.

## Next episode

Human review solves "what the program dares not decide goes to a person". One question remains: "is the program that was moved up really the same as before it was moved". [The next episode](post:col-dp-9-parity) is about how to answer that without CI.
