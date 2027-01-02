# 7. Dependencies

## Context

`npm audit` flagged Mongoose 8.24.1 and the MongoDB driver it pins (6.20.0).
Mongoose 9 brings a fixed driver, but the first upgrade to it broke training
and battle updates in the end-to-end tests and was reverted (`2674a0d`).
[Decision 16](0016-mongoose-9.md) found the cause and upgraded.

## Decisions

- Mongoose is on 9.x ([decision 16](0016-mongoose-9.md)). Major upgrades of it
  need asking first, and the end-to-end tests for training and battle edits
  before merging.
- Runtime dependencies are pinned to exact versions.
- Server code parses HTML with `node-html-parser`, not `jsdom`. Next.js loads
  `jsdom` from `node_modules` at run time, and since jsdom 27.4 its
  dependencies `require()` ES modules, which needs a Node.js version with
  `require(esm)` enabled. In production the tournament import crashed with
  `ERR_REQUIRE_ESM`. `node-html-parser` ships a self-contained CommonJS build,
  so it loads on any Node version. ESLint rejects `jsdom` imports, and `jsdom`
  stays a development dependency for the Jest environment.
- Scraped legacy titles become tournament names, so they are serialized as the
  DOM's `innerHTML` did (`&`, `<`, `>` and non-breaking spaces escaped) to keep
  matching the names already stored.

## Consequences

Vercel runs functions on the Node.js version set in the project settings unless
`engines.node` in `package.json` selects one. Check the function's
`process.version` when a dependency needs a newer Node.
