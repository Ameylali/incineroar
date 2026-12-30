# 11. The scheduled import stops before Vercel's time limit

## Context

The Vercel schedule calls `GET /api/tournament/import`, which runs for at most
`maxDuration` (300 seconds). The import takes a MongoDB lease so that runs
don't overlap, and releases it in a `finally` block. When a run reaches the
limit, Vercel answers 504 and runs no more code, so the `finally` never runs
and the lease blocks every other run, including a manual one, for 15 minutes.

The import already accepts an `AbortSignal`: the local script uses one for
Ctrl+C, SIGTERM and its own timeout. HTTP requests stop at once when it
aborts, but a PokeAPI lookup or a MongoDB operation that has started finishes
first. A parse looks up a tournament's Pokémon in parallel, which usually takes
a few seconds.

## Decisions

- The route aborts the import 30 seconds before `maxDuration` ends, measured
  from when the handler starts. That leaves time for the current step to
  settle and for the lease to be deleted.
- It also aborts on SIGTERM and when `request.signal` aborts. Vercel sends
  SIGTERM before it stops an instance and allows 500 ms after it. `next start`
  aborts `request.signal` when the caller disconnects, and on SIGTERM it waits
  for open requests before exiting. On Vercel, `request.signal` only aborts on
  a disconnect when `supportsCancellation` is set, and it isn't: nothing shows
  how the scheduler's connection behaves, and a dropped connection shouldn't
  stop a run.
- A stopped import answers 503 with a message to run it again, so a schedule
  run that stopped stays distinguishable from Vercel's own 504. The tournaments
  saved before the stop stay, and the next run skips them.
- `maxDuration` in the route is the only place that sets the time limit; the
  stop time is derived from it. `getDeadline()` from `@vercel/functions` would
  read the platform's deadline, but it only reads a global that the runtime
  sets, and the package brings `execa` and about 20 other packages into the
  production dependencies.
- The 15-minute lease and the lock document stay as they are. They still cover
  what no code can catch: SIGKILL, a crash, or a step that outlasts the 30
  seconds.

## Consequences

- After a stopped run, the next run can start at once.
- A run that would have timed out now ends 30 seconds earlier, so it imports
  slightly less per run.
- Raising `maxDuration` (for example on Vercel Pro) moves the stop time with
  it. Keep it shorter than the lease, and don't set a function duration in
  `vercel.json`, because the route wouldn't see it.
- A PokeAPI or MongoDB call that hangs for more than 30 seconds still runs into
  the limit and leaves the lease until it expires.
