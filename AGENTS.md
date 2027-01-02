<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Commands

Use Node 24 (`.nvmrc`) and set up `.env` as described in `README.md`.

| Task              | Command                                                                      |
| ----------------- | ---------------------------------------------------------------------------- |
| Start MongoDB     | `npm run db:build` once, then `npm run db:run`                               |
| Dev server        | `npm run dev`                                                                |
| Production build  | `npm run build`, then `npm run start`                                        |
| Lint, and fix     | `npm run lint`, `npm run lint:fix`                                           |
| Type check        | `npm run compile` (on a fresh clone, build first to generate route types)    |
| Unit tests        | `npm run genmocks`, then `npm test` (with coverage floors)                   |
| One test file     | `npx jest <path>` (no coverage, so the floors don't apply)                   |
| Integration tests | `npm run test:integration` (needs MongoDB, see `MONGODB_TEST_URI` in README) |
| End-to-end tests  | `npm run test:e2e` against a running, seeded app (see `e2e/README.md`)       |

CI runs build, lint, type check, unit and integration tests, but not the
end-to-end tests. Run those locally after changing pages or flows.

## Conventions

Design decisions are recorded in `docs/decisions/`; add one when you make a
choice that others need to know about.

- One concern per commit, with a Conventional Commit message.
- Ask before changing a database schema or upgrading a major dependency.
  Existing user data must keep working.
- Add tests for current behaviour before refactoring it.
- Services are classes, built by class-based factories.
- Components fetch and change data through custom hooks in `src/hooks/`
  (`useXQuery`, `useXMutation`), not with `useQuery` or `useMutation` inline.
  Server actions are only for forms: a button that changes data calls a
  `POST`, `PUT` or `DELETE` route in `app/api/`, as restoring a team version
  does. Server actions live in `app/`, which `src/` doesn't import, so a hook
  that calls one takes it as a parameter, as `useFormAction` does.
- Anything that reads or writes data calls `verifyUserAuth`, and goes through
  `UserRepository` so that ownership is checked.
- One Zod schema per payload, shared by the server action and the API route.
- Server actions are for forms. To read data, add a `GET` route in `app/api/`
  that calls the repositories and services itself, as the other routes do,
  not a server action or a helper in `src/actions/`.
- Errors become status codes in `src/actions/error-handlers.ts`.
- Never log passwords or tokens.
- Parse HTML on the server with `node-html-parser`; `jsdom` is only for Jest.
- Only `src/services/pokemon/damage.ts` and `calc-names.ts` import
  `@smogon/calc`. Pages load the calculator through `next/dynamic`
  (`src/components/damage`), and other modules use `import type`
  (`docs/decisions/0015-damage-calculator.md`).
- Check new UI at phone width, give icon-only buttons an `aria-label`, and give
  lists loading, empty and error states.
- In tests, mock modules by relative path: `jest.mock('@/...')` doesn't resolve.
- Coverage floors are in `jest.config.ts` (per layer) and
  `jest.integration.config.ts`. Add tests with new code, raise a floor when
  coverage goes up, and never lower one to make a change pass
  (`docs/decisions/0006-testing.md`). Measure them without `.env`, as CI runs.
- Format with `npm run lint:fix`; the Prettier options are in
  `eslint.config.mjs`.
