# 15. Damage calculator

## Context

Players check damage in Showdown's calculator, typing in both teams by hand.
The app already knows a battle's teams: the user's paste, and what the log
showed of the rival's. It also knows what tournament teams run in each format.
Tournament team sheets have items, abilities, Tera types and moves, but no
spreads or natures, and battle logs show no spreads either.

## Decisions

### The calculator

- It is Smogon's, `@smogon/calc` 0.12.0, pinned exactly
  ([decision 7](0007-dependencies.md)). It knows Gen 9 and Champions, where its
  generation `0` reads `evs` as stat points with the same formulas as
  `StatPointCalculator` ([decision 10](0010-champions-stat-points.md)).
  [Decision 13](0013-speed-tiers.md) avoided it for Speed alone, as a second
  Pokédex. Damage needs its moves, items, abilities and mechanics, so it is
  worth the weight here. The Speed view keeps reading PokéAPI.
- Only `src/services/pokemon/damage.ts` and `calc-names.ts` import it:
  - `DamageService`, one per stat system from `DamageServiceFactory`, turns
    the app's sets into the calc's Pokémon and returns each move's rolls,
    percentages, KO chance and Showdown's description.
  - `CalcNames` resolves names spelled as PokéAPI, Showdown or pastes spell
    them. In Champions it falls back to Scarlet/Violet's data (see below). A
    name neither knows is reported as unknown rather than guessed.
  - The calc's `desc()` throws on 0 damage, so the service checks the range
    first and reports no damage instead.
  - Megas aren't automatic in the calc: a Pokémon holding its own Mega Stone
    has a Mega toggle, on by default.
- `CombinedDamage` adds two attacks into one target, in order, from their
  rolls, with Sitrus Berry healing once between the hits.
- `SpreadHelper` finds the least investment to survive a hit or to KO with
  one, against every roll or all but one, in steps of 4 EVs or 1 stat point,
  keeping the nature or raising the stat.

### What Champions' data lacks

- The calc's Champions data predates Regulation M-D: 0.12.0 has no Regieleki,
  Latios, Heatran or Dondozo, among 32 species and formes, and its mechanics
  lack Transistor, Dragon's Maw and Choice Band/Specs, among others. The calc's
  repository adds them, but no release has them yet. Gen 9's data has all of
  them.
- When a calc's species, item, ability or move is missing from Champions'
  data but in Scarlet/Violet's, that calc uses Scarlet/Violet's data and rules
  (`DamageService.fromScarletViolet`), with the same stats:
  - stat points become EVs as `8 × points − 4` (0 stays 0), at level 50 with
    31 IVs, which gives the same stats as stat points;
  - a move Champions' data has keeps its Champions base power and flags;
  - the description turns the EVs back into stat points;
  - no Tera, which Champions doesn't have.
- Over 8,320 calcs between Pokémon both generations know, these rules gave
  the same ranges as Champions' in 97%. The rest were moves Champions' rules
  zero, such as Hyper Drill. Champions' rules would instead ignore what they
  don't know: Regieleki's Transistor Thunderbolt would be about a quarter too
  low.
- Such a result, a panel with such a Pokémon, and a Matchups row that used
  them are tagged "Scarlet/Violet rules", naming what is missing.
- The Champions catalog lists Scarlet/Violet's species as well, so any
  Pokémon can be calced, including ones Champions doesn't have.
- Bumping `@smogon/calc` to a release with Champions M-D, which needs
  approval as a dependency change, makes this fallback rarely apply.

### Loading

- The calc is about 500 KB. Pages reach it only through `next/dynamic`:
  `src/components/damage` for the calculator, and the Matchups tab's Damage
  view. Other modules import its types with `import type`.
- The battle page's calculator sits in a collapsed panel, so it loads when the
  panel opens. Hovering the panel or pressing "Calc this move" starts loading
  it (`preloadDamageCalculator`).
- A chunk that fails to load shows an error with a Reload button
  (`CalculatorErrorBoundary`): a failed `import()` doesn't retry.

### Spreads

- A set from a paste keeps its spread and nature. Anything else gets a
  preset: max physical or special attack, max physical or special bulk, or no
  investment. A nature known from an open team sheet is kept, and the preset
  only places the investment.
- Nothing shows a rival's spread, so a rival's default is the automatic
  spread: the most attack in the move's category when it attacks, the most
  bulk in that category when it's hit. For a rival that's the worst case, and
  it is labelled so. The user's own Pokémon get it only when the battle shows
  them without a team: there the same spread is the best case, and it is
  labelled that way.
- Items and abilities come from what is known, never from the stronger
  choice, so the calc doesn't assume Choice Specs it hasn't seen.

### What a battle knows

- Imported battles keep each side's team preview or open team sheet in a new,
  optional `Battle.teamSheets: { p1?, p2? }`, where `p1` is always the user.
  Each sheet is its source (`team-preview` or `open-team-sheet`) and at most 6
  members, each with the species and, from a sheet, the item, ability, at most
  4 moves, nature, Tera type and level.
  - The parser reads `|poke|` and `|showteam|` lines, which it used to skip.
    An open team sheet replaces the preview, and a forme the preview hides
    (`Urshifu-*`) is taken from the first switch-in.
  - Moves, items and abilities are spelled as the calc spells them, on the
    server at import.
  - No form edits the sheets, and editing a battle keeps them.
  - Existing battles have none. Logs aren't stored, so they can't be filled
    in without importing the battle again.
- An imported battle takes its format from the log's `|tier|` when its
  training has none. The training's format, which the user chose, still wins.
- `battleKnowledge` gathers what a battle showed of each side: the sheet, the
  Pokémon that came out, their moves, and the items, abilities, Tera types and
  Megas the actions revealed. A rival's build takes each part from the sheet,
  then what the battle revealed, then what tournament teams run most, and the
  calculator tags each part with where it came from.
- The user's side uses the team version the battle was played with
  ([decision 14](0014-team-versions.md)), the current paste with a note when
  that version is no longer kept, then the user's sheet, then presets.
- "Calc this move" replays the battle up to a move (`moveMomentAt`):
  weather, terrain, screens, Helping Hand, stat stages, status, Tera, Mega,
  forme and whether it crit. It opens the calculator on that attacker, target
  and move.
- Edit mode has the same calculator above Notes, reading the rival's Pokémon
  from the turns being edited. "Add to notes" appends a result's description
  to the notes without saving them.

### Common builds

- `GET /api/tournament/common-sets?format=` returns, for the 150 most used
  species of a format's tournaments, the shares of their items, abilities,
  Tera types and moves (`MetagameService.commonSets`).
  - It calls `verifyUserAuth`, validates the format with zod, and is cached
    with `unstable_cache` under the tag `TOURNAMENTS_CACHE_TAG`, so tournament
    writes expire it like the usage ranking.
  - Components read it with `useCommonSetsQueries`, one query per format.
- Tournaments are filed under their regulation ("Reg I"), and battles under
  Showdown's format ("[Gen 9] VGC 2025 Reg I (Bo3)"). `tournamentFormatOf`
  maps one to the other.

### Matchups on the team page

- The "Speed tiers" tab is now "Matchups", with Speed and Damage as vertical
  tabs, like the training analytics (on top at phone width). Hovering the
  Damage tab, or focusing the tab list, starts loading the calculator, and
  switching tabs unmounts the other view.
  Speed is unchanged. Both share the opponents the team is compared with
  (`useMatchupOpponents` and `OpponentPicker`), and the preview of changes to
  the team (`TeamSetEditor`, formerly `TeamSpeedEditor`). Its preview now
  changes the whole spread, nature, item, ability and Tera type, and "Update
  team" still saves a new version.
- The Damage view shows one team member at a time: for each opponent, the
  member's best move into it, the opponent's best common move into the member,
  and who moves first. Opponents use the worst-case spread, and the Speed
  spread chosen for them. The list sorts by threat or usage and paginates, and
  a row opens the full calculator for that pair.
- One member against a top 50, every move both ways, is about 400 calcs. The
  rows are memoized and computed from a deferred value, so typing in the
  preview stays quick while they catch up.

## Consequences

- Old battles work as before. Their calculator knows the Pokémon that came
  out and what they revealed, but not the ones that stayed in the back.
- The calculator's bundle loads on the pages that open it, not on first load.
- The rival's real spread is unknown, so the calculator shows the worst case
  by default, and the user can pick another preset or type one in.
- Common builds have no spreads, because tournament sheets don't publish them.
- A Champions calc that uses Scarlet/Violet's rules skips Champions-only
  mechanics, and says so.
