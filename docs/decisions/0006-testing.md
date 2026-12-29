# 6. Testing

## Context

Unit tests mock the database, so queries and ownership checks were untested, and
coverage only counted the files that tests imported.

## Decisions

- `*.integration.test.ts` files run against a real MongoDB server
  (`npm run test:integration`), each in its own temporary database, which is
  dropped afterwards. CI starts a MongoDB service.
- Unit coverage counts every source file, not only the imported ones.
- CI runs on every pull request and on pushes to `main`.
