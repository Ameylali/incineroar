import { type PokemonSet } from '@/src/services/pokemon';
import type { CalcPokemon } from '@/src/services/pokemon/damage';
import { Battle, CommonSet } from '@/src/types/api';
import {
  BattleKnowledge,
  commonSetOf,
  findKnown,
  knownBuild,
  KnownPokemon,
  SideKnowledge,
  speciesKey,
} from '@/src/utils/battle-knowledge';
import { moveMomentAt, PokemonMoment } from '@/src/utils/battle-state';

import {
  BuildPart,
  CalcOption,
  CalcScenario,
  CalcSideId,
  CalcSource,
} from './types';

/** "urshifu-rapid-strike" reads "Urshifu-Rapid-Strike" */
export const speciesName = (species: string) =>
  species.replace(
    /(^|[\s-])(\p{Ll})/gu,
    (_, before: string, letter: string) => `${before}${letter.toUpperCase()}`,
  );

const NEVER_CAME_OUT = 'It never came out';

/** The ones that came out first */
const appearedFirst = (options: (CalcOption & { appeared: boolean })[]) =>
  [...options]
    .sort((a, b) => Number(b.appeared) - Number(a.appeared))
    .map(({ appeared: _, ...option }) => option);

/**
 * The likeliest build of each Pokémon the battle showed: its sheet, what it
 * revealed, then what tournament teams run most. Its spread is the worst
 * case, as nothing shows spreads.
 */
export const knownOptions = (
  side: SideKnowledge,
  commonSets?: CommonSet[],
): CalcOption[] =>
  appearedFirst(
    side.pokemon.map((pokemon) => {
      const build = knownBuild(
        pokemon,
        commonSetOf(pokemon.species, commonSets),
      );
      const sources: Partial<Record<BuildPart, CalcSource>> = {
        spread: 'preset',
        ...(build.nature && { nature: build.nature.source }),
        ...(build.item && { item: build.item.source }),
        ...(build.ability && { ability: build.ability.source }),
        ...(build.teraType && { teraType: build.teraType.source }),
      };
      const set: CalcPokemon = {
        species: build.species,
        spread: 'auto',
        moves: build.moves.map(({ value }) => value),
        ...(build.level && { level: build.level }),
        ...(build.nature && { nature: build.nature.value, natureKnown: true }),
        ...(build.item && { item: build.item.value }),
        ...(build.ability && { ability: build.ability.value }),
        ...(build.teraType && { teraType: build.teraType.value }),
      };
      return {
        key: speciesKey(pokemon.species),
        name: speciesName(pokemon.species),
        set,
        sources,
        moveSources: build.moves.map(({ source }) => source),
        ...(build.mega && { megaForme: build.mega }),
        ...(!pokemon.appeared && { note: NEVER_CAME_OUT }),
        appeared: pokemon.appeared,
      };
    }),
  );

/** A team's sets as the calculator's options, in the battle's order if given */
export const teamOptions = (
  sets: Partial<PokemonSet>[],
  source: Extract<CalcSource, 'team' | 'current-team'>,
  side?: SideKnowledge,
  note?: string,
): CalcOption[] =>
  appearedFirst(
    sets.flatMap((set) => {
      if (!set.species) return [];
      const known = side && findKnown(side, set.species);
      const parts: BuildPart[] = ['spread', 'nature'];
      if (set.item) parts.push('item');
      if (set.ability) parts.push('ability');
      if (set.teraType) parts.push('teraType');
      const moves = (set.moves ?? []).filter(Boolean);
      return [
        {
          key: speciesKey(known?.species ?? set.species),
          name: speciesName(set.species),
          set: {
            species: set.species,
            level: set.level,
            nature: set.nature,
            natureKnown: !!set.nature,
            item: set.item || undefined,
            ability: set.ability || undefined,
            evs: set.evs,
            ivs: set.ivs,
            teraType: set.teraType || undefined,
            moves,
          },
          sources: Object.fromEntries(parts.map((part) => [part, source])),
          moveSources: moves.map(() => source),
          ...(known?.mega && { megaForme: known.mega }),
          ...(note
            ? { note }
            : known && !known.appeared && { note: NEVER_CAME_OUT }),
          appeared: !side || !!known?.appeared,
        },
      ];
    }),
  );

/**
 * The user's side: their team as it was in the battle or, failing that, as
 * it is now, and then what the battle showed of Pokémon not on it
 */
export const myOptions = ({
  version,
  current,
  side,
}: {
  version?: Partial<PokemonSet>[];
  current?: Partial<PokemonSet>[];
  side: SideKnowledge;
}): CalcOption[] => {
  const team = version
    ? teamOptions(version, 'team', side)
    : current
      ? teamOptions(
          current,
          'current-team',
          side,
          "The team as it is now: this battle's version wasn't found",
        )
      : [];
  const keys = new Set(team.map(({ key }) => key));
  return [...team, ...knownOptions(side).filter(({ key }) => !keys.has(key))];
};

const SIDE_OF: Record<'p1' | 'p2', CalcSideId> = { p1: 'mine', p2: 'theirs' };

const optionKeyOf = (pokemon: KnownPokemon) => speciesKey(pokemon.species);

const stateOf = (moment: PokemonMoment): Partial<CalcPokemon> => ({
  boosts: moment.boosts,
  status: moment.status ?? '',
  terastallized: moment.terastallized,
  mega: moment.mega,
  ...(moment.forme && { species: moment.forme }),
});

/** "Calc this move": the move of a battle's action, as it was used */
export const scenarioAt = (
  battle: Pick<Battle, 'turns' | 'format'>,
  knowledge: BattleKnowledge,
  turnPosition: number,
  actionPosition: number,
): CalcScenario | undefined => {
  const moment = moveMomentAt(battle, knowledge, turnPosition, actionPosition);
  if (!moment) return undefined;
  const { attacker, field } = moment;
  // a move on its partner has no rival to calculate against
  const defender =
    moment.defender?.side !== attacker.side ? moment.defender : undefined;
  return {
    id: `${turnPosition}-${actionPosition}`,
    attackerSide: SIDE_OF[attacker.side],
    attacker: optionKeyOf(attacker.pokemon),
    ...(defender && { defender: optionKeyOf(defender.pokemon) }),
    move: moment.move,
    attackerState: stateOf(attacker),
    ...(defender && { defenderState: stateOf(defender) }),
    field: defender ? field : { ...field, defenderSide: {} },
    crit: moment.crit,
  };
};
