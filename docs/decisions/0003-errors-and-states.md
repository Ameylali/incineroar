# 3. Errors, loading and empty states

## Context

A failed request could blank the whole page, redirect in a loop or show up as
"No data".

## Decisions

- API errors map to status codes in `src/actions/error-handlers.ts` (malformed
  JSON 400, missing or not-owned items 404, including `DELETE`), so routes don't
  map them one by one. Routes answer 400 to invalid input, including `limit` and
  `offset`.
- Clients treat a 404 on delete as already deleted (`ignoreNotFound`).
- Queries don't retry 4xx answers.
- Breadcrumbs use plain queries, not suspense ones: they sit outside the error
  boundary.
- Only a rejected session (401/403) signs the user out. Other failures to load
  the account show a retry screen.
- A missing item shows a not-found state (`app/home/error.tsx`).
- An empty table says which button adds data (`TableEmpty`). A failed list load
  offers a retry instead of looking empty.
- Deleting a training or a tournament asks for confirmation. Deleting a team or
  a battle doesn't.
