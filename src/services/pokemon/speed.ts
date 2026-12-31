import { type PokemonSet } from '@pkmn/sets';

import { StatSystem } from '@/src/types/api';
import { capitalize } from '@/src/utils/string';

import { STAT_POINT_LIMITS } from './team';

type StatsTable = PokemonSet['evs'];
export type StatID = Exclude<keyof StatsTable, 'hp'>;
export type Stats = Record<StatID, number>;
export type Ratio = readonly [numerator: number, denominator: number];
export type SpreadPreset = 'fastest' | 'max' | 'neutral' | 'slowest';

const STAT_IDS: StatID[] = ['atk', 'def', 'spa', 'spd', 'spe'];

// [raised, lowered]
const NATURES: Record<string, readonly [StatID, StatID]> = {
  lonely: ['atk', 'def'],
  brave: ['atk', 'spe'],
  adamant: ['atk', 'spa'],
  naughty: ['atk', 'spd'],
  bold: ['def', 'atk'],
  relaxed: ['def', 'spe'],
  impish: ['def', 'spa'],
  lax: ['def', 'spd'],
  timid: ['spe', 'atk'],
  hasty: ['spe', 'def'],
  jolly: ['spe', 'spa'],
  naive: ['spe', 'spd'],
  modest: ['spa', 'atk'],
  mild: ['spa', 'def'],
  quiet: ['spa', 'spe'],
  rash: ['spa', 'spd'],
  calm: ['spd', 'atk'],
  gentle: ['spd', 'def'],
  sassy: ['spd', 'spe'],
  careful: ['spd', 'spa'],
};

/** Every nature, as Showdown names them: those that change stats, then the neutral ones */
export const NATURE_NAMES = [
  ...Object.keys(NATURES),
  'hardy',
  'docile',
  'serious',
  'bashful',
  'quirky',
].map(capitalize);

/** The stats a nature raises and lowers, none for a neutral one */
export const natureEffect = (
  nature?: string,
): { raised: StatID; lowered: StatID } | undefined => {
  const effect = NATURES[toId(nature)];
  return effect && { raised: effect[0], lowered: effect[1] };
};

const PRESET_NATURES: Record<SpreadPreset, string> = {
  fastest: 'Timid',
  max: 'Serious',
  neutral: 'Serious',
  slowest: 'Brave',
};

const table = (value: number): StatsTable => ({
  hp: value,
  atk: value,
  def: value,
  spa: value,
  spd: value,
  spe: value,
});

/** "Swift Swim", "swift-swim" and "swiftswim" are the same ability */
export const toId = (name?: string) =>
  (name ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** A set's stats before stat stages and modifiers */
export abstract class StatCalculator {
  /** Most a stat can be invested in */
  abstract readonly maxInvestment: number;
  /** Most all stats, HP included, can be invested in */
  abstract readonly maxTotal: number;

  protected abstract unnatured(
    base: number,
    stat: StatID,
    set: Partial<PokemonSet>,
  ): number;

  /** What all its stats, HP included, are invested in */
  invested(set: Partial<PokemonSet>) {
    return Object.values(set.evs ?? {}).reduce(
      (total, each) => total + each,
      0,
    );
  }

  stat(base: number, stat: StatID, set: Partial<PokemonSet>) {
    const value = this.unnatured(base, stat, set);
    const [raised, lowered] = NATURES[toId(set.nature)] ?? [];
    if (stat === raised) return Math.floor((value * 110) / 100);
    if (stat === lowered) return Math.floor((value * 90) / 100);
    return value;
  }

  stats(base: Stats, set: Partial<PokemonSet>): Stats {
    return Object.fromEntries(
      STAT_IDS.map((stat) => [stat, this.stat(base[stat], stat, set)]),
    ) as Stats;
  }

  /** The usual Speed spreads, to compare with */
  preset(preset: SpreadPreset): Partial<PokemonSet> {
    const invested = preset === 'fastest' || preset === 'max';
    return {
      nature: PRESET_NATURES[preset],
      evs: { ...table(0), spe: invested ? this.maxInvestment : 0 },
      ivs: { ...table(31), spe: preset === 'slowest' ? 0 : 31 },
    };
  }
}

/** VGC plays at level 50: higher levels go down to it, lower ones stay */
class EvStatCalculator extends StatCalculator {
  readonly maxInvestment = 252;
  // Showdown's validator allows 510, though the last 2 add nothing
  readonly maxTotal = 510;

  protected unnatured(base: number, stat: StatID, set: Partial<PokemonSet>) {
    const level = Math.min(set.level ?? 50, 50);
    const iv = set.ivs?.[stat] ?? 31;
    const ev = set.evs?.[stat] ?? 0;
    return Math.floor(((2 * base + iv + Math.floor(ev / 4)) * level) / 100) + 5;
  }
}

/**
 * Showdown's Champions formula: every Pokémon is level 50 with perfect IVs,
 * and each stat point adds one to the stat
 */
class StatPointCalculator extends StatCalculator {
  readonly maxInvestment = STAT_POINT_LIMITS.perStat;
  readonly maxTotal = STAT_POINT_LIMITS.total;

  protected unnatured(base: number, stat: StatID, set: Partial<PokemonSet>) {
    return base + (set.evs?.[stat] ?? 0) + 20;
  }
}

export class StatCalculatorFactory {
  static calculators: Record<StatSystem, StatCalculator> = {
    evs: new EvStatCalculator(),
    sp: new StatPointCalculator(),
  };

  static getCalculator(statSystem: StatSystem) {
    return StatCalculatorFactory.calculators[statSystem];
  }
}

/** What a preview changes in a set, to see how its Speed would change */
export interface SpeedChanges {
  /** Its EVs, or stat points, in Speed */
  investment?: number;
  /** Its Speed IV, with EVs */
  iv?: number;
  nature?: string;
  /** An empty name takes its item away */
  item?: string;
  ability?: string;
}

/** The set as a preview changes it */
export const withSpeedChanges = (
  set: Partial<PokemonSet>,
  { investment, iv, nature, item, ability }: SpeedChanges,
): Partial<PokemonSet> => ({
  ...set,
  ...(nature !== undefined && { nature }),
  ...(item !== undefined && { item: item || undefined }),
  ...(ability !== undefined && { ability }),
  ...(investment !== undefined && {
    evs: { ...table(0), ...set.evs, spe: investment },
  }),
  ...(iv !== undefined && { ivs: { ...table(31), ...set.ivs, spe: iv } }),
});

/** Only the changes that make the set differ, so undoing one drops it */
export const differingChanges = (
  set: Partial<PokemonSet>,
  changes: SpeedChanges,
): SpeedChanges => {
  const unchanged: Record<keyof SpeedChanges, boolean> = {
    investment: changes.investment === (set.evs?.spe ?? 0),
    iv: changes.iv === (set.ivs?.spe ?? 31),
    nature: toId(changes.nature) === toId(set.nature),
    item: toId(changes.item) === toId(set.item),
    ability: toId(changes.ability) === toId(set.ability),
  };
  return Object.fromEntries(
    Object.entries(changes).filter(
      ([key, value]) =>
        value !== undefined && !unchanged[key as keyof SpeedChanges],
    ),
  );
};

export type ModifierKind = 'field' | 'boost' | 'item' | 'ability' | 'status';

export interface SpeedModifier {
  id: string;
  name: string;
  kind: ModifierKind;
  /** The multiplier it applies: modifiers with the same one are equivalent */
  ratio: Ratio;
  /** When or how it applies */
  detail?: string;
  /** A stat stage, which Showdown applies before the other modifiers */
  stage?: number;
  /** The ability, as an id, that the Pokémon needs */
  ability?: string;
  /** Only when Speed is the Pokémon's highest stat */
  speedHighest?: boolean;
  /** Applies once the held item is gone */
  withoutItem?: boolean;
}

/**
 * Speed changes common in doubles, in Showdown's Gen 9 mechanics, which
 * Pokémon Champions keeps
 */
export const SPEED_MODIFIERS: SpeedModifier[] = [
  { id: 'tailwind', name: 'Tailwind', kind: 'field', ratio: [2, 1] },
  {
    id: 'plus2',
    name: '+2',
    kind: 'boost',
    ratio: [2, 1],
    stage: 2,
    detail: 'Agility, Shell Smash',
  },
  {
    id: 'unburden',
    name: 'Unburden',
    kind: 'ability',
    ratio: [2, 1],
    ability: 'unburden',
    detail: 'after using its item',
    withoutItem: true,
  },
  ...(
    [
      ['Chlorophyll', 'in sun'],
      ['Swift Swim', 'in rain'],
      ['Sand Rush', 'in sand'],
      ['Slush Rush', 'in snow'],
      ['Surge Surfer', 'on Electric Terrain'],
    ] as const
  ).map(
    ([name, detail]): SpeedModifier => ({
      id: toId(name),
      name,
      kind: 'ability',
      ratio: [2, 1],
      ability: toId(name),
      detail,
    }),
  ),
  {
    id: 'plus1',
    name: '+1',
    kind: 'boost',
    ratio: [3, 2],
    stage: 1,
    detail: 'Dragon Dance, Flame Charge, Trailblaze',
  },
  { id: 'choicescarf', name: 'Choice Scarf', kind: 'item', ratio: [3, 2] },
  {
    id: 'quickfeet',
    name: 'Quick Feet',
    kind: 'ability',
    ratio: [3, 2],
    ability: 'quickfeet',
    detail: 'with a status condition',
  },
  {
    id: 'protosynthesis',
    name: 'Protosynthesis',
    kind: 'ability',
    ratio: [3, 2],
    ability: 'protosynthesis',
    detail: 'in sun or with Booster Energy',
    speedHighest: true,
  },
  {
    id: 'quarkdrive',
    name: 'Quark Drive',
    kind: 'ability',
    ratio: [3, 2],
    ability: 'quarkdrive',
    detail: 'on Electric Terrain or with Booster Energy',
    speedHighest: true,
  },
  {
    id: 'minus1',
    name: '-1',
    kind: 'boost',
    ratio: [2, 3],
    stage: -1,
    detail: 'Icy Wind, Electroweb, Sticky Web',
  },
  {
    id: 'minus2',
    name: '-2',
    kind: 'boost',
    ratio: [1, 2],
    stage: -2,
    detail: 'Scary Face, Cotton Spore',
  },
  { id: 'paralysis', name: 'Paralysis', kind: 'status', ratio: [1, 2] },
  { id: 'ironball', name: 'Iron Ball', kind: 'item', ratio: [1, 2] },
  {
    id: 'slowstart',
    name: 'Slow Start',
    kind: 'ability',
    ratio: [1, 2],
    ability: 'slowstart',
    detail: 'for its first five turns',
  },
  {
    id: 'swamp',
    name: 'Swamp',
    kind: 'field',
    ratio: [1, 4],
    detail: 'Grass Pledge and Water Pledge',
  },
];

export interface SpeedGroup {
  id: string;
  label: string;
  modifiers: SpeedModifier[];
}

const ratioName = ([numerator, denominator]: Ratio) =>
  numerator >= denominator
    ? String(numerator / denominator)
    : `${numerator}/${denominator}`;

const ratioValue = ([numerator, denominator]: Ratio) => numerator / denominator;

// Object.groupBy is too new for some phones' browsers
const groupBy = <T, K>(items: T[], keyOf: (item: T) => K) => {
  const groups = new Map<K, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return groups;
};

/** Modifiers grouped by the multiplier they apply, fastest first */
export const SPEED_GROUPS: SpeedGroup[] = [
  ...groupBy(SPEED_MODIFIERS, (modifier) => ratioName(modifier.ratio)),
]
  .sort(([, a], [, b]) => ratioValue(b[0].ratio) - ratioValue(a[0].ratio))
  .map(([name, modifiers]) => ({
    id: `x${name}`,
    label: `×${name}`,
    modifiers,
  }));

const HELD_SPEED_ITEMS: Record<string, Ratio> = {
  choicescarf: [3, 2],
  ironball: [1, 2],
  machobrace: [1, 2],
  poweranklet: [1, 2],
  powerband: [1, 2],
  powerbelt: [1, 2],
  powerbracer: [1, 2],
  powerlens: [1, 2],
  powerweight: [1, 2],
};

const heldSpeedItem = (set: Partial<PokemonSet>): Ratio | undefined =>
  HELD_SPEED_ITEMS[toId(set.item)];

/** Its held item changes its Speed */
export const hasSpeedItem = (set: Partial<PokemonSet>) => !!heldSpeedItem(set);

const SPEED_ABILITIES = new Set(
  SPEED_MODIFIERS.flatMap(({ ability }) => (ability ? [ability] : [])),
);

/** Its ability can change its Speed */
export const hasSpeedAbility = (set: Partial<PokemonSet>) =>
  SPEED_ABILITIES.has(toId(set.ability));

const ITEM_LOSS_ABILITIES = new Set(
  SPEED_MODIFIERS.flatMap(({ ability, withoutItem }) =>
    ability && withoutItem ? [ability] : [],
  ),
);

/** Its ability changes its Speed once it loses an item, as Unburden does */
export const needsItemToLose = (set: Partial<PokemonSet>) =>
  ITEM_LOSS_ABILITIES.has(toId(set.ability));

// Electric types can't be paralyzed, and these abilities stop it or its drop
const PARALYSIS_PROOF = ['comatose', 'limber', 'purifyingsalt', 'quickfeet'];

const BOOSTS = [1, 1.5, 2, 2.5, 3, 3.5, 4];
const MAX_SPEED = 10000;

const applyStage = (stat: number, stage: number) =>
  stage >= 0
    ? Math.floor(stat * BOOSTS[stage])
    : Math.floor(stat / BOOSTS[-stage]);

/** Showdown chains modifiers in 4096ths, rounding half up each time */
const chain = (modifier: number, [numerator, denominator]: Ratio) =>
  Math.floor(
    (modifier * Math.trunc((numerator * 4096) / denominator) + 2048) / 4096,
  );

/** ...and applies them rounding half down */
const modify = (value: number, modifier: number) =>
  Math.trunc((Math.trunc(value * modifier) + 2047) / 4096);

export interface SpeedPokemon {
  /** Tells the Pokémon apart when one species shows up twice */
  key: string;
  /**
   * Shared by the forms and builds of one Pokémon, like its Mega, which
   * don't tie with each other
   */
  formOf?: string;
  name: string;
  baseStats: Stats;
  /** Lowercase, as PokéAPI names them */
  types: string[];
  set: Partial<PokemonSet>;
}

export interface SpeedTier<P extends SpeedPokemon = SpeedPokemon> {
  key: string;
  pokemon: P;
  speed: number;
  /** Missing for the Pokémon's own Speed */
  group?: SpeedGroup;
  /** The group's modifiers that give this Speed */
  modifiers: SpeedModifier[];
  /** Another Pokémon, not another form of it, has the same Speed */
  tie: boolean;
}

export interface LadderOptions<P extends SpeedPokemon = SpeedPokemon> {
  /** The groups for every Pokémon, or for each one */
  groups?: SpeedGroup[] | ((pokemon: P) => SpeedGroup[]);
  trickRoom?: boolean;
}

export default class SpeedService {
  private readonly calculator: StatCalculator;

  constructor(statSystem: StatSystem) {
    this.calculator = StatCalculatorFactory.getCalculator(statSystem);
  }

  preset(preset: SpreadPreset) {
    return this.calculator.preset(preset);
  }

  /** Most a stat, and all of them, can be invested in */
  get limits() {
    return {
      perStat: this.calculator.maxInvestment,
      total: this.calculator.maxTotal,
    };
  }

  invested(set: Partial<PokemonSet>) {
    return this.calculator.invested(set);
  }

  /** In battle, with its held item and, if given, one modifier */
  speed(pokemon: SpeedPokemon, modifier?: SpeedModifier) {
    const stats = this.calculator.stats(pokemon.baseStats, pokemon.set);
    return this.modifiedSpeed(pokemon, stats.spe, modifier);
  }

  applies(modifier: SpeedModifier, pokemon: SpeedPokemon) {
    const ability = toId(pokemon.set.ability);
    switch (modifier.kind) {
      case 'ability':
        return (
          modifier.ability === ability &&
          (!modifier.speedHighest || this.isSpeedHighest(pokemon)) &&
          (!modifier.withoutItem || !!pokemon.set.item)
        );
      case 'item':
        return !heldSpeedItem(pokemon.set);
      case 'status':
        return (
          !pokemon.types.includes('electric') &&
          !PARALYSIS_PROOF.includes(ability)
        );
      default:
        return true;
    }
  }

  /**
   * The Pokémon's Speed, and the Speeds the groups give it: the group's
   * modifiers that round to a different Speed get their own tier
   */
  tiers<P extends SpeedPokemon>(pokemon: P, groups: SpeedGroup[] = []) {
    const own: Omit<SpeedTier<P>, 'tie'> = {
      key: pokemon.key,
      pokemon,
      speed: this.speed(pokemon),
      modifiers: [],
    };
    const grouped = groups.flatMap((group) => {
      const bySpeed = groupBy(
        group.modifiers.filter((modifier) => this.applies(modifier, pokemon)),
        (modifier) => this.speed(pokemon, modifier),
      );
      return [...bySpeed].map(
        ([speed, modifiers]): Omit<SpeedTier<P>, 'tie'> => ({
          key: `${pokemon.key}:${group.id}:${speed}`,
          pokemon,
          speed,
          group,
          modifiers,
        }),
      );
    });
    return [own, ...grouped];
  }

  /** Fastest first, or slowest first under Trick Room */
  ladder<P extends SpeedPokemon>(
    pokemon: P[],
    { groups = [], trickRoom = false }: LadderOptions<P> = {},
  ): SpeedTier<P>[] {
    const groupsOf = typeof groups === 'function' ? groups : () => groups;
    const tiers = pokemon.flatMap((each) => this.tiers(each, groupsOf(each)));
    const pokemonBySpeed = new Map<number, Set<string>>();
    for (const tier of tiers) {
      const keys = pokemonBySpeed.get(tier.speed) ?? new Set();
      const { key, formOf = key } = tier.pokemon;
      pokemonBySpeed.set(tier.speed, keys.add(formOf));
    }
    const tied = new Set(
      [...pokemonBySpeed]
        .filter(([, keys]) => keys.size > 1)
        .map(([speed]) => speed),
    );
    return tiers
      .map((tier) => ({ ...tier, tie: tied.has(tier.speed) }))
      .sort((a, b) => (trickRoom ? a.speed - b.speed : b.speed - a.speed));
  }

  private isSpeedHighest(pokemon: SpeedPokemon) {
    const { spe, ...others } = this.calculator.stats(
      pokemon.baseStats,
      pokemon.set,
    );
    return Object.values(others).every((stat) => spe > stat);
  }

  private modifiedSpeed(
    pokemon: SpeedPokemon,
    stat: number,
    modifier?: SpeedModifier,
  ) {
    const ratios: Ratio[] = [];
    const item = modifier?.withoutItem ? undefined : heldSpeedItem(pokemon.set);
    if (item) ratios.push(item);
    const chained =
      modifier && modifier.stage === undefined && modifier.kind !== 'status';
    if (chained) ratios.push(modifier.ratio);
    let speed = modify(
      applyStage(stat, modifier?.stage ?? 0),
      ratios.reduce(chain, 4096),
    );
    // Showdown halves Speed for paralysis after every other modifier
    if (modifier?.kind === 'status') speed = Math.floor((speed * 50) / 100);
    return Math.min(speed, MAX_SPEED);
  }
}
