# 4. Data integrity

## Context

A user owns teams and trainings, and a training owns battles, all in separate
collections. A replica set isn't guaranteed (local development and CI use a
single server), so there are no transactions.

## Decisions

- Writes that need several steps undo the earlier ones if a later one fails
  (`orUndo` in `src/db/repository.ts`). A replay import saves every battle or
  none.
- Deleting an account deletes its data first and the account last, so a failed
  deletion can be retried. Data orphaned by earlier deletions is left as it is.
- Reading one training loads only that training.
- The connection pool is capped at 10 per instance. Vercel's
  `attachDatabasePool` was not added, as it needs a new dependency.
- Misspelled `requried` schema keys were removed rather than corrected:
  enforcing `required` would be a schema change.
- A lost battle is stored as `loose` and shown as "loss". Renaming the stored
  value would need a data migration.

## Consequences

`orUndo` is not atomic: a crash between two steps can still leave partial data.
