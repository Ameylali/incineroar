# 2. Untrusted input

## Context

The app parses user text, imports replay files and fetches tournament pages from
URLs that admins type in.

## Decisions

- One Zod schema per payload, shared by the server action and the API route (for
  example `battleSchema`). Where two limits disagreed, the more lenient one was
  kept, so stored data stays valid.
- Battle size limits live in `src/constants/training-limits.ts`, set well above
  what real replays produce.
- Tournament data is only fetched over https from `pokedata.ovh`. Redirects are
  followed by hand so that each target is checked; other URLs answer 400
  (`DisallowedUrlError`).
- Every response sends `frame-ancestors 'none'`, `X-Frame-Options: DENY`,
  `X-Content-Type-Options: nosniff` and a `Referrer-Policy`. The
  `X-Powered-By` header is off.
- Errors are logged with their properties, so error classes must not carry
  credentials.
