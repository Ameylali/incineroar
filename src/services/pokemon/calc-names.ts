import { type GenerationNum, Generations, toID } from '@smogon/calc';

import { StatSystem } from '@/src/types/api';
import { toPokeApiName } from '@/src/utils/pokeapi-names';
import { normalizeSpeciesName } from '@/src/utils/string';

export type CalcGeneration = ReturnType<typeof Generations.get>;

/** Champions is the calculator's generation 0, where EVs hold stat points */
export const calcGenerationNum = (statSystem: StatSystem): GenerationNum =>
  statSystem === 'sp' ? 0 : 9;

const speciesKey = (name: string) =>
  toPokeApiName(normalizeSpeciesName(name.replace(/-\*$/, '')));

type DataKind = 'species' | 'moves' | 'items' | 'abilities';

/**
 * The calculator's names for what the app stores: PokéAPI species from
 * tournaments ("tornadus-incarnate"), lowercase Showdown species from battles
 * ("indeedee-female") and pastes ("Mr. Rime"), and moves, items and abilities
 * however they are spelled ("Kings Shield", "choice-scarf"). Names its data
 * lacks come from the fallback's, when it has one.
 */
export class CalcNames {
  protected speciesByKey = new Map<string, string>();

  constructor(
    readonly gen: CalcGeneration,
    readonly fallback?: CalcNames,
  ) {
    for (const species of gen.species) {
      const key = speciesKey(species.name);
      // the base form comes first: Sinistcha before Sinistcha-Masterpiece
      if (!this.speciesByKey.has(key)) {
        this.speciesByKey.set(key, species.name);
      }
    }
  }

  protected speciesOf(key: string): string | undefined {
    return this.speciesByKey.get(key) ?? this.fallback?.speciesOf(key);
  }

  /** Its species, or the species its name starts with: Urshifu for urshifu-single-strike */
  species(name?: string): string | undefined {
    if (!name) return undefined;
    let parts = speciesKey(name).split('-');
    while (parts.length) {
      const species = this.speciesOf(parts.join('-'));
      if (species) return species;
      parts = parts.slice(0, -1);
    }
    return undefined;
  }

  protected named(
    kind: Exclude<DataKind, 'species'>,
    name?: string,
  ): string | undefined {
    if (!name) return undefined;
    return (
      this.gen[kind].get(toID(name))?.name ?? this.fallback?.named(kind, name)
    );
  }

  move(name?: string) {
    return this.named('moves', name);
  }

  item(name?: string) {
    return this.named('items', name);
  }

  ability(name?: string) {
    return this.named('abilities', name);
  }

  nature(name?: string) {
    return name ? this.gen.natures.get(toID(name))?.name : undefined;
  }

  /** Whether its own data has a name it gave, rather than its fallback's */
  owns(kind: DataKind, name: string) {
    return !!this.gen[kind].get(toID(name));
  }
}

/** Champions' data predates some of its Pokémon, which Scarlet/Violet's has */
const FALLBACKS: Partial<Record<GenerationNum, GenerationNum>> = { 0: 9 };

export class CalcNamesFactory {
  protected static names = new Map<GenerationNum, CalcNames>();

  static forGeneration(num: GenerationNum): CalcNames {
    let names = CalcNamesFactory.names.get(num);
    if (!names) {
      const fallback = FALLBACKS[num];
      names = new CalcNames(
        Generations.get(num),
        fallback === undefined
          ? undefined
          : CalcNamesFactory.forGeneration(fallback),
      );
      CalcNamesFactory.names.set(num, names);
    }
    return names;
  }

  static forStatSystem(statSystem: StatSystem) {
    return CalcNamesFactory.forGeneration(calcGenerationNum(statSystem));
  }
}
