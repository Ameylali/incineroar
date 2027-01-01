# 13. Speed tiers

## Context

In doubles, who moves first decides most turns, and players plan around
Tailwind, Trick Room, Choice Scarf, Icy Wind, paralysis and weather abilities.
The team page only showed the sets, so players worked out their Speeds and
their opponents' by hand. Pokémon Champions uses stat points instead of EVs
(decision 10), brings Mega Evolution back and has no Terastallization.

## Decisions

- `SpeedService` (`src/services/pokemon/speed.ts`) works out Speed as
  Showdown does in battle:
  - VGC is level 50: higher levels go down to 50, lower ones stay. IVs default
    to 31. Stat points follow Showdown's Champions mod: `base + SP + 20`, then
    the nature.
  - Stat stages apply first, then the other modifiers, chained in 4096ths
    with Showdown's rounding, and paralysis halves last.
- Modifiers with the same multiplier are one group, as the player sees them:
  - ×2: Tailwind, +2, Unburden, Chlorophyll, Swift Swim, Sand Rush, Slush Rush,
    Surge Surfer.
  - ×1.5: +1, Choice Scarf, Quick Feet, Protosynthesis, Quark Drive.
  - ×2/3: -1. ×1/2: -2, paralysis, Iron Ball, Slow Start. ×1/4: Swamp.

  A group adds a row per Pokémon, naming the modifiers that apply to it. When
  rounding gives its modifiers different Speeds, each Speed gets its own row:
  with a Choice Scarf, paralysis gives 77 where -2 gives 76.

- A modifier only applies when it can:
  - An ability needs the set to have it. Protosynthesis and Quark Drive need
    Speed to be the highest stat, and Unburden needs an item to lose.
  - Electric types, Limber, Comatose and Purifying Salt can't be paralyzed,
    and Quick Feet ignores its Speed drop.
  - Choice Scarf and Iron Ball only apply to sets without a Speed item. A held
    Speed item always applies, except with Unburden.
- One group's modifier applies at a time, on top of the held item. Boosts stop
  at ±2, the stages doubles players set up or suffer.
- Each group applies to the team, to the others, or to both, so a player can
  find when the team outspeeds the others: under its own Tailwind, say, or
  against their Choice Scarf. Trick Room applies to everyone.
- Any Pokémon can be compared at a preset spread: Fastest (252 EVs or 32 SP,
  +Spe nature), Max (the same, neutral nature), Neutral (no investment) or
  Slowest (-Spe nature, and 0 IVs with EVs). Comparisons have no item or
  ability.
- The top 50 of the team's format can be compared at a preset spread too:
  - `MetagameService` (`src/services/pokemon/metagame.ts`) ranks Pokémon by
    the share of the format's tournament teams that have them.
  - Tournament teams list items and abilities but not spreads, so a build is
    a set's Speed item, Mega Stone or form-changing item, such as Zacian's
    Rusted Sword, and its Speed ability. With Unburden, holding an item
    matters too: any item gives it one to lose, so all of them are one build,
    and a build without one is tagged "No item". A Pokémon shows up to 3
    builds, each on at least 25% of its sets (`MIN_BUILD_SHARE`). The tab
    names the Pokémon with no build that common, rather than show a rare one
    as theirs. Booster Energy is no build: the ×1.5 group applies
    Protosynthesis and Quark Drive whatever activates them.
  - Formats match ignoring case, spaces, punctuation and "regulation (set)",
    so "Reg M-D" is "Regulation Set M-D". The season doesn't count.
  - `GET /api/tournament/usage?format=` needs a signed-in user. Like the
    other reads, it is an API route, since server actions are kept for forms:
    the route reads the format's teams through `TournamentRepository` and
    ranks them itself. Its answer is cached for an hour per format with
    `unstable_cache`. The tab asks for it only when the player does.
  - The top 50 of another format can be added alongside, to prepare for the
    next regulation or to see how a format's ranking differs from the last.
    Its rows are tagged with the format, and its summary names it. The same
    Pokémon in two formats never ties with itself.
  - The formats offered are those of the stored tournaments, grouped as above
    and named by their most common spelling, leaving out the team's. They
    come from `GET /api/tournament/formats`, the latest season's first, then
    the most played. Listing them reads every tournament, so the list is
    cached for an hour too.
  - Both caches are tagged `tournaments`. Adding, deleting or importing
    tournaments calls `expireTournamentReads`
    (`src/utils/tournament-cache.ts`), so the next read computes them again,
    and a new tournament or format shows up at once. Without it, Next's data
    cache, which outlives restarts and deployments, would hide a new format
    for up to an hour. The import expires them even when it stops early,
    since it may have saved some tournaments. `revalidateTag` only works
    within a request, so the routes and the form action call it, not the
    repository. The local-only `/dev` page doesn't. It uses `{ expire: 0 }` rather than the stale-while-revalidate
    `'max'` profile, so the first read after a change isn't stale.
- Once others are listed, the team's rows have a tinted background, a left
  accent, a bold name and a "Your team" tag, so colour isn't the only cue.
- Forms are the ones the Pokémon battles in:
  - A Mega Stone holder gets a Mega row, with the Mega's base stats and
    ability. Its PokéAPI name is the holder's or its species' name plus
    `-mega`, and `-x`, `-y` or `-z` for stones named with one. Showdown's 93
    Mega Stones all end in "ite" or, like Charizardite X, "ite" and a letter;
    the only other items ending in "ite" are Eviolite and Black Augurite.
    Checked against Showdown's items, the rule finds all 97 Megas on PokéAPI.
  - Since Gen 7 the Mega's Speed counts on the turn it Mega Evolves; Champions
    is assumed to keep that.
  - A Pokémon never ties with its own Mega or its other builds.
  - Terapagos battles in its Terastal Form, and Zacian and Zamazenta holding
    their Rusted item are Crowned. Forms that change mid-battle, such as
    Minior's, keep the form the set names.
- A preview, "Try changes to your team", changes the team's sets to see where
  they would land, and saves them to the team when asked (`TeamSpeedEditor`):
  - For each Pokémon: its Speed EVs (0 to 252, in steps of 4 on the slider)
    or stat points (0 to 32), its Speed IV with EVs, its nature, grouped as
    raising, keeping or lowering Speed, its item and its ability. The other
    stats keep the paste's values, which still decide whether Protosynthesis
    and Quark Drive boost Speed.
  - Items offer no item, the set's own, the ones that change Speed as held,
    then PokéAPI's list, loaded once the preview opens. A Mega Stone adds its
    Mega, a Rusted item its Crowned form, and an ability its modifiers.
    Abilities offer the set's own and the ones PokéAPI gives the Pokémon.
  - Each Pokémon shows its Speed with its held item, and its Mega's, with
    what they were, and how much the set invests in all its stats, warning
    above 510 EVs or 66 SP. Too much is allowed, as a preview.
  - Edited Pokémon are tagged "Edited" on the ladder. A Pokémon or the whole
    team can be reset. The set as the team has it is still looked up, off the
    ladder, for the Speed it had.
  - Changes are kept by the set's place and species, so they don't carry
    over to another Pokémon when the team changes. They last until the page
    is left, or until they are saved.
  - "Update team", once confirmed, saves the changes as the team's new
    version, through `POST /api/user/team/[id]/versions`
    ([decision 14](0014-team-versions.md)); the paste it replaces stays in
    Versions. Only the edited sets are rewritten, as Showdown exports them
    and spelled as the paste has them (`TeamService.editSets`); the other
    sets, the blank lines between them and the line endings keep their text.
  - Once the team is refetched with the new paste, the changes are dropped,
    unless they changed while it saved.
- Base stats come from PokéAPI through the cached Pokémon queries, with
  `toPokeApiName` translating Showdown's names. No dependency was added: a
  damage calculator such as `@smogon/calc` would bring a second Pokédex.
- The tab lists the fastest first, or the slowest first under Trick Room, tags
  ties, shows the loaded Pokémon while others load, names the ones that failed
  with a Retry button, and says when the list is empty.

## Consequences

- No schema change: the tiers come from the stored paste, and the top 50 from
  the stored tournaments. Its query reads every team of the format's
  tournaments; an index on the tournaments' `format` would speed it up, but
  needs a schema change.
- The top 50 all get the chosen spread, as tournaments don't publish theirs.
- Two modifiers at once, such as Tailwind and +1, are not shown.
- Only what changes Speed can be previewed or saved from it; other stats,
  which only matter to Protosynthesis and Quark Drive, keep the paste's
  values. An edited set loses what Showdown's export doesn't write, such as a
  comment in it or trailing spaces.
- A Pokémon PokéAPI doesn't know, such as a CAP, is listed as failed to load.
- The end-to-end test reads PokéAPI, like the sprites in the other tests.
