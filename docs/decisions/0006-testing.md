# 6. Testing

## Context

Unit tests mock the database, so queries and ownership checks were untested, and
coverage only counted the files that tests imported. Nothing failed when
coverage dropped.

## Decisions

- `*.integration.test.ts` files run against a real MongoDB server
  (`npm run test:integration`), each in its own temporary database, which is
  dropped afterwards. CI starts a MongoDB service.
- Unit coverage counts every source file, not only the imported ones.
- CI runs on every pull request and on pushes to `main`.

## Coverage

- `npm test` and `npm run test:integration` collect coverage and fail below the
  floors in `jest.config.ts` and `jest.integration.config.ts`. CI runs both.
  Targeted runs (`npx jest <path>`) skip coverage, because the floors only make
  sense for a whole suite.
- Unit coverage leaves out type-only modules (`src/types/`) and dev-only tooling
  (`app/dev/`, `src/services/gameplay-parsing/`, which `proxy.ts` blocks outside
  local development). They have no production behaviour to test.
- The unit floors are per layer: `src/services/`, `src/utils/`, `src/hooks/`,
  `src/components/` and `src/actions/` each have their own, so new untested code
  in a well-tested layer is not hidden by the rest. The `global` floor covers
  everything else: pages, API routes and `src/db/`.
- The integration suite has its own floor for the server boundary it owns: API
  routes, server actions, `src/actions/`, `src/db/` and `proxy.ts`. The two
  reports are not merged (that would need another dependency), so server code is
  not tested twice to satisfy the unit floor.
- Floors are the measured coverage rounded down. Raise them when coverage goes
  up; never lower them to make a change pass. Add tests with the code instead.
- Measure the floors as CI runs the tests, without `.env`. `next/jest` loads
  it, and the `NEXT_PUBLIC_` values it sets are inlined, which removes branches
  such as the devtools check in `app/Providers.tsx`, so a run with `.env` can
  read higher than CI. A `git worktree` of the commit has no `.env`; run
  `npm run genmocks` there first.
- V8 counts a function's branches only once a test runs it, so a test that
  runs a large module for the first time can lower the branch percentage while
  covering more. If another suite already tests that module's failure paths,
  give it its own floor next to `global`, as `src/actions/scrap.ts` has in the
  integration config, instead of lowering `global`.
- Reports go to `coverage/` (unit) and `coverage/integration/`, both ignored by
  git. Open `coverage/lcov-report/index.html` to see uncovered lines.
