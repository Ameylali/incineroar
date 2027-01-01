import { PokemonSet, Sets } from '@pkmn/sets';

import { StatSystem } from '@/src/types/api';
import { normalizeSpeciesName } from '@/src/utils/string';

// Showdown's limits for every Pokémon Champions format
export const STAT_POINT_LIMITS = { perStat: 32, total: 66 } as const;

// "[Gen 9 Champions] VGC 2026 Reg M-D", "reg m-b", "Regulation Set M-A"
const CHAMPIONS_FORMAT =
  /champions|reg(?:ulation)?(?:\s*set)?[\s-]*m(?:-?[a-z])?\b/i;
// "gen9vgc2025regh", "reg h", "Regulation I", "vgc 2024 series 12"
const EV_FORMAT =
  /\bgen\s*\d|series\s*\d|reg(?:ulation)?(?:\s*set)?[\s-]*[a-l]\b/i;

// A blank line separates sets
const SET_BREAK = /\r\n\r\n|\n\n|\r\r/;
// Splits on the breaks and keeps them, as every other part
const SET_BREAKS_KEPT = new RegExp(`(${SET_BREAK.source})`);

// A blank line separates sets, so blank lines are collapsed, not dropped
export const normalizePaste = (paste: string) =>
  paste
    .split(/\r\n|\r|\n/)
    .map((line) => line.trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

export default class TeamService {
  parseTeam(rawTeam: string): Partial<PokemonSet>[] {
    const pokes = rawTeam.split(SET_BREAK);
    return pokes.map((poke) => {
      const set = Sets.importSet(poke);
      return set
        ? {
            ...set,
            species: set.species
              ? normalizeSpeciesName(set.species)
              : set.species,
          }
        : set;
    });
  }

  /** Whether two pastes differ only in spacing or line endings */
  samePaste(paste: string, otherPaste: string): boolean {
    return normalizePaste(paste) === normalizePaste(otherPaste);
  }

  encodeTeam(team: Partial<PokemonSet>[]): string {
    const pokes = team.map((set) => Sets.exportSet(set));
    return pokes.join('').slice(0, -4);
  }

  /**
   * The paste with the sets `edit` returns rewritten as Showdown exports
   * them, in its line endings. `edit` gets each set as the paste spells it,
   * and its place in `parseTeam`; the others keep their text.
   */
  editSets(
    paste: string,
    edit: (
      set: Partial<PokemonSet>,
      index: number,
    ) => Partial<PokemonSet> | undefined,
  ): string {
    const newline = /\r\n|\r|\n/.exec(paste)?.[0] ?? '\n';
    return paste
      .split(SET_BREAKS_KEPT)
      .map((part, at) => {
        // the breaks are every other part
        const set = at % 2 === 0 ? Sets.importSet(part) : undefined;
        const edited = set && edit(set, at / 2);
        if (!edited) return part;
        return Sets.exportSet(edited)
          .split('\n')
          .map((line) => line.trimEnd())
          .filter(Boolean)
          .join(newline);
      })
      .join('');
  }

  /**
   * Champions pastes keep the "EVs:" line for stat points, so the format
   * decides, and the spreads only when the format doesn't say.
   */
  statSystem(team: Partial<PokemonSet>[], format?: string): StatSystem {
    return this.statSystemOfFormat(format) ?? this.statSystemOfSets(team);
  }

  statSystemOfFormat(format = ''): StatSystem | undefined {
    if (CHAMPIONS_FORMAT.test(format)) return 'sp';
    if (EV_FORMAT.test(format)) return 'evs';
    return undefined;
  }

  /** Stat points when some stat is invested and every spread fits the limits */
  statSystemOfSets(sets: (Partial<PokemonSet> | undefined)[]): StatSystem {
    const spreads = sets.flatMap((set) =>
      set?.evs ? [Object.values(set.evs)] : [],
    );
    const invested = spreads.some((spread) => spread.some((value) => value));
    const fitsStatPoints = spreads.every(
      (spread) =>
        spread.every((value) => value <= STAT_POINT_LIMITS.perStat) &&
        spread.reduce((total, value) => total + value, 0) <=
          STAT_POINT_LIMITS.total,
    );
    return invested && fitsStatPoints ? 'sp' : 'evs';
  }
}
