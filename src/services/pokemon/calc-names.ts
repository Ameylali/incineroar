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

/**
 * The calculator's names for what the app stores: PokéAPI species from
 * tournaments ("tornadus-incarnate"), lowercase Showdown species from battles
 * ("indeedee-female") and pastes ("Mr. Rime"), and moves, items and abilities
 * however they are spelled ("Kings Shield", "choice-scarf").
 */
export class CalcNames {
  protected speciesByKey = new Map<string, string>();

  constructor(readonly gen: CalcGeneration) {
    for (const species of gen.species) {
      const key = speciesKey(species.name);
      // the base form comes first: Sinistcha before Sinistcha-Masterpiece
      if (!this.speciesByKey.has(key)) {
        this.speciesByKey.set(key, species.name);
      }
    }
  }

  /** Its species, or the species its name starts with: Urshifu for urshifu-single-strike */
  species(name?: string): string | undefined {
    if (!name) return undefined;
    let parts = speciesKey(name).split('-');
    while (parts.length) {
      const species = this.speciesByKey.get(parts.join('-'));
      if (species) return species;
      parts = parts.slice(0, -1);
    }
    return undefined;
  }

  move(name?: string) {
    return name ? this.gen.moves.get(toID(name))?.name : undefined;
  }

  item(name?: string) {
    return name ? this.gen.items.get(toID(name))?.name : undefined;
  }

  ability(name?: string) {
    return name ? this.gen.abilities.get(toID(name))?.name : undefined;
  }

  nature(name?: string) {
    return name ? this.gen.natures.get(toID(name))?.name : undefined;
  }
}

export class CalcNamesFactory {
  protected static names = new Map<GenerationNum, CalcNames>();

  static forGeneration(num: GenerationNum) {
    let names = CalcNamesFactory.names.get(num);
    if (!names) {
      names = new CalcNames(Generations.get(num));
      CalcNamesFactory.names.set(num, names);
    }
    return names;
  }

  static forStatSystem(statSystem: StatSystem) {
    return CalcNamesFactory.forGeneration(calcGenerationNum(statSystem));
  }
}
