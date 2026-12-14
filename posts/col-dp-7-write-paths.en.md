[The previous episode](post:col-dp-5-job-platform) listed the six things the platform owns: registration, isolated execution, live observation, cancellation, records, replay. "Writing" is not among them. That is not an omission but a choice: every feature on the platform is read-only, and its outputs go into its own `result/` folder for people to download. But something always has to be written back: a computed mapping table into the database, a report into the file server for archiving. This episode is about the **only two** paths on the platform that write anything outside it, and why one of them writes in exactly one place and the other never overwrites.

## The problem

In the in-house legacy system, every function that writes to the database uses `DROP`, `TRUNCATE` and `MERGE`: clear it out, then put the whole batch back. It has run for ten years because the person running it is the person who wrote it. Move the same style onto a platform where a non-engineer presses a button, and three things happen:

- The run is interrupted at the moment the batch is going back in, and the table is empty.
- One row in the file has its date written as `01/02/2024`; the database reads it according to its locale setting, and reading it wrong still succeeds.
- The key matches two rows; `MERGE` changes one of them, and nobody knows.

The file-server side is simpler and stricter: **the database has backups; the backup area itself has never been backed up.** Writing it wrong is permanent loss.

The constraints are the same as in the rest of the series: one machine, no DBA on call, and the database account the platform uses was opened by someone else, with permissions that are not necessarily minimal.

## Options compared

**Each feature writes its own SQL.** The usual way, and the legacy way. The trouble is that the defences get written thirty times, each one missing a different line.

**An ORM with a permission layer.** An ORM does not stop `session.execute(text(...))`; and what is written here is not objects but "one Excel sheet against one table".

**Only the DBA imports, by hand.** This unit has no DBA.

**Keep exactly one feature on the platform that writes to the database, and derive everything else from it.** That is what I chose. The file server likewise: one feature writes, and it only adds.

## Decision zero: the data-access layer has no destructive permission

A decision of 2026-08-12 (data-access tiers) drew the floor first: `DELETE`, `DROP`, `TRUNCATE` and `ALTER` are closed to **every role**, root included, and remain so after the SQL implementation is swapped. This is not a feature's business but the platform's; only once it holds is there any "insert only, update only" to talk about on the two paths.

And the last line of defence is always the database account's own permissions. The account given to the platform should not have `DELETE`; the tool is the second-to-last line, not the only one. That sentence is at the top of the feature's source file.

[![Only two paths on the platform write anything: one feature writing to the database passes eleven defences and its derived versions pin the parameters; one feature writing to the file server only adds and predicts before it runs](assets/posts/col-dp-7-write-paths/ink-write-paths.en.svg)](assets/posts/col-dp-7-write-paths/ink-write-paths.en.svg)

## Decision one: one path to the database, eleven defences

The feature is called "SQL data entry". Three modes, insert only, update only, upsert, and **delete is never done**. On 2026-09-10 it did insert only (the first write path), was extended to three modes plus a review loop the same day, became usable on 09-14, had its switches and confirmation tidied on 09-15, gained a comparison scope on 09-21 and settled the mother/derived split on 09-23. A row goes from file to database through, in order:

1. **Role.** Writing to the database needs `db-editor` or above, enforced at the endpoint that creates the job, not on the screen.
2. **The table must come from the catalogue query.** The table the user picks has to be one the platform itself listed; it cannot be typed.
3. **A target whitelist.** `NDMS_SQLWRITE_ALLOW` in `.env` lists which tables may be written; it must be set before deployment.
4. **The header must equal the column names exactly.** Not "close enough": a difference in case, whitespace or full-width characters stops the whole batch and says where the difference is.
5. **NULL is only the literal word.** An empty string is an empty string; tested on the real database on 2026-09-10, without this rule 817 rows failed. Dates are accepted only year-first, because `01/02/2024` succeeds even when read wrong.
6. **Parameterised.** Every value is bound with `?`, and values are deliberately **not sanitised**: sanitising changes data, and what actually prevents injection is binding.
7. **Every row lands in one of five piles:** insert, update, unchanged, skipped, unhandled. Rows with bad data (a value that does not fit the column, duplicates inside the file, a key matching several rows, a rejection by the database itself) go to "unhandled" for a person; the rest are written. Rows the mode would not touch anyway (insert-only meeting an existing row) go to a person or are skipped, depending on a switch.
8. **Confirm the list before writing.** When on, the batch is really sent once and then rolled back; the job stops at "③ human review" listing what would be inserted and who would change from what to what; only when a person presses "confirm write" is it written, and only if the list's fingerprint matches the trial run.
9. **Keys matching several rows are checked at three points in time.** Before writing: "how many duplicates does this table have under this key, and which rows of your file would collide". While writing: rows matching several go to a person by default. After writing: ask again whether the keys just written still match one row each. All three ask the same function, so the answers cannot contradict each other. If the table is too large (over 300,000 rows) the whole-table scan is skipped automatically with a reason, asking only about the keys in the file: the pre-check runs synchronously in the web process and cannot be stalled by a million-row table.
10. **The transaction is managed by hand.** The connection opens with `autocommit=True`, then issues `BEGIN`, `COMMIT` and `ROLLBACK` itself. The reason was found on 2026-09-10: after a type-conversion failure the driver silently reopens the transaction, and the program believes it is still inside the old one. A round is retried at most 20 times.
11. **A `匯入總結.xlsx` (import summary) is delivered at the end.** It is what the workflow gate reads: how many rows this round inserted, updated, handed to a person.

[![The reference page of SQL data entry: three modes, five piles, three points in time](assets/posts/col-dp-7-write-paths/sqlwriter-reference.webp)](assets/posts/col-dp-7-write-paths/sqlwriter-reference.webp)

*The ⓪ reference page of "SQL data entry" (interface in Chinese). What the user sees is the list above: which cases stop the batch, which go to a person, which are written according to the mode.*

Why check duplicates at three points? Because on the database I surveyed, 183 of 184 tables **had neither a primary key nor a unique key** (2026-09-23). If the database does not stop duplicates, only the program can, and it has to show a person "what this table looks like" before a key is chosen.

## The review loop is the same job

"Unhandled" rows do not fail the batch and do not open a new job. The job stops at "awaiting review"; a person goes to "③ human review", fixes that file and puts it back; with the same settings and the same `job_id` another round runs, until the pile is empty or abandoned. State across rounds lives under `runs/<job_id>/`, not in memory, because every round is a fresh worker execution. The workflow node receives one complete result.

Is this an exception to "a job runs once"? No. Each round is one execution, but the job is the same, because to the workflow this is one thing: "write this file in".

## Mother and derived

The generic version can hit any table, offers all three modes and lets any column be the key. It is for people who know what they are doing, so it is limited to `db-editor`. **Not hidden because it is dangerous**, none of its defences is missing; but an ordinary user who can click in, fill the whole form and press run, only to be refused on the first line, is having their time wasted.

Someone who imports the same fixed file every day uses a **derived version**: a subclass of the mother whose `fixed_params` pin target, mode, key and scope, leaving a single "file to import" field on the screen, and whose role can drop to ordinary user because the risk is different. `fixed_params` is the only way to derive; the validation script guards "the mother pins no parameter of its own" and "a derived version's pinned fields cannot be changed on screen". There are four derived versions at present, declared as four JSON files.

## Decision two: the file server is add-only

The second path is "NAS backup" (first version 2026-09-21, redesigned 09-24, safe zip parsing added 09-30). It is the only place on the platform that writes to an external file system, and its standard is stricter than the database path's.

**No overwrite, no delete, no rename, guaranteed by `open(..., "xb")`.** `xb` is exclusive create: if the target exists it raises, and not one byte is written. It is not "check, then write", which has a window between the check and the write; `xb` has none. After writing, the SHA-256 is computed again and compared.

Every file ends in one of five outcomes: can be added, already backed up (identical), **conflict** (exists but differs), cannot be backed up, written but failed verification. "Conflict" is the most important cell in the whole program: it means someone backed this up before and the content differs from what I hold, so stop and hand it to a person. "Failed verification" is the most dangerous: the file is already written, we have no delete permission (nor should we), and the bad file stays there; the next run sees it, counts it as a conflict and stops again.

**Predict first, then run.** The form has four cards: backup location (read-only, fixed in code) → contents (one row per item; for a zip a person must choose "store as is" or "store unpacked", with no default) → predicted outcome (what happens to each file; untick what you do not want) → start. **Without a prediction, or if the settings changed after it, that button is locked**; when the run starts the server recomputes and checks the fingerprint. The number of files that will not be backed up, and why, is printed above the button; no file silently drops out.

[![The reference page of NAS backup: add only, five outcomes, predict then run](assets/posts/col-dp-7-write-paths/nas-backup-reference.webp)](assets/posts/col-dp-7-write-paths/nas-backup-reference.webp)

*The ⓪ reference page of "NAS backup" (interface in Chinese). Which of the five outcomes can be ticked and which cannot be done is written where the user sees it before pressing anything.*

**The destination is a whitelist, and an empty one means nothing may be written.** `NDMS_NASWRITE_ALLOW` in `.env` lists the destination labels that may be written, the opposite of the IP whitelist where empty means unrestricted. A subclass may change `dest_root` to back up to another fixed place, but it must lie under a whitelisted destination and already exist: a parameter may only narrow, never widen.

**Being able to delete is a red light.** At prediction and at run time the program actively tests "can this account delete anything in the backup area", and if it can, a red line goes into the log: the permission is too wide. The real defence is the file server's ACL, not the program; what the program can do is say out loud that the ACL is wrong. A separate probe script asks that account "what can you actually do": of 23 checks, 21 matched expectation, and the remaining two were reported to the administrator.

**Zips are always parsed safely.** Before `zipfile` starts parsing, the directory declaration at the end of the file is read: more than 5,000 members, more than 4 GB unpacked, a single member over 2 GB, a compression ratio over 500, or a directory over 16 MB, and the whole archive is refused rather than truncated. Path names are never used to build a local path, so zip slip has nothing to slip into; file-name encoding is tried as UTF-8, then cp950. Every kind of damage marks only that one file and never breaks the parse.

## The screen says where a button writes, before it is pressed

The last piece came on 2026-12-09: the platform has one table of "where does this feature write when pressed": production database (red), test table (green), backup area (red, written here and not deletable from here), shared files (yellow), AI budget (grey), and when: on start, when the output is delivered, only after "confirm write", or at the closing step. The sidebar badge, the top of ① setup, the confirmation box in ③ and the node on the workflow canvas are all drawn from it. It **only governs what the screen says, not what may be done**: it blocks nobody, changes no default, adds no dialog; whether a write may happen is still decided by each feature.

## Consequences and costs

- **Writing is slow.** A trial run and rollback, duplicate checks at three points, classifying every row: a file of a few thousand rows takes tens of seconds. Accepted.
- **Derived versions must be declared by someone.** Every additional table that is imported regularly is one more JSON file. Four so far; many more and I would want a generator.
- **The review loop holds a job.** A job awaiting review takes no worker, but it holds a `job_id`, and the history page shows many stopped there.
- **Once written to the backup area, it stays.** A bad file can only be deleted by the administrator; the program deliberately lacks the ability.
- **The whitelists are strings in `.env`.** Set wrong, the whole path is closed; the program says why, but a person has to fix it.

## Numbers

- The database writer: 358 checks without a database, 140 writing to a real target table, 156 in the cross matrix with switches (the feature's own documentation, read in 2026-12); 4 derived versions.
- The file-server writer: 193 checks in a temporary directory; 23 probes of the account's permissions, 21 matching expectation (state on 2026-09-24).
- The database surveyed: 184 tables, 183 without primary or unique key (2026-09-23).
- Duplicate scan limit 300,000 rows; transaction retry limit 20; zip limits 5,000 members, 4 GB, 2 GB per member, ratio 500.
- Six decision records: data-access tiers (08-12), first write path and three modes (09-10), MVP (09-14), switches and confirmation (09-15), mother and derived (09-23).

## Not yet verified

- The new NAS backup (after 09-24) has been checked only with a temporary directory and a headless browser; it **has not been re-tested against the real file server**; the old version ran once on 09-21. It is not connected to a workflow either.
- Of the four derived versions, two were written for editing terms in the authority dictionary and, as of the November record, had not yet written to the production database.
- "Managing the transaction by hand" has been verified on one driver only; a different driver needs the type-conversion case re-tested.
- Nobody has counted how many rounds the review loop takes on average.

## What a senior engineer would ask

**Why not a migration tool or an ORM?** What is written is not a schema but data, and the source is an Excel sheet a person filled in. The defences have to catch "one extra space in the header" and "a date read wrong that still succeeds"; an ORM does not care about those.

**Why no soft delete?** Because the action "delete" itself has been removed. Retiring a row means "updating" its end date, which is an update, on the same path, with the same list and confirmation.

**Why `autocommit=True` and then a manual `BEGIN`?** Because the driver silently reopens the transaction after certain errors. Taking the transaction boundary into your own hands is the only way the program knows "am I inside a transaction right now". Found by testing, not by reading documentation.

**Isn't NAS backup just rsync?** rsync updates existing files by default. Here the requirement is the exact opposite: if it exists, stop. And rsync will not tell you "this account can delete things".

**What happens on Linux?** The database path is unchanged. On the file path `xb` has POSIX semantics and is if anything cleaner; the cp950 file-name problem disappears; the ACL probe has to be redone for POSIX permissions.

**Both paths only restrain the program; what if the database account is too powerful?** Then the last line of defence was not set, and the program says so (a red line on the backup side, the sentence at the top of the file on the database side). The program cannot shrink an administrator's permissions; what it can do is refuse to hide the fact.

## Next episode

Both write paths have a "③ human review": the database one lists what would change, the backup one lists what would happen. That tab started out written separately by each feature. [The next episode](post:col-dp-8-human-check) is about how it went from five hand-written copies to one page of the platform, and why I waited for the third case before doing it.
