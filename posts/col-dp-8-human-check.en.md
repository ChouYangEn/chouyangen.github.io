Every matching feature on the platform, whether it uses rules, similarity or AI, ends with a batch of cases the program does not dare decide. The principle I set is one sentence: every authority-control flow (authority control: mapping inconsistently written institution names onto standard codes) should have one human reading before it delivers a final answer. So the "③ human review" tab existed early; the problem was that there were five of it, one per feature, each missing one thing.

This post is about how five copies became one page of the platform: why I deliberately did not act while there were fewer than three cases; why the extraction took "deciding and recording" but not "stopping"; and the six questions I ruled on a month later.

Background for anyone who has not read the earlier posts: this is the internal platform I built as a research assistant in a lab at National Taiwan University, on one machine with no CI, much of the code written by AI coding agents and the rules and acceptance mine. A feature on the platform has four tabs: ① setup, ② run, ③ human review, ④ done; both write paths of [the previous post](post:col-dp-7-write-paths) stop at ③ to show a person the list.

## The problem

Human reading here is not exception handling; it is the main case. The things a review page must settle are the same every time: where the pending list comes from, what one item looks like, which candidates it has; where a decision is stored, whether it survives closing the browser, whether two people deciding at once overwrite each other; who produces the final file after the decisions and whether the contracts are still checked then; whether a wrong decision can be changed; who may decide and who may press "confirm".

Each of the five hand-written pages was missing one thing: one did not check the permission to finish, one finished on a background thread nobody watched, one locked up after deciding and had to be rerun. The most expensive lesson came on 19 October of that year: a progress file could not be read, the program treated it as empty, the next decision wrote the empty file back, and everyone's progress was wiped.

## What was mine to decide

| Approach | Cost |
|:--|:--|
| Build a generic review component from the start | When the first case appears I know one shape only; the generic component takes the first sample's shape and the interface changes when the second case arrives |
| Write each one separately, forever | The reality of the first three months; five copies each missing one thing, one more per feature |
| Extract only when the same shape appears a third time, but reserve the place first | Until the third case comes, each copy carries its own gaps |

I took the third, wrote it down as a rule that August (the rule of three: abstract from fewer than three real cases and the abstraction takes the first sample's shape), and reserved the place first. At the time there was only one real case: the last step of secondary-unit refilling (an author's affiliation filled in only to the university, with the department level empty, to be completed with the department). The second was expected to be the cell-by-cell check of a report and had not appeared.

The division of labour first: the principle "a human reads once before the final answer" and the six rulings below are mine; the options and recommendations for the six questions were inventoried and prepared by agents; the content of a verdict (are these two names the same institution) belongs to colleagues and is outside my scope; the interface and the generic tab were mostly implemented by agents.

## What I did

### One: reserve the place, not the interface; extract "deciding and recording" on the third case

The place was reserved first. The SDK holds a `reserved.py` with a placeholder for `IHumanCheck`, stating where the first case appeared, how many more are needed, and what the extraction must answer. The placeholder is not an interface contract: it is not in `__all__`, is not read by introspection, and every method raises `NotImplementedError`. It only holds a name and raises an error for anyone who calls it, so nobody can come to depend on it by accident.

In October the same shape appeared in five features at once: one-to-one mapping, new institutions, the platform version of secondary refilling, generic matching and dictionary cleaning all grew, within two weeks, a "the program does not dare decide, hand it to a person" step, taking the count past three in one go. The decision of 29 October turned the placeholder into a real interface, and its most important sentence: it is the interface for "deciding and recording", not for "stopping". The list a job needs decided, each item's decision, and writing the verdict table at the end (the verdict table: answers people or AI have given, used directly in the next round) belong to it; whether the job stops at "awaiting review" is still the feature's own decision. The stop was left alone because existing features have a "stop or not" option and workflows have locks attached to it, and changing it changes behaviour.

A feature writes only three things: `build_items()`, which reads the pending list from the job's artifacts (the only mandatory one); `write_verdicts()`, which writes the verdict table at the end; `finish()`, what finishing does. Everything else belongs to the SDK and the platform:

- An item's decision is one of three plus one undo: adopt a candidate, none of them, leave it for now; and revert to undecided. A feature may narrow these ("no skipping", "a discard needs a reason") but may not add new ones.
- The progress file has one shape, `runs/<job_id>/human_check/review_progress.json`, recording for each item the decision, candidates, note, who and when. An unreadable file may not be treated as empty: the broken copy is backed up first, then an explicit error is raised. Writes are always "write a temp file, then `os.replace`", with one lock per job. These two rules are the direct product of the October incident.
- Several people deciding at once: every decision is saved as it is made; the screen fetches the latest decisions every 15 seconds; each cell records the display name the user typed, because under shared accounts a role is not a person.
- One generic route and one generic tab: a feature that declares `human_check` gets a ③ tab in the generic layout, with no template of its own.
- Finishing is allowed only to the role that submitted the job, or root; viewing and deciding to anyone logged in.

What was deliberately not done that day was written down too: do not touch the stop, do not change the three hand-written pages that already work, no "carry in verdicts from an old job", no "search the whole authority table". Each line ends with "do it when a second feature needs it too".

### Two: six rulings

A month later every one of those "wait for a second feature" items had its second feature. By then eight features were connected to ③, each in its own way; I had agents inventory the differences into six questions, each with options and a recommendation, and ruled on them one by one:

| Question | Ruling |
|:--|:--|
| The stop | ② always runs to the end; whether ③ stops becomes a switch the feature declares, default ticked "stop", a person may turn it off; each feature's existing default stays |
| Who produces the file at the end | Three routes as platform templates: produce directly / return to the worker to finish the rest / run checks first. The feature declares which |
| Row-by-row decisions within one item | Promoted into the platform: an item may split into rows, each with its own decision word, the item's answer derived from the rows |
| Carrying in from an old job | Promoted into the platform: the feature declares a stable cross-job identity, and candidates are checked to still exist on carry-in |
| Permissions | Deciding = logged in; confirming = the submitter's role or root; refused while another job on the same line is running |
| A decision found wrong afterwards | A retraction event in the verdict table, history kept; a retraction counts as a human verdict |

Two more words on the second question. Producing the file in the web process is the least work, but it has no progress, no event stream, does not run the contracts, and the workflow does not learn it finished. Returning to the worker works like this: at finish, the job gets a stamp that can be set only once and the same job goes back to the worker; the feature sees the stamp and takes its own `finish()`, and contracts, the three panels and workflow notification all come back. The third route checks first and, if the check fails, returns a sentence of refusal to the screen, such as "a job is still running on this line".

[![The state machine of human review: ② runs to the end, the stop is a switch on the form, the worker is released while awaiting review, the generic ③ tab and the progress file, three finish routes, ④ done and the closing step, the verdict table and history-first on the next round](assets/posts/col-dp-8-human-check/ink-human-check.en.svg)](assets/posts/col-dp-8-human-check/ink-human-check.en.svg)

The rulings went into the SDK the same day: decision words declared by the feature, retraction, list pages of 500 items, and "🔁 rerun once and recheck" (the same job returns to the worker, applies the human verdicts, recomputes one round and stops at ③ again). Five days later the most complex feature, the platform version of secondary refilling, was connected: the deciding screen unchanged, "produce the final result" became the same job returning to the worker, ④ done can be reopened for changes, and a new "⑤ close out" merges the AI checkpoints back into the same ledger, stopping on conflicts for a person to choose, and then locks forever. Every item on a review page is a real institution name, so this post has only a diagram.

### Three: the Excel round trip through the same `decide()`

Some colleagues prefer to decide in Excel. In late November export and import were added: the export has three sheets, "to decide" (one row per item, the decision column a dropdown), "row by row" (if any), "notes", plus a hidden "export info" sheet recording job, time, count and the list's fingerprint. Each row maps back to its item through hidden columns, not by row position, so a sorted sheet still works.

Import is two steps. `plan()` only reads: it computes "what this will become" for each item and shows a preview; `apply()` follows the plan and calls the same `decide()` the web page uses. The preview hands out a digest, apply recomputes the plan, and a different digest (someone decided on the web page after the preview) sends the person back to preview again. People keep deciding on the web after an export, so the merge is three-way: for each item, the value at export, the value in Excel, the value on the web now. Unchanged in Excel, leave alone; changed in Excel and not on the web, apply; changed on both, a conflict, which keeps the web by default and is listed for a person.

## How far it is verified

- By December, 10 features declare `human_check`; I counted the declarations directly. Five review pages were hand-written.
- The Excel round trip has 58 checks, including "export then import unchanged is a no-op", "a sorted file maps back", "a file not exported from ③ is refused".
- Backing up and raising on an unreadable progress file, and atomic writes, were both added after the October incident, which really happened once.
- The progress file, atomic replace and lock use only the standard library; `os.replace` is atomic on both Windows and Linux.
- Not verified: several people deciding at once was tried only with two browsers on one machine, never with two real people through a whole round; the retraction event is in the verdict table, but "how the next round treats a retracted item when it reads the table" has been exercised in one feature only; how often colleagues have actually used the Excel round trip is not recorded; the timing of the rule of three cannot be shown optimal, and had the third case come half a year later, the cost of five copies each missing one thing would have been higher.

## Costs and what is not done

- A new feature connecting to ③ writes three things; screen, stop, permissions, carry-in, correction and the Excel round trip belong to the platform; eight duplicated foundations are down to one.
- All three finish routes exist, the price of leaving existing features' behaviour unchanged; a new feature should in principle use only "return to the worker".
- The stop is a switch, but old features' defaults differ, so "does this one stop by default" still depends on the feature.
- Using Excel and the web at the same time produces conflicts a person must look at; the platform does not decide which side is right.
- The first case (the original secondary refilling) is not connected; it is a read-only reference template, the shape to follow but not to touch.

## Next

Human review settles "what the program does not dare decide goes to a person". One question remains: is the code that was moved onto the platform the same as before it moved? [The next post](post:col-dp-9-parity) is about answering that without CI.
