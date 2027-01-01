import { type PokemonSet } from '@pkmn/sets';

import { toId } from '@/src/utils/string';

type StatsTable = PokemonSet['evs'];
export type StatKey = keyof StatsTable;

export const STAT_KEYS: StatKey[] = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];

/** What a preview changes in a set, to see what it would do */
export interface SetChanges {
  /** Its EVs, or stat points, in the stats it changes */
  evs?: Partial<StatsTable>;
  /** Its IVs in the stats it changes, with EVs */
  ivs?: Partial<StatsTable>;
  nature?: string;
  /** An empty name takes its item away */
  item?: string;
  ability?: string;
  teraType?: string;
}

const table = (value: number): StatsTable => ({
  hp: value,
  atk: value,
  def: value,
  spa: value,
  spd: value,
  spe: value,
});

/** The set as a preview changes it */
export const withSetChanges = (
  set: Partial<PokemonSet>,
  { evs, ivs, nature, item, ability, teraType }: SetChanges,
): Partial<PokemonSet> => ({
  ...set,
  ...(nature !== undefined && { nature }),
  ...(item !== undefined && { item: item || undefined }),
  ...(ability !== undefined && { ability }),
  ...(teraType !== undefined && { teraType }),
  ...(evs && { evs: { ...table(0), ...set.evs, ...evs } }),
  ...(ivs && { ivs: { ...table(31), ...set.ivs, ...ivs } }),
});

const differingStats = (
  changed: Partial<StatsTable> | undefined,
  current: Partial<StatsTable> | undefined,
  missing: number,
) => {
  const differing = Object.entries(changed ?? {}).filter(
    ([stat, value]) =>
      value !== undefined && value !== (current?.[stat as StatKey] ?? missing),
  );
  return differing.length > 0
    ? (Object.fromEntries(differing) as Partial<StatsTable>)
    : undefined;
};

/** Only the changes that make the set differ, so undoing one drops it */
export const differingChanges = (
  set: Partial<PokemonSet>,
  changes: SetChanges,
): SetChanges => {
  const evs = differingStats(changes.evs, set.evs, 0);
  const ivs = differingStats(changes.ivs, set.ivs, 31);
  const differs = (key: 'nature' | 'item' | 'ability' | 'teraType') =>
    changes[key] !== undefined && toId(changes[key]) !== toId(set[key]);
  return {
    ...(evs && { evs }),
    ...(ivs && { ivs }),
    ...(differs('nature') && { nature: changes.nature }),
    ...(differs('item') && { item: changes.item }),
    ...(differs('ability') && { ability: changes.ability }),
    ...(differs('teraType') && { teraType: changes.teraType }),
  };
};

/** A Pokémon on the team, keyed as the preview keys its changes */
export interface TeamSlot {
  /** Its place on the team, as the paste orders it */
  index: number;
  /** Its place and species, so a new set at that place loses the changes */
  key: string;
  species: string;
  set: Partial<PokemonSet>;
}

/** The team's sets that name a species */
export const slotsOf = (team: Partial<PokemonSet>[]): TeamSlot[] =>
  team.flatMap((set, index) =>
    set.species
      ? [
          {
            index,
            key: `${index}-${toId(set.species)}`,
            species: set.species,
            set,
          },
        ]
      : [],
  );
