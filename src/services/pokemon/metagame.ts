import { type PokemonSet } from '@pkmn/sets';

import { PokemonUsage, SpeedBuild } from '@/src/types/api';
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

interface Tally {
  teams: number;
  builds: Map<string, SpeedBuild & { sets: number }>;
}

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
    const tallies = new Map<string, Tally>();
    for (const team of teams) {
      const seen = new Set<string>();
      for (const set of team) {
        if (!set?.species || seen.has(set.species)) continue;
        seen.add(set.species);
        const tally: Tally = tallies.get(set.species) ?? {
          teams: 0,
          builds: new Map(),
        };
        tallies.set(set.species, tally);
        tally.teams++;
        const { build, key } = speedBuild(set);
        const counted = tally.builds.get(key) ?? { ...build, sets: 0 };
        tally.builds.set(key, counted);
        counted.sets++;
      }
    }
    return [...tallies]
      .sort(([a, x], [b, y]) => y.teams - x.teams || a.localeCompare(b))
      .slice(0, this.top)
      .map(([species, tally]) => ({
        species,
        usage: tally.teams / teams.length,
        builds: this.commonBuilds(tally),
      }));
  }

  private commonBuilds({ teams, builds }: Tally) {
    return [...builds.values()]
      .sort((a, b) => b.sets - a.sets)
      .map(({ sets, ...build }) => ({ ...build, share: sets / teams }))
      .filter(({ share }) => share >= this.minShare)
      .slice(0, this.builds);
  }
}
