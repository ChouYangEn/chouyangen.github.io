This is a **sample**, not real research: a generic technical topic that shows what a post in the research column looks like. It is a summary of common practice, not the record of any real project, and it has no measured numbers. Once real research is written, remove this post from `data/posts.json`, or replace the content and set `sample` to `false`.

The ADR summary card above (context, options, decision, consequences, evidence) is drawn from `adr` in `posts.json`, not written in the text. The text explains the reasoning.

## The problem

Database migrations are a sequence of schema changes run in order. Each environment remembers how far it has got. The trouble starts when a migration that has already run somewhere is rewritten.

- Environments that already ran it never run it again, so they never see the change.
- New environments run the rewritten version.
- The two schemas now differ, and both migration logs look "fine".

## Options compared

| Approach | Gain | Cost |
|:--|:--|:--|
| Edit the old migration | Fewer files | Environments that ran it drift for good |
| Only add, never edit | Every environment walks the same steps | More files |
| Regenerate the whole schema | No history to manage | Tables with data cannot be rebuilt safely |

## Decision and why

Add, never edit. There is one reason: **the migration log has to be a source of truth**. As long as old files never change, replaying from zero gives the same result in every environment, and a problem points at one step.

Changing a column takes two steps (expand / contract):

1. Expand: add the new column; the code writes both the old and the new one.
2. Backfill: copy the old column's data into the new one.
3. Contract: once the code only reads the new column, drop the old one in another migration.

```sql
-- 0012_add_display_name.sql (expand)
ALTER TABLE users ADD COLUMN display_name TEXT;

-- 0013_drop_nickname.sql (contract, added only once the code no longer reads nickname)
ALTER TABLE users DROP COLUMN nickname;
```

## Consequences

- Gains: the schema can be replayed and traced; old and new code can run side by side during a deploy.
- Costs: the pile of migrations keeps growing; one change becomes several deploys.
- Possible follow-up: squash very old migrations into a baseline now and then, and start new environments from it.

## Not verified

This post is a format sample; the trade-offs above are the commonly stated ones and were not measured on any particular project. A real research post uses this section to say what was measured and what is inference.
