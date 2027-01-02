# 1. Sessions, accounts and authorization

## Context

Sessions are JWTs signed by the app. API routes, server actions and the
`proxy` each need to know who is calling.

## Decisions

- Tokens are RS256, with issuer and audience `INCINEROAR`, and last one week
  (`TOKEN_LIFETIME_SECONDS`). Verification accepts only RS256.
- The `jwt` cookie is `httpOnly`, `SameSite=Lax`, `Secure` in production and
  lives as long as the token. The only `Authorization` scheme read is `Bearer`.
- Expired, unreadable or wrong-claim tokens answer 401. A bad signature or
  algorithm answers 403.
- The `proxy` only checks the token (`verifySessionToken`), so page loads cost no
  query. Anything that reads or writes data calls `verifyUserAuth`, which also
  loads the account: deleted accounts are rejected and role changes apply at
  once.
- Ownership is checked in `UserRepository`, and both API routes and server
  actions go through it. Never update a team, training or battle by ID alone.
- Usernames match exactly, ignoring case. The sign-in form and `/api/auth` share
  `signInDataSchema`, which is looser than the sign-up rules because seeded
  accounts don't follow them.
- The production seed (`NEXT_PUBLIC_ENVIRONMENT=prod`) creates only admins,
  needs passwords of 12+ characters without the username, never touches existing
  accounts and exits non-zero when an account fails.

## Consequences

- Every authenticated request reads the account once.
- No schema change was needed. A token can't be revoked before it expires, but
  deleting the account ends its access, and changing the password ends every
  session but the current one ([decision 8](0008-password-changes-end-sessions.md)).
