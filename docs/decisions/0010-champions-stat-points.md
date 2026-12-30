# 10. Pokémon Champions stat points

## Context

Pokémon Champions replaced EVs with stat points (SP): at most 32 in a stat and
66 in total. Showdown checks these limits for every format whose mod is
`champions`, and its pastes keep the `EVs:` line for them, so
`EVs: 32 HP / 2 Atk / 32 SpD` is read as EVs. Champions has no Terastallization
either. Teams and tournaments store the paste as text, and the set card scaled
those values to 252 EVs, so a stat with 32 SP showed as a 13% bar.

## Decisions

- A team or tournament has a `statSystem`, `evs` or `sp`, which
  `TeamService.statSystem` works out when it is read:
  - The format decides first. "Champions" or a Regulation M name
    (`[Gen 9 Champions] VGC 2026 Reg M-D`, `gen9championsvgc2026regmd`,
    `reg m-b`) means SP. An older regulation, series or generation
    (`reg h`, `gen9vgc2025regh`, `vgc 2024 series 12`) means EVs.
  - Otherwise the spreads decide: SP when some stat is invested and every
    spread fits the SP limits. A tournament looks at all its teams at once.
- `statSystem` is a Mongoose virtual, like `parsedTeam`, so it is in every API
  response and never stored.
- With SP, the set card says "SP", scales its bars to 32 and hides the Tera
  type. The metagame usage card names its spreads tab "SP" and hides Tera
  types. The team form says when it will read a paste as SP, so a wrong format
  can be fixed before saving.
- Metagame analytics stay per tournament, and a tournament has one format, so
  SP and EV spreads never mix. The analytics response keeps its `evs` field.
- `@pkmn/sets` stays on 5.2.0: version 8 only adds a stat calculator that knows
  SP, and nothing shows computed stats yet.

## Consequences

- No schema change and no migration: existing teams show SP as soon as their
  format or spreads say so.
- A team with a free-text format such as "VGC 2026" and only tiny EV spreads
  (every Pokémon at most 32 in a stat and 66 in total) reads as SP. Setting the
  format fixes it.
