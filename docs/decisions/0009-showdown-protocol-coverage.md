# 9. Reading more of the Showdown protocol

## Context

Battles imported from a Showdown log are parsed by
`ShowdownSimProtocolParser` (`src/services/pokemon/battle.ts`). Each protocol
message becomes an `Action` with a `type`, a readable `name`, a `user` and
`targets`. Messages without a handler were dropped, so items, Dynamax, Z-move
protection, boost resets and swaps, transformations and Ultra Burst never
appeared in a training's timeline.

## Decisions

- New messages are handled: `-item`, `-enditem`, `-cureteam`, `-zbroken`,
  `-endability`, `-transform`, `-invertboost`, `-clearboost`,
  `-clearallboost`, `-clearpositiveboost`, `-clearnegativeboost`,
  `-swapboost`, `-copyboost`, `-swapsideconditions`, `-burst`, and the
  Dynamax volatile on `-start` and `-end`.
- Actions keep the four stored types, `move`, `switch`, `ability` and
  `effect`. `Action.type` is a stored enum, so a new type would be a schema
  change. Messages caused by an ability are `ability`; the rest are `effect`.
- A name reads as "user name targets", like the existing ones: "Rillaboom
  `move: Knock Off removed item Safety Goggles from` Incineroar", "Farigiraf
  `Frisk revealed item Rocky Helmet of` Amoonguss". The source follows
  "due to" when no Pokémon caused it, as in "`ate item Sitrus Berry`".
- New words (`item`, `dynamaxed`, `transformed`, `cleared`, …) live in
  `ActionKeyWords`, so the timeline highlights them and the battle editor
  suggests them.
- A `-enditem` with `[silent]` is skipped: Showdown sends it when an item
  changes hands, and the `-item` line that follows records the trade once.
- A line that misses its Pokémon or item still becomes an action, with
  `unknown` in place of the missing part, as the other handlers do.

## Consequences

- No schema change: names are free text, and no type was added.
- Battles already imported keep their stored actions. Re-importing a battle's
  log shows the new ones.
