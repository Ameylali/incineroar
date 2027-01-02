import { type PokemonSet } from '@pkmn/sets';

import {
  CommonSet,
  PokemonUsage,
  SpeedBuild,
  ValueShare,
} from '@/src/types/api';
import {
  battleForm,
  isMegaStone,
  toPokeApiName,
} from '@/src/utils/pokeapi-names';
import { toId } from '@/src/utils/string';

import { hasSpeedAbility, hasSpeedItem, needsItemToLose } from './speed';

/** The share of a Pokémon's sets that a build needs to be listed */
export const MIN_BUILD_SHARE = 0.25;

export interface MetagameOptions {
  /** How many Pokémon to rank */
  top?: number;
  /** The most builds to keep per Pokémon */
  builds?: number;
  /** The share of its sets a build needs */
  minShare?: number;
}

const changesForm = (species: string, item: string) => {
  const name = toPokeApiName(species);
  return battleForm(name, item)?.name !== battleForm(name)?.name;
};

// Any item gives Unburden one to lose, so its items are one build
const ANY_ITEM = '*';

// Which items make different builds: '' for an item that changes nothing
const itemKeyOf = ({ species = '', item, ability }: Partial<PokemonSet>) => {
  if (!item) return '';
  const changesSpeed =
    hasSpeedItem({ item }) || isMegaStone(item) || changesForm(species, item);
  if (changesSpeed) return toId(item);
  return needsItemToLose({ ability }) ? ANY_ITEM : '';
};

const speedBuild = (set: Partial<PokemonSet>) => {
  const itemKey = itemKeyOf(set);
  const ability = hasSpeedAbility(set) ? set.ability : undefined;
  const build: SpeedBuild = {
    item: itemKey ? set.item : undefined,
    ability,
  };
  return { build, key: `${itemKey}|${toId(ability)}` };
};

export const speedBuildOf = (set: Partial<PokemonSet>) => speedBuild(set).build;

/** How many of each value a common set keeps */
export const COMMON_SET_SIZES = {
  items: 3,
  abilities: 2,
  teraTypes: 3,
  moves: 8,
} as const;

type Builds = Map<string, SpeedBuild & { sets: number }>;

interface Tally<T> {
  teams: number;
  of: T;
}

/** Counts values however they are spelled, keeping the first spelling */
class ValueTally {
  protected counts = new Map<string, { value: string; sets: number }>();

  add(value?: string) {
    const key = toId(value);
    if (!value || !key) return;
    const counted = this.counts.get(key) ?? { value, sets: 0 };
    this.counts.set(key, counted);
    counted.sets++;
  }

  top(sets: number, size: number): ValueShare[] {
    return [...this.counts.values()]
      .sort((a, b) => b.sets - a.sets || a.value.localeCompare(b.value))
      .slice(0, size)
      .map(({ value, sets: count }) => ({ value, share: count / sets }));
  }
}

const valueTallies = () => ({
  items: new ValueTally(),
  abilities: new ValueTally(),
  teraTypes: new ValueTally(),
  moves: new ValueTally(),
});

export default class MetagameService {
  private readonly top: number;
  private readonly builds: number;
  private readonly minShare: number;

  constructor({
    top = 50,
    builds = 3,
    minShare = MIN_BUILD_SHARE,
  }: MetagameOptions = {}) {
    this.top = top;
    this.builds = builds;
    this.minShare = minShare;
  }

  /** The Pokémon on the most teams, with the Speed builds they use most */
  topPokemon(teams: (Partial<PokemonSet> | undefined)[][]): PokemonUsage[] {
    return this.bySpecies(
      teams,
      (): Builds => new Map(),
      (builds, set) => {
        const { build, key } = speedBuild(set);
        const counted = builds.get(key) ?? { ...build, sets: 0 };
        builds.set(key, counted);
        counted.sets++;
      },
    ).map(([species, tally]) => ({
      species,
      usage: tally.teams / teams.length,
      builds: this.commonBuilds(tally),
    }));
  }

  /** The Pokémon on the most teams, with their most common items, abilities, Tera types and moves */
  commonSets(teams: (Partial<PokemonSet> | undefined)[][]): CommonSet[] {
    return this.bySpecies(teams, valueTallies, (tallies, set) => {
      tallies.items.add(set.item);
      tallies.abilities.add(set.ability);
      tallies.teraTypes.add(set.teraType);
      const moves = new Set<string>();
      for (const move of set.moves ?? []) {
        if (moves.has(toId(move))) continue;
        moves.add(toId(move));
        tallies.moves.add(move);
      }
    }).map(([species, { teams: sets, of: tallies }]) => ({
      species,
      teams: sets,
      items: tallies.items.top(sets, COMMON_SET_SIZES.items),
      abilities: tallies.abilities.top(sets, COMMON_SET_SIZES.abilities),
      teraTypes: tallies.teraTypes.top(sets, COMMON_SET_SIZES.teraTypes),
      moves: tallies.moves.top(sets, COMMON_SET_SIZES.moves),
    }));
  }

  /** Each species once per team, on the most teams first, then by name */
  private bySpecies<T>(
    teams: (Partial<PokemonSet> | undefined)[][],
    start: () => T,
    add: (tally: T, set: Partial<PokemonSet>) => void,
  ): [string, Tally<T>][] {
    const tallies = new Map<string, Tally<T>>();
    for (const team of teams) {
      const seen = new Set<string>();
      for (const set of team) {
        if (!set?.species || seen.has(set.species)) continue;
        seen.add(set.species);
        const tally = tallies.get(set.species) ?? { teams: 0, of: start() };
        tallies.set(set.species, tally);
        tally.teams++;
        add(tally.of, set);
      }
    }
    return [...tallies]
      .sort(([a, x], [b, y]) => y.teams - x.teams || a.localeCompare(b))
      .slice(0, this.top);
  }

  private commonBuilds({ teams, of: builds }: Tally<Builds>) {
    return [...builds.values()]
      .sort((a, b) => b.sets - a.sets)
      .map(({ sets, ...build }) => ({ ...build, share: sets / teams }))
      .filter(({ share }) => share >= this.minShare)
      .slice(0, this.builds);
  }
}
