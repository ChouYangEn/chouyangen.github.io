In the institution's legacy system, every feature that writes the database uses `DROP`, `TRUNCATE` and `MERGE`: clear the table, then put the whole batch back. It has run for ten years because the person running it is the person who wrote it. Move the same pattern onto a platform where a non-engineer presses the button and three things go wrong: the reload is interrupted midway and the table is empty; one row in the file has its date as `01/02/2024`, the database reads it by its locale, and the wrong read still succeeds; the primary key matches two rows, `MERGE` changes one of them, and nobody knows.

This post is about the only two paths on the platform that write anything outside it, the database and the file server, and why one writes in exactly one place and the other never overwrites.

Background for anyone who has not read the earlier posts: this is the internal platform I built as a research assistant in a lab at National Taiwan University; its users are colleagues, mostly not engineers, and it runs on one machine with no CI, much of the code written by AI coding agents and the rules and acceptance mine. The six responsibilities listed in [the previous post](post:col-dp-5-job-platform) contain no "write": every feature is read-only, and its outputs sit in its own `result/` folder for download. But computed lookup tables have to reach the database, and reports have to be filed on the file server.

## The problem

The three database failures are above, and one fact magnifies them: of the 184 tables in the database I inventoried, 183 have neither a primary key nor a unique key, so the database itself does nothing to stop duplicate rows. The file server side is simpler and stricter: the database has backups, the backup area itself has never been backed up, so a bad write is a permanent loss.

The constraints are the series' usual ones: one machine, no DBA on duty, and a database account for the platform that someone else opened, with permissions not necessarily minimal.

## What was mine to decide

| Approach | Cost |
|:--|:--|
| Every feature writes its own SQL | The defences get written thirty times, each copy missing one |
| An ORM plus a permission layer | An ORM does not stop `session.execute(text(...))`; the writes here are not objects but one Excel sheet against one table |
| Manual import by a DBA only | The unit has no DBA |
| Keep one database-writing feature and derive everything that writes from it; likewise one file-server writer, add-only | Writes are slow; every table imported routinely needs one more declaration |

I took the fourth. The floor was drawn first: the data access layer closes `DELETE`, `DROP`, `TRUNCATE` and `ALTER` for every role, root included, and still does after the SQL implementation is swapped; that is the platform's business, not a feature's, and it is written as a decision record.

A few things were outside my scope: the last line of defence is always the database account's own permissions and the file server's ACL, which belong to the administrators; the tool is second to last. Which tables get written and what counts as correct belong to the business side. Most of the code of both features was implemented by agents.

## What I did

[![Only two paths on the platform write anything: one feature writing to the database passes eleven defences and its derived versions pin the parameters; one feature writing to the file server only adds and predicts before it runs](assets/posts/col-dp-7-write-paths/ink-write-paths.en.svg)](assets/posts/col-dp-7-write-paths/ink-write-paths.en.svg)

### One: a single road into the database, eleven defences

The feature is called "SQL data entry". Three modes: add only, update only, add or update; delete is never done. On 10 September of that year the add-only path came first, and within two weeks it grew the three modes, the review loop, the switches and confirmation, and the mother and derived versions. A row passes from file to database through the eleven steps below, in order. I call them eleven defences, but the last step blocks nothing; it hands an account to the downstream:

1. Role. Writing the database needs `db-editor` or above, enforced at the job-creation endpoint.
2. The table must be in the catalogue query. The user can only choose among tables the platform itself listed, never type one.
3. A target whitelist. The configuration lists which tables may be written.
4. The header must equal the column names exactly. One character of case, whitespace or full-width difference stops the whole batch and says where.
5. Only a cell that says NULL becomes NULL; a blank is an empty string. Dates are accepted year-first only.
6. Parameterisation. Every value is bound with `?`, and values are deliberately not sanitised, because sanitising changes data.
7. Every row lands in one of five piles: add, update, unchanged, skipped, unprocessed. Rows with bad data go to "unprocessed" for a person; rows the mode would not touch anyway go to a person or are skipped, by a switch.
8. Confirm the list before writing. The batch is really sent once and rolled back at the end, the job stops at "③ human review" listing what would be added and who would change from what to what; it writes only after a person presses "confirm write", and only if the list's fingerprint matches the trial run.
9. A primary key matching several rows is checked before, during and after the write, by the same function each time. On a table over 300,000 rows the whole-table pass is skipped automatically, with the reason stated, because the precheck runs synchronously in the web process.
10. The transaction is managed by hand. On a type-conversion failure the driver silently restarts the transaction while the program believes it is still inside the same one; so the connection opens with `autocommit=True`, then explicit `BEGIN` / `COMMIT` / `ROLLBACK`, and a round retries at most 20 times.
11. The write ends by producing an import summary spreadsheet for the workflow gate to read: rows added, rows updated, rows handed to a person.

[![The reference page of SQL data entry: three modes, five piles, three points in time](assets/posts/col-dp-7-write-paths/sqlwriter-reference.webp)](assets/posts/col-dp-7-write-paths/sqlwriter-reference.webp)

*The ⓪ reference page of "SQL data entry". What the user sees is the list above: which cases stop the whole batch, which go to a person, which are written by mode.*

Duplicates are checked at three points because of those 183 tables: if the database does not stop duplicates, only the program can.

"Unprocessed" rows fail neither the batch nor open a new job. The job stops at "awaiting review", a person fixes the file at ③ and puts it back, and the same `job_id` runs another round until the pile is empty or abandoned; state across rounds lives under `runs/<job_id>/`.

In the generic version every table in the catalogue can be chosen, all three modes and any key are offered, and access is limited to `db-editor`; none of its defences is missing, and the role limit only spares ordinary users from filling in a whole form before being refused. Someone who imports one fixed file every day uses a derived version: it inherits the mother, `fixed_params` pins target, mode, key and comparison scope, the screen keeps only "file to import", and the role drops to ordinary user. A validation script guards "the mother pins no parameter itself" and "a derived version's pinned fields cannot be edited on screen". There are four derived versions.

### Two: the file server is add-only

The second road is "NAS backup", the only place on the platform that writes an external file system, with a stricter rule than the database road.

No overwrite, no delete, no rename, guaranteed by `open(..., "xb")`: if the target exists it raises and not one byte is written. "Check, then write" leaves a window between the check and the write; `xb` has none. After writing, a SHA-256 is computed and compared. Every file lands in one of five outcomes: can add, already backed up (identical), conflict (exists, but different), cannot back up, written but failed verification. A conflict stops and goes to a person. Written-but-failed is the most dangerous: the file is already there, the program has no delete permission (and should not), so the bad file stays; the next run sees it, counts it as a conflict, and stops again.

Predict, then run. The form is four cards: destination (read-only, hard-coded), contents (one row per item; for a zip the person chooses stored as-is or unpacked, with no default), predicted outcome (what happens to each file, untick what you do not want), start. Without a prediction, or after the settings changed since the prediction, the button is locked; at start the server recomputes and checks the fingerprint.

[![The reference page of NAS backup: add only, five outcomes, predict then run](assets/posts/col-dp-7-write-paths/nas-backup-reference.webp)](assets/posts/col-dp-7-write-paths/nas-backup-reference.webp)

*The ⓪ reference page of "NAS backup". Which of the five outcomes can be ticked and which cannot be done is shown where the user sees it before pressing.*

The destination is a whitelist, and an empty whitelist means nothing may be written, the opposite of the IP whitelist where empty means no limit. A subclass may change the destination to back up to another fixed place, but it must sit under a whitelisted root and already exist; a parameter can only narrow, never widen.

"Can delete" is a red light. At prediction and at run time the program tests "can this account delete things in the backup area", and if it can, the log prints in red: permissions too wide. The real defence is the file server's ACL; what the program can do is say that the ACL is wrong.

Zips are always parsed safely: before parsing, the directory declaration at the end of the file is read, and more than 5,000 entries, more than 4 GB unpacked, a single file over 2 GB or a compression ratio over 500 rejects the whole archive; a path name inside the archive is never used to build a local path; each kind of damage flags only that one file.

### Three: the screen says where the button writes before it is pressed

In early December I added a table recording, for every feature, where pressing the button changes things (production database, test table, backup area, shared files, AI quota) and when; the sidebar, the top of the form and the confirmation box all label from it. It only governs what the screen says and blocks nobody.

## How far it is verified

- The database writer: 358 checks without a database, 140 real writes against a target table, 156 for the cross matrix plus switches (the feature's own document's figures).
- Two defences came out of tests against a real database: NULL literal only (without it, all 817 rows failed that time), and the hand-managed transactions of step 10 above.
- 184 tables, 183 without a primary or unique key, counted on 23 September while inventorying that database.
- The file-server writer: 193 checks in a temporary directory; a separate probe script asks the account "what can you actually do", 21 of 23 items as expected, the other two reported to the administrator.
- Not verified: the redesigned NAS backup has only been checked in a temporary directory and a headless browser and not retested against the real file server; the version before the redesign ran once in late September. It is not wired into a workflow. Two of the four derived versions were written for authority-dictionary edits and, per the November record, have not written the production database. Hand-managed transactions were verified on one driver only. The average number of review-loop rounds was never counted.

## Costs and what is not done

- Writes are slow. A trial run and rollback, three duplicate checks, every row classified: a file of a few thousand rows takes tens of seconds.
- Derived versions must be declared by a person; one more JSON for every routinely imported table.
- The review loop holds a job: a job awaiting review uses no worker but holds a `job_id`, and the history page shows many parked there.
- Whatever reaches the backup area stays; a bad file can be deleted only by an administrator, and the program deliberately lacks the ability.
- The whitelist is a string in the configuration; set wrong, the whole road is closed, and the program says why but a person must fix it.
- No soft delete: retiring a row is an update to its end time, through the same road.

## Next

Both write paths have a "③ human review": the database one lists what will change, the backup one lists what will happen. That tab started as one copy per feature. [The next post](post:col-dp-8-human-check) is about how five separate copies became one page of the platform, and why I waited for the third case before acting.
