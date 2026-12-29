# 7. Dependencies

## Context

`npm audit` flags Mongoose 8.24.1 and the MongoDB driver it pins (6.20.0).
Mongoose 9 brings a fixed driver, but the last upgrade to it broke training and
battle updates in the end-to-end tests and was reverted (`2674a0d`).

## Decisions

- Mongoose stays on 8.x, at the latest patch release (8.24.15), which fixes its
  own advisories.
- The driver advisories that remain need an attacker who controls the DNS
  answers for a `mongodb+srv://` URI, a `timeoutMS` setting, or OIDC
  authentication. The code sets no `timeoutMS` and doesn't use OIDC; check
  whether the production URI uses `mongodb+srv://` (Atlas URIs usually do).
  Don't set `timeoutMS` while on driver 6.
- Moving to Mongoose 9 is a major upgrade: ask first, and run the end-to-end
  tests for training and battle edits before merging it.
- Runtime dependencies are pinned to exact versions.

## Consequences

`npm audit` keeps reporting the driver advisories until Mongoose 9.
