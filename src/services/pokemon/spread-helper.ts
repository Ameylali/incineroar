import { type PokemonSet } from '@pkmn/sets';

import { StatSystem } from '@/src/types/api';

import {
  type CalcField,
  type CalcPokemon,
  type CombinedResult,
  type DamageResult,
  type DamageService,
  DamageServiceFactory,
  type MoveOptions,
} from './damage';
import { NATURE_NAMES, natureEffect, type StatID } from './speed';

type StatsTable = PokemonSet['evs'];
type Stat = keyof StatsTable;

/** Against every roll, or all but the highest (survive) or lowest (KO) one */
export type RollTarget = 'all' | 'most';

export interface SpreadSuggestion {
  nature: string;
  /** The whole spread: its other stats as they were */
  evs: StatsTable;
  /** The stats the suggestion invests in */
  invested: Partial<StatsTable>;
  /** What it spends on them */
  spent: number;
}

export interface SurviveSuggestion extends SpreadSuggestion {
  /** The hit it takes with this spread */
  result: DamageResult;
}

export interface KOSuggestion extends SpreadSuggestion {
  /** The hits it lands with this spread */
  result: CombinedResult;
}

interface HelperOptions extends MoveOptions {
  field?: CalcField;
  target?: RollTarget;
}

const STATS: Stat[] = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];

/** 15 of 16 rolls */
const MOST = 15 / 16;

const natureFor = (raised: StatID, lowered: StatID) =>
  NATURE_NAMES.find((name) => {
    const effect = natureEffect(name);
    return effect?.raised === raised && effect.lowered === lowered;
  })!;

/** The smallest value in [0, max], in steps, that passes, if any does */
const smallest = (
  max: number,
  step: number,
  passes: (n: number) => boolean,
) => {
  let low = 0;
  let high = Math.floor(max / step);
  if (!passes(high * step)) return undefined;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (passes(middle * step)) high = middle;
    else low = middle + 1;
  }
  return low * step;
};

/**
 * The least a set needs to invest to survive a hit, or to KO with one, in
 * EVs or stat points, with its nature or one that raises the stat
 */
export class SpreadHelper {
  constructor(readonly damage: DamageService) {}

  protected get step() {
    return this.damage.statSystem === 'evs' ? 4 : 1;
  }

  /** The spread it has now, resolving a preset against this move */
  protected resolve(
    set: CalcPokemon,
    role: 'attacker' | 'defender',
    move: string,
  ) {
    const category = this.damage.moveCategory(move) ?? 'Physical';
    const { evs, nature } = this.damage.spreadFor(set, role, category);
    return {
      evs: Object.fromEntries(
        STATS.map((stat) => [stat, evs?.[stat] ?? 0]),
      ) as StatsTable,
      nature: this.damage.names.nature(nature) ?? 'Serious',
    };
  }

  /** Its nature, and the one raising `stat` that lowers what it lowered */
  protected natures(nature: string, stat: StatID, fallback: StatID) {
    const lowered = natureEffect(nature)?.lowered;
    const raised = natureFor(
      stat,
      lowered && lowered !== stat ? lowered : fallback,
    );
    return raised === nature ? [nature] : [nature, raised];
  }

  protected lowerAttack(species: string): StatID {
    const base = this.damage.baseStats(species);
    return base && base.atk < base.spa ? 'atk' : 'spa';
  }

  /** What the stats other than these leave to spend, in steps */
  protected budget(evs: StatsTable, stats: Stat[]) {
    const { total } = this.damage.limits;
    const spent = STATS.filter((stat) => !stats.includes(stat)).reduce(
      (sum, stat) => sum + evs[stat],
      0,
    );
    const left = Math.max(total - spent, 0);
    return left - (left % this.step);
  }

  /** The least HP and defence to survive the move, cheapest first */
  minToSurvive(
    attacker: CalcPokemon,
    defender: CalcPokemon,
    move: string,
    { field = {}, target = 'all', ...options }: HelperOptions = {},
  ): SurviveSuggestion[] {
    const stats = this.damage.moveStats(move);
    if (!stats) return [];
    const { evs, nature } = this.resolve(defender, 'defender', move);
    const defence = stats.defensive;
    const budget = this.budget(evs, ['hp', defence]);
    const { perStat } = this.damage.limits;

    const hit = (set: CalcPokemon) =>
      this.damage.calculate(attacker, set, move, field, options);
    const survives = (result?: DamageResult) => {
      if (!result) return false;
      const rolls = [...result.rolls].sort((a, b) => a - b);
      const roll =
        target === 'all' ? rolls.at(-1)! : (rolls.at(-2) ?? rolls[0]);
      return roll < result.defenderHP;
    };

    const natures = this.natures(
      nature,
      defence,
      this.lowerAttack(defender.species),
    );
    const suggestions: SurviveSuggestion[] = [];
    for (const candidate of natures) {
      let best: SurviveSuggestion | undefined;
      const withSpread = (hp: number, def: number): CalcPokemon => ({
        ...defender,
        spread: undefined,
        nature: candidate,
        evs: { ...evs, hp, [defence]: def },
      });
      for (let hp = 0; hp <= Math.min(perStat, budget); hp += this.step) {
        if (best && hp >= best.spent) break;
        const room = Math.min(perStat, budget - hp);
        const def = smallest(room, this.step, (value) =>
          survives(hit(withSpread(hp, value))),
        );
        if (def === undefined || (best && hp + def >= best.spent)) continue;
        const set = withSpread(hp, def);
        best = {
          nature: candidate,
          evs: set.evs as StatsTable,
          invested: { hp, [defence]: def },
          spent: hp + def,
          result: hit(set)!,
        };
      }
      if (best) suggestions.push(best);
    }
    return suggestions.sort((a, b) => a.spent - b.spent);
  }

  /** The least attack to KO with the move in this many hits, cheapest first */
  minToKO(
    attacker: CalcPokemon,
    defender: CalcPokemon,
    move: string,
    {
      field = {},
      target = 'all',
      hits = 1,
      ...options
    }: HelperOptions & { hits?: number } = {},
  ): KOSuggestion[] {
    const stats = this.damage.moveStats(move);
    if (!stats || stats.targetsAttack) return [];
    const { evs, nature } = this.resolve(attacker, 'attacker', move);
    const attack = stats.offensive;
    const room = Math.min(
      this.damage.limits.perStat,
      this.budget(evs, [attack]),
    );
    const needed = target === 'all' ? 1 : MOST;

    const land = (set: CalcPokemon) =>
      this.damage.combined(
        Array.from({ length: hits }, () => ({ attacker: set, move, options })),
        defender,
        field,
      );

    const other: StatID = attack === 'spa' ? 'atk' : 'spa';
    const suggestions: KOSuggestion[] = [];
    for (const candidate of this.natures(nature, attack, other)) {
      const withSpread = (value: number): CalcPokemon => ({
        ...attacker,
        spread: undefined,
        nature: candidate,
        evs: { ...evs, [attack]: value },
      });
      const value = smallest(
        room,
        this.step,
        (n) => (land(withSpread(n))?.koChance ?? 0) >= needed - 1e-9,
      );
      if (value === undefined) continue;
      const set = withSpread(value);
      suggestions.push({
        nature: candidate,
        evs: set.evs as StatsTable,
        invested: { [attack]: value },
        spent: value,
        result: land(set)!,
      });
    }
    return suggestions.sort((a, b) => a.spent - b.spent);
  }
}

export class SpreadHelperFactory {
  protected static helpers = new Map<StatSystem, SpreadHelper>();

  static forStatSystem(statSystem: StatSystem) {
    let helper = SpreadHelperFactory.helpers.get(statSystem);
    if (!helper) {
      helper = new SpreadHelper(DamageServiceFactory.forStatSystem(statSystem));
      SpreadHelperFactory.helpers.set(statSystem, helper);
    }
    return helper;
  }
}
