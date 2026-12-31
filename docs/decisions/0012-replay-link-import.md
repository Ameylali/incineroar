# 12. Importing battles from replay links

## Context

Players share battles as Showdown replay links. To import one, they had to open
the replay, download it and upload the file. Showdown serves every replay as
JSON at `https://replay.pokemonshowdown.com/<id>.json` with
`Access-Control-Allow-Origin: *`, and its web API documentation invites
browsers to fetch replays directly.

## Decisions

- The browser fetches the replays, and the form sends them to the existing
  `importBattles` action, like uploaded files. The server never calls Showdown,
  so:
  - there is no server-side request forgery to guard against, and no Vercel
    time limit or bandwidth to spend;
  - Showdown sees each player's browser, not one Vercel address it could rate
    limit;
  - `importBattles` still validates the battles, checks ownership and saves them
    all at once. A fetched log gets no more trust than an uploaded file, which
    the user could already edit.
- Only `replay.pokemonshowdown.com` links are read, with or without `https://`,
  a trailing `/`, `.json`, `.log`, a query or a hash. Replay ids are lowercase
  letters, digits and dashes, so a link can't reach any other path on Showdown.
  The requests send no cookies and refuse redirects.
- A form takes at most 20 links (`MAX_REPLAY_LINKS_PER_IMPORT`). They are
  fetched in parallel, and the form gives up after 15 seconds. Closing the
  modal cancels the requests. If any link fails, the form names its line and
  imports nothing, so trying again doesn't duplicate battles.
- A battle gets the name Showdown gives a downloaded replay,
  `<format>-<date>-<p1>-<p2>`, using the day the replay was uploaded. Its notes
  keep the link, including the password of a private replay; the notes belong to
  the battle's owner.
- A log longer than `MAX_BATTLE_LOG_LENGTH` (20000 characters) is rejected in
  the browser, naming the line of its link.
- For files and links alike, the username picks the player by Showdown's own id
  (lowercase letters and digits), and must match it exactly: "pika" no longer
  matches "PikaChu".

## Consequences

- A Content Security Policy with `connect-src` must allow
  `https://replay.pokemonshowdown.com`, or links stop working. The current
  policy only sets `frame-ancestors`.
- If Showdown drops CORS or changes its JSON, links stop working and files keep
  working. The end-to-end test mocks Showdown, so it can't catch that.
- `pokemonshowdown.com/replay/<id>` links redirect, so they are not accepted;
  paste the `replay.pokemonshowdown.com` link instead.
