# 14. Team versions

## Context

Players change a set or two between events and want to know whether the change
helped. A team had one paste: saving a new one replaced it, and every battle
with the team counted towards one record, whatever paste it was played with.

## Decisions

- A team keeps its current paste in `data`, as before, with two new fields:
  `version`, which starts at 1, and `versionCreatedAt`, when the current
  version was saved.
- Earlier pastes are embedded in the team, in `versions`, each with its number
  and when it was saved:
  - They are only read with their team, and embedding lets one update replace
    the paste and keep the old one together.
  - `select: false` keeps them out of every other read of the team.
  - A team keeps its last 100 earlier versions. An older version loses its
    paste, but its battles keep their version and its record still shows.
- Saving a changed paste starts a new version. Pastes are compared ignoring
  line endings, spaces around lines and extra blank lines
  (`TeamService.samePaste`), and the other fields, such as the name, never
  start one. The edit form asks with a "Save as a new version" checkbox,
  ticked by default; unticking it changes the current version, for example to
  fix a typo.
- Saves can't lose a version: the paste is replaced only if the stored paste
  and version are still the ones read before (a compare-and-set
  `findOneAndUpdate`), with up to three attempts.
- Restoring an earlier version saves its paste as a new version, so the list
  only grows and each version's record stays its own.
- A battle stores `teamVersion`, its team's version when the battle was added
  to the training.
  - Editing a battle can set any version up to the current one.
  - An edit that doesn't send a version keeps the stored one, unless the
    battle moves to another team: then it gets that team's current version.
- Teams and battles saved before this change need no migration:
  - A team without `version` is version 1.
  - A battle without `teamVersion` counts as version 1, the only version its
    team had. Some were played with a paste that was replaced before versions
    were kept, and they stay in version 1's record.
- `GET /api/user/team/[id]/versions` returns each version with:
  - its paste, while kept;
  - what changed since the version before, when both pastes are kept;
  - its record, from the user's battles with the team, grouped by version in
    one aggregate.
- The win rate is wins over wins, losses and ties. Battles without a result
  count as battles, but not towards the rate.
- `TeamVersionService` pairs the sets of two versions by species, so
  reordering a team changes nothing. It lists the Pokémon added and removed,
  and for each pair the item, ability, nature, Tera Type, moves (taken out
  and put in, ignoring their order), EVs or stat points, and IVs.
- Reading versions and restoring one go through `UserRepository`, which checks
  that the team is the user's
  ([decision 1](0001-sessions-and-authorization.md)).
- Restoring is a button, not a form, so it calls
  `POST /api/user/team/[id]/restore` with `{ version }` rather than a server
  action, which the repository keeps for forms. It answers with the team, 404
  for a version the team doesn't have or another user's team, and 400 for a
  version that isn't a whole number from 1. The session cookie is
  `SameSite=Lax`, so cross-site POSTs arrive without it, as for the other
  routes.
- The speed tiers preview saves its changes the same way, with
  `POST /api/user/team/[id]/versions` and `{ data }`: the paste, checked like
  the form's, becomes a new version, as when the form's checkbox is ticked
  ([decision 13](0013-speed-tiers.md)).
- The team page has a Versions tab, newest first. Each version shows:
  - its record and what changed;
  - its paste, with buttons to copy it or restore it after a confirmation.

  The battle page shows the version the battle was played with.

### How the Versions tab reads

- A record reads as good from 55% wins, even from 45% and bad below, in the
  chart colours of the training analytics (green, gold and red), which are
  also used as text colours: the theme's error colour is below 4.5:1 on the
  app background. Fewer than 5 battles with a result is a small sample, in
  grey and marked as such, so one win doesn't read as a good version.
- Trends and the best version only count versions with enough battles. A
  trend compares a version with the nearest older one that has them, in the
  rounded points shown, so the numbers on screen add up.
- Changes are coloured as taken out (red, struck through) and put in (green),
  with a word for screen readers wherever only colour tells them apart.
- Tags drawn by the tab are tinted with a theme colour (`tintedStyle` in
  `src/utils/style.ts`) rather than antd's preset colours, which are light
  backgrounds made for antd's light theme.
- The paste starts hidden behind a "Show paste" button: the sprites in each
  header already show the team, and the pastes pushed the other versions far
  down.
- The win rate chart is HTML and one SVG line, not a chart library: it is a
  single series of at most 20 points, and its points are buttons that open
  their version, which a canvas chart wouldn't give for free. It shows once
  two versions have battles with a result.

## Consequences

- Existing teams and battles keep working as version 1, with no migration.
- A team document grows with its versions: at most 100 pastes of a few
  kilobytes, far below MongoDB's 16 MB limit.
- The battle page's team preview shows the team's current paste, not the
  version the battle was played with.
- Going back to an earlier paste adds a new version instead of reopening the
  old one, so the battles played with each stay apart.
