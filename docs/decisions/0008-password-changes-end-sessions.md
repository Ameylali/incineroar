# 8. Password changes end other sessions

## Context

Signed-in users can change their password from the Account page or with
`PUT /api/user/me/password`. Someone who changes a password because it leaked
expects any other session with it to stop working. Tokens are stateless JWTs
(see [decision 1](0001-sessions-and-authorization.md)), and a sessions
collection or a per-user counter would need a schema change.

## Decisions

- Each token carries a `stamp` claim: the first 16 characters of a base64url
  HMAC-SHA256 of a fixed label, keyed with the account's stored bcrypt hash.
  Changing the password changes the hash, so it changes the stamp. The bcrypt
  salt stays secret, so the stamp can't be checked against guessed passwords.
- The hash is the HMAC key, not the digested input, because CodeQL's
  `js/insufficient-password-hash` reads any digested `password` value as a
  plain password. It flagged the first version, a SHA-256 digest of the hash,
  although both give the same guarantees.
- `verifyUserAuth` already loads the account, so it also loads the hash
  (`UserRepository.findSession`) and rejects tokens whose stamp doesn't match,
  or that have none, with 401. The `proxy` still only checks the token; the
  page's first query gets the 401 and ends the session.
- Changing the password needs the current one (403 when it's wrong) and follows
  the sign-up rules, shared in `validators.password`. Passwords are never sent
  back or logged.
- The session that changes the password stays signed in. The server action
  replaces the `jwt` cookie (`setSessionCookie`), and the API answers 200 with
  the new token as `{ jwt }`.

## Consequences

- No schema change, and no extra query: `verifyUserAuth` reads one more field.
- Tokens issued before this change have no stamp, so every user signs in once
  after the deploy.
- To end every session of an account without changing its password, the
  password still has to change; there is no "sign out everywhere" button.
