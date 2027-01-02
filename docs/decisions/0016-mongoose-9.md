# 16. Mongoose 9

## Context

`npm audit` reported three advisories in the MongoDB driver that Mongoose 8
uses (6.20.0), and only Mongoose 9 brings a driver that fixes them:

- GHSA-qmhq-mh7j-xr7c (critical): SRV validation can redirect database traffic
  outside the expected domain, with `mongodb+srv://` URIs, which Atlas gives.
  Fixed in driver 7.8.
- GHSA-77w5-j825-v4qm (high): a timeout can expose other users' database
  replies. Fixed in driver 6.22.
- GHSA-c5cf-gf4q-92vj (moderate): OIDC environment confusion. Fixed in driver
  7.9.

The first upgrade, to Mongoose 9.13.7, broke training and battle edits in the
preview end-to-end tests and was reverted (`2674a0d`,
[decision 7](0007-dependencies.md)). The cause: editing a training or a battle
gave `findByIdAndUpdate` the team as the populated document that
`UserRepository.getTeamById` returns. Mongoose 8 casts a populated document to
its `_id`. Mongoose 9 turns it into an object with the `toObject` options that
`DBConnection` sets, whose transform leaves `_id` out, so it can't be cast to
an ObjectId, and the action answered "Unexpected error". No test linked a team
to a training; the tests that link one to a battle fail on Mongoose 9 without
the change below.

## Decisions

- Mongoose is on 9.14.2, with driver 7.10.1 and bson 7.4.0.
- Updates store a reference as the referenced document's id, never the
  document: `BattleRepository.updateById` and `TrainingRepository.updateById`
  give `findByIdAndUpdate` the team's id (`teamRef` in `training.ts`). Mongoose
  drops `undefined` keys from updates, so an edit without a team keeps it.
  `create()` still takes the populated team: a document's setter casts it in
  both versions.
- `findOneAndUpdate` asks for the updated document with
  `returnDocument: 'after'`. Mongoose 9.2 deprecates `new: true` and warns on
  every call.
- Driver 7 loads the `os` module with a dynamic `import()`. Jest's CommonJS
  runtime can't run it untransformed, so the driver sent its handshake without
  the client metadata and the server refused it ("Missing required
  sub-document 'driver'"). `jest.integration.config.ts` transforms that one
  file, `mongodb/lib/runtime_adapters.js`. The driver's `runtimeAdapters`
  option would avoid the import too, but it is experimental and the app
  doesn't need it: Node and Next.js load the driver natively.
- No data migration. A throwaway database written through the repositories
  with Mongoose 8 (an account, a team with three versions, a training with two
  battles and edits, a tournament) read back the same with Mongoose 9 in every
  repository read, and the same writes with Mongoose 9 stored documents of the
  same shape, ids and dates aside.

## Consequences

- `npm audit --omit=dev` reports no vulnerabilities. The development tools
  keep 16 (6 high, 10 moderate), in Jest's jsdom, ESLint and their
  dependencies.
- Driver 7 needs Node.js 20.19 or later (the project runs on 24) and MongoDB
  4.4 or later (`MIN_SUPPORTED_SERVER_VERSION`). CI runs MongoDB 8. Check the
  production cluster's version, which Atlas shows on the cluster page, before
  deploying.
- To link a document in an update, pass its id. The tests that edit a training
  or a battle with a team cover this.
