import { type PokemonSet } from '@pkmn/sets';
import {
  calculate,
  Field,
  Move,
  Pokemon,
  type Result,
  type State,
  toID,
} from '@smogon/calc';

import { StatSystem } from '@/src/types/api';
import { capitalize, toId } from '@/src/utils/string';

import { CalcGeneration, CalcNames, CalcNamesFactory } from './calc-names';
import {
  NATURE_NAMES,
  natureEffect,
  type StatCalculator,
  StatCalculatorFactory,
  type StatID,
} from './speed';

type StatsTable = PokemonSet['evs'];
type BaseStats = Record<keyof StatsTable, number>;
export type StatusName = '' | 'brn' | 'par' | 'psn' | 'tox' | 'slp' | 'frz';
export type Weather = NonNullable<State.Field['weather']>;
export type Terrain = NonNullable<State.Field['terrain']>;
export type MoveCategory = 'Physical' | 'Special' | 'Status';
export type Role = 'attacker' | 'defender';

export type DamagePreset =
  | 'physical-attack'
  | 'special-attack'
  | 'physical-bulk'
  | 'special-bulk'
  | 'none';

/** Presets, and the worst case: most attack when it attacks, most bulk when hit */
export type SpreadChoice = DamagePreset | 'auto';

export const DAMAGE_PRESETS: { value: SpreadChoice; label: string }[] = [
  { value: 'auto', label: 'Worst case' },
  { value: 'physical-attack', label: 'Max physical attack' },
  { value: 'special-attack', label: 'Max special attack' },
  { value: 'physical-bulk', label: 'Max physical bulk' },
  { value: 'special-bulk', label: 'Max special bulk' },
  { value: 'none', label: 'No investment' },
];

/** A set, and its state in battle */
export interface CalcPokemon {
  /** As the app stores it: PokéAPI, Showdown or paste names all work */
  species: string;
  level?: number;
  nature?: string;
  ability?: string;
  item?: string;
  /** EVs, or stat points in Champions */
  evs?: Partial<StatsTable>;
  ivs?: Partial<StatsTable>;
  teraType?: string;
  moves?: string[];
  /** Its spread comes from a preset, not from `evs` and `nature` */
  spread?: SpreadChoice;
  /** Its nature is known, from an open team sheet, so presets keep it */
  natureKnown?: boolean;
  /** It Mega Evolved, when it holds its Mega Stone */
  mega?: boolean;
  /** Only in Gen 9 */
  terastallized?: boolean;
  status?: StatusName;
  /** 100 when missing */
  hpPercent?: number;
  boosts?: Partial<Record<StatID, number>>;
}

/** What one side of the field has, for the Pokémon on it */
export interface SideConditions {
  reflect?: boolean;
  lightScreen?: boolean;
  auroraVeil?: boolean;
  helpingHand?: boolean;
  friendGuard?: boolean;
  battery?: boolean;
  powerSpot?: boolean;
}

export interface CalcField {
  /** Doubles unless false */
  doubles?: boolean;
  weather?: Weather;
  terrain?: Terrain;
  gravity?: boolean;
  beadsOfRuin?: boolean;
  swordOfRuin?: boolean;
  tabletsOfRuin?: boolean;
  vesselOfRuin?: boolean;
  attackerSide?: SideConditions;
  defenderSide?: SideConditions;
}

export interface MoveOptions {
  crit?: boolean;
  /** How many times a multi-hit move hits */
  hits?: number;
}

export interface DamageResult {
  move: string;
  category: MoveCategory;
  /** The HP the lowest and highest rolls take */
  range: [number, number];
  /** ...as percentages of its maximum HP */
  percent: [number, number];
  /** Every roll, in HP, with the hits of multi-hit moves added up */
  rolls: number[];
  defenderHP: number;
  defenderMaxHP: number;
  /** "46.5% chance to 2HKO", empty when it does no damage */
  koText: string;
  /** Showdown's description of the calculation */
  desc: string;
  /** No damage: a status move, or an immunity */
  zero: boolean;
  /**
   * What Champions' data doesn't have yet, so the calculation used Scarlet
   * and Violet's data and rules, with the same stats
   */
  fromScarletViolet?: string[];
}

export interface CombinedAttack {
  attacker: CalcPokemon;
  move: string;
  options?: MoveOptions;
}

export interface CombinedResult {
  /** Each attack's damage */
  results: DamageResult[];
  /** The HP they take together, before any healing */
  range: [number, number];
  percent: [number, number];
  defenderHP: number;
  defenderMaxHP: number;
  /** From 0 to 1 */
  koChance: number;
  /** "guaranteed KO", "62.5% chance to KO" or "no KO" */
  koText: string;
  /** Its Sitrus Berry can heal it between the hits */
  sitrus: boolean;
}

/** What the calculator knows, to choose from: each list sorted by name */
export interface CalcCatalog {
  species: string[];
  moves: string[];
  items: string[];
  abilities: string[];
  types: string[];
}

const koText = (chance: number) => {
  // floating point sums of 1/16ths
  if (chance >= 1 - 1e-9) return 'guaranteed KO';
  if (chance <= 1e-9) return 'no KO';
  return `${Math.round(chance * 1000) / 10}% chance to KO`;
};

const STATS: (keyof StatsTable)[] = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];

const emptyStats = (): StatsTable => ({
  hp: 0,
  atk: 0,
  def: 0,
  spa: 0,
  spd: 0,
  spe: 0,
});

/** The nature that raises one stat and lowers another */
const natureFor = (raised: StatID, lowered: StatID) =>
  NATURE_NAMES.find((name) => {
    const effect = natureEffect(name);
    return effect?.raised === raised && effect.lowered === lowered;
  });

/** The EVs that give a stat point's stat at level 50, with 31 IVs */
const evsForStatPoints = (points: number) => Math.max(0, points * 8 - 4);

/** Its description gives the stat points that Scarlet/Violet's EVs stand for */
const describeStatPoints = ({ rawDesc }: Result) => {
  for (const key of ['HPEVs', 'attackEVs', 'defenseEVs'] as const) {
    rawDesc[key] = rawDesc[key]?.replace(/^\d+/, (evs) =>
      String(evs === '0' ? 0 : (Number(evs) + 4) / 8),
    );
  }
};

const percentOf = (damage: number, maxHP: number) =>
  Math.floor((damage * 1000) / maxHP) / 10;

const rollsOf = (damage: Result['damage']): number[] => {
  if (typeof damage === 'number') return [damage];
  if (typeof damage[0] === 'number') return damage as number[];
  // multi-hit moves: one array of rolls per hit
  const hits = damage as number[][];
  return hits[0].map((_, roll) =>
    hits.reduce((total, hit) => total + hit[roll], 0),
  );
};

/**
 * Damage calculations for Gen 9, or Champions with stat points, with
 * Smogon's calculator
 */
export class DamageService {
  readonly names: CalcNames;
  protected readonly stats: StatCalculator;
  protected cachedCatalog?: CalcCatalog;

  constructor(readonly statSystem: StatSystem) {
    this.names = CalcNamesFactory.forStatSystem(statSystem);
    this.stats = StatCalculatorFactory.getCalculator(statSystem);
  }

  get gen() {
    return this.names.gen;
  }

  get hasTera() {
    return this.statSystem === 'evs';
  }

  /** Most a stat, and all of them, can be invested in */
  get limits() {
    return {
      perStat: this.stats.maxInvestment,
      total: this.stats.maxTotal,
    };
  }

  /** Its generation's data, then its fallback's */
  protected get gens(): CalcGeneration[] {
    return this.names.fallback
      ? [this.gen, this.names.fallback.gen]
      : [this.gen];
  }

  /** The generation whose data has the species: Scarlet/Violet's when Champions' lacks it */
  protected genOfSpecies(name: string): CalcGeneration {
    return this.names.owns('species', name) || !this.names.fallback
      ? this.gen
      : this.names.fallback.gen;
  }

  baseStats(species: string): BaseStats | undefined {
    const name = this.names.species(species);
    return name
      ? { ...this.genOfSpecies(name).species.get(toID(name))!.baseStats }
      : undefined;
  }

  /** Its stats at level 50, in its Mega forme if it Mega Evolved */
  statsOf(set: CalcPokemon): StatsTable | undefined {
    const pokemon = this.pokemon(set);
    return pokemon && { ...pokemon.rawStats };
  }

  /** The Mega it evolves into with its held item, if it holds its Mega Stone */
  megaForme(set: Pick<CalcPokemon, 'species' | 'item'>) {
    const species = this.names.species(set.species);
    const item = this.names.item(set.item);
    if (!species || !item) return undefined;
    const forme = Pokemon.getForme(
      this.genOfSpecies(species),
      species,
      item as never,
    );
    return forme !== species ? forme : undefined;
  }

  /** The Mega Stone that turns the species into this Mega forme */
  megaStone(species: string, forme: string) {
    const base = this.names.species(species);
    const mega = this.names.species(forme);
    if (!base || !mega) return undefined;
    for (const gen of this.gens) {
      for (const item of gen.items) {
        if (item.megaStone?.[base as never] === mega) return item.name;
      }
    }
    return undefined;
  }

  /** Champions' names, and the Scarlet/Violet ones its data lacks */
  get catalog(): CalcCatalog {
    const names = (list: (gen: CalcGeneration) => Iterable<{ name: string }>) =>
      [
        ...new Set(
          this.gens.flatMap((gen) => [...list(gen)].map(({ name }) => name)),
        ),
      ].sort((a, b) => a.localeCompare(b));
    this.cachedCatalog ??= {
      species: names((gen) => gen.species),
      moves: names((gen) => gen.moves),
      items: names((gen) => gen.items),
      abilities: names((gen) => gen.abilities),
      // ??? is the typeless type
      types: names((gen) => gen.types).filter((type) => type !== '???'),
    };
    return this.cachedCatalog;
  }

  /**
   * What Champions' data lacks and Scarlet/Violet's has, in these sets and
   * moves. Its calculations run with Scarlet/Violet's rules, which know them.
   */
  fromScarletViolet(sets: CalcPokemon[], moves: string[] = []): string[] {
    if (!this.names.fallback) return [];
    const missing = new Set<string>();
    const check = (
      kind: 'species' | 'moves' | 'items' | 'abilities',
      name?: string,
    ) => {
      if (name && !this.names.owns(kind, name)) missing.add(name);
    };
    for (const set of sets) {
      const mega = set.mega ? this.megaForme(set) : undefined;
      check('species', mega ?? this.names.species(set.species));
      check('items', this.names.item(set.item));
      if (!mega) check('abilities', this.names.ability(set.ability));
    }
    for (const move of moves) check('moves', this.names.move(move));
    return [...missing];
  }

  /** The rules to calculate with: Champions', unless its data lacks part of it */
  protected rulesFor(missing: string[]): CalcGeneration {
    return missing.length && this.names.fallback
      ? this.names.fallback.gen
      : this.gen;
  }

  /** On Scarlet/Violet's rules, a move keeps Champions' data where it has it */
  protected calcMove(
    gen: CalcGeneration,
    name: string,
    options: ConstructorParameters<typeof Move>[2] = {},
  ) {
    const own = gen === this.gen ? undefined : this.gen.moves.get(toID(name));
    return new Move(gen, name, {
      ...options,
      ...(own && { overrides: own as never }),
    });
  }

  moveCategory(move: string): MoveCategory | undefined {
    return this.moveStats(move)?.category;
  }

  /** The stats a move attacks with and against: Body Press attacks with Defense */
  moveStats(move: string):
    | {
        category: MoveCategory;
        offensive: StatID;
        defensive: StatID;
        /** Foul Play attacks with the target's Attack */
        targetsAttack: boolean;
      }
    | undefined {
    const name = this.names.move(move);
    if (!name) return undefined;
    const calcMove = this.calcMove(
      this.rulesFor(this.fromScarletViolet([], [name])),
      name,
    );
    const special = calcMove.category === 'Special';
    return {
      category: calcMove.category as MoveCategory,
      offensive: calcMove.overrideOffensiveStat ?? (special ? 'spa' : 'atk'),
      defensive: calcMove.overrideDefensiveStat ?? (special ? 'spd' : 'def'),
      targetsAttack: calcMove.overrideOffensivePokemon === 'target',
    };
  }

  /** A preset's spread, keeping the set's nature if it is known */
  presetSpread(
    preset: DamagePreset,
    set: Pick<CalcPokemon, 'species' | 'nature' | 'natureKnown'>,
  ): { evs: StatsTable; nature: string } {
    const { perStat, total } = this.limits;
    const base = this.baseStats(set.species);
    const lowerAttack: StatID = base && base.atk < base.spa ? 'atk' : 'spa';
    const spreads: Record<
      DamagePreset,
      [main: (keyof StatsTable)[], rest: keyof StatsTable, nature?: string]
    > = {
      'physical-attack': [['atk', 'spe'], 'hp', natureFor('atk', 'spa')],
      'special-attack': [['spa', 'spe'], 'hp', natureFor('spa', 'atk')],
      'physical-bulk': [['hp', 'def'], 'spd', natureFor('def', lowerAttack)],
      'special-bulk': [['hp', 'spd'], 'def', natureFor('spd', lowerAttack)],
      none: [[], 'hp', 'Serious'],
    };
    const [main, rest, nature = 'Serious'] = spreads[preset];
    const evs = emptyStats();
    for (const stat of main) evs[stat] = perStat;
    if (main.length) {
      // what's left: 4 EVs, as 252 / 252 / 4 spreads have, or 2 stat points
      const left = total - main.length * perStat;
      evs[rest] = this.statSystem === 'evs' ? left - (left % 4) : left;
    }
    return {
      evs,
      nature: set.natureKnown && set.nature ? set.nature : nature,
    };
  }

  /** Its spread when it plays this role against a move of this category */
  spreadFor(
    set: CalcPokemon,
    role: Role,
    category: MoveCategory,
  ): { evs?: Partial<StatsTable>; nature?: string } {
    if (!set.spread) return { evs: set.evs, nature: set.nature };
    const kind = category === 'Special' ? 'special' : 'physical';
    const preset: DamagePreset =
      set.spread !== 'auto'
        ? set.spread
        : role === 'attacker'
          ? `${kind}-attack`
          : `${kind}-bulk`;
    return this.presetSpread(preset, set);
  }

  /**
   * The calculator's Pokémon, undefined for a species it doesn't know. It
   * follows Champions' rules unless the rules are Scarlet/Violet's
   */
  pokemon(
    set: CalcPokemon,
    role: Role = 'attacker',
    category: MoveCategory = 'Physical',
    gen: CalcGeneration = this.rulesFor(this.fromScarletViolet([set])),
  ): Pokemon | undefined {
    const name = this.names.species(set.species);
    if (!name) return undefined;
    const mega = set.mega ? this.megaForme(set) : undefined;
    const { evs, nature } = this.spreadFor(
      { ...set, species: mega ?? set.species },
      role,
      category,
    );
    // Scarlet/Violet's rules read EVs, which give the same stats
    const points = this.statSystem === 'sp' && gen !== this.gen;
    const spread = this.fill(evs, 0);
    const pokemon = new Pokemon(gen, mega ?? name, {
      level: Math.min(set.level ?? 50, 50),
      nature: this.names.nature(nature),
      // a Mega has its own ability
      ability: mega ? undefined : this.names.ability(set.ability),
      item: this.names.item(set.item),
      evs: points
        ? (Object.fromEntries(
            STATS.map((stat) => [stat, evsForStatPoints(spread[stat])]),
          ) as StatsTable)
        : spread,
      ...(this.statSystem === 'evs' && { ivs: this.fill(set.ivs, 31) }),
      teraType:
        this.hasTera && set.terastallized && set.teraType
          ? (capitalize(toId(set.teraType)) as never)
          : undefined,
      status: set.status || '',
      boosts: set.boosts,
    });
    if (set.hpPercent !== undefined && set.hpPercent < 100) {
      const maxHP = pokemon.maxHP();
      pokemon.originalCurHP = Math.max(
        1,
        Math.floor((maxHP * Math.max(set.hpPercent, 0)) / 100),
      );
    }
    return pokemon;
  }

  /** The damage a move does, undefined if a species or the move is unknown */
  calculate(
    attackerSet: CalcPokemon,
    defenderSet: CalcPokemon,
    moveName: string,
    field: CalcField = {},
    options: MoveOptions = {},
  ): DamageResult | undefined {
    const name = this.names.move(moveName);
    if (!name) return undefined;
    const missing = this.fromScarletViolet([attackerSet, defenderSet], [name]);
    const gen = this.rulesFor(missing);
    const move = this.calcMove(gen, name, {
      isCrit: options.crit,
      hits: options.hits,
    });
    const category = move.category as MoveCategory;
    const attacker = this.pokemon(attackerSet, 'attacker', category, gen);
    const defender = this.pokemon(defenderSet, 'defender', category, gen);
    if (!attacker || !defender) return undefined;
    const result = calculate(gen, attacker, defender, move, this.field(field));
    if (this.statSystem === 'sp' && gen !== this.gen)
      describeStatPoints(result);
    const range = result.range();
    const maxHP = defender.maxHP();
    const zero = range[1] === 0;
    const rolls = rollsOf(result.damage);
    return {
      move: name,
      category,
      range,
      percent: [percentOf(range[0], maxHP), percentOf(range[1], maxHP)],
      rolls,
      defenderHP: defender.curHP(),
      defenderMaxHP: maxHP,
      // Showdown's descriptions throw when nothing can be done
      koText: zero ? '' : result.kochance(false).text,
      desc: zero
        ? `${attacker.name} ${name} vs. ${defender.name}: no damage`
        : result.desc(),
      zero,
      ...(missing.length && { fromScarletViolet: missing }),
    };
  }

  /** Every move's damage, skipping the unknown ones */
  calculateAll(
    attacker: CalcPokemon,
    defender: CalcPokemon,
    field: CalcField = {},
    options: (move: string) => MoveOptions = () => ({}),
  ) {
    return (attacker.moves ?? []).flatMap((move) => {
      const result = this.calculate(
        attacker,
        defender,
        move,
        field,
        options(move),
      );
      return result ? [result] : [];
    });
  }

  /** The move that takes the most HP, the best lowest roll breaking ties */
  bestMove(
    attacker: CalcPokemon,
    defender: CalcPokemon,
    field: CalcField = {},
  ): DamageResult | undefined {
    return this.calculateAll(attacker, defender, field)
      .filter((result) => !result.zero)
      .sort(
        (a, b) => b.percent[1] - a.percent[1] || b.percent[0] - a.percent[0],
      )[0];
  }

  /**
   * Attacks into one target in the order given, and the chance they KO it
   * together. Its Sitrus Berry heals it once when a hit leaves it at half HP
   * or less, and hits after the first see it damaged, so Multiscale no
   * longer halves them. Undefined if a species or a move is unknown.
   */
  combined(
    attacks: CombinedAttack[],
    defender: CalcPokemon,
    field: CalcField = {},
  ): CombinedResult | undefined {
    const results: DamageResult[] = [];
    for (const [index, attack] of attacks.entries()) {
      const damaged =
        index > 0 && (defender.hpPercent ?? 100) >= 100
          ? { ...defender, hpPercent: 99.9 }
          : defender;
      const result = this.calculate(
        attack.attacker,
        damaged,
        attack.move,
        field,
        attack.options,
      );
      if (!result) return undefined;
      results.push(result);
    }
    if (!results.length) return undefined;

    const maxHP = results[0].defenderMaxHP;
    const startHP = results[0].defenderHP;
    const sitrus = this.names.item(defender.item) === 'Sitrus Berry';
    const heal = Math.floor(maxHP / 4);
    // remaining HP and whether the berry is eaten -> probability
    let states = new Map<string, number>([[`${startHP}|0`, 1]]);
    let koChance = 0;
    for (const { rolls } of results) {
      const next = new Map<string, number>();
      for (const [state, chance] of states) {
        const [hp, eaten] = state.split('|').map(Number);
        for (const roll of rolls) {
          const p = chance / rolls.length;
          let left = hp - roll;
          if (left <= 0) {
            koChance += p;
            continue;
          }
          let ate = eaten;
          if (sitrus && !eaten && left * 2 <= maxHP) {
            left = Math.min(maxHP, left + heal);
            ate = 1;
          }
          const key = `${left}|${ate}`;
          next.set(key, (next.get(key) ?? 0) + p);
        }
      }
      states = next;
    }

    const range: [number, number] = [
      results.reduce((total, result) => total + result.range[0], 0),
      results.reduce((total, result) => total + result.range[1], 0),
    ];
    return {
      results,
      range,
      percent: [percentOf(range[0], maxHP), percentOf(range[1], maxHP)],
      defenderHP: startHP,
      defenderMaxHP: maxHP,
      koChance,
      koText: koText(koChance),
      sitrus,
    };
  }

  /** The field from the other side: the defender's moves into the attacker */
  static swapSides(field: CalcField): CalcField {
    return {
      ...field,
      attackerSide: field.defenderSide,
      defenderSide: field.attackerSide,
    };
  }

  protected fill(stats: Partial<StatsTable> | undefined, value: number) {
    return Object.fromEntries(
      STATS.map((stat) => [stat, stats?.[stat] ?? value]),
    ) as StatsTable;
  }

  protected field(field: CalcField) {
    const side = (conditions: SideConditions = {}) => ({
      isReflect: conditions.reflect,
      isLightScreen: conditions.lightScreen,
      isAuroraVeil: conditions.auroraVeil,
      isHelpingHand: conditions.helpingHand,
      isFriendGuard: conditions.friendGuard,
      isBattery: conditions.battery,
      isPowerSpot: conditions.powerSpot,
    });
    return new Field({
      gameType: field.doubles === false ? 'Singles' : 'Doubles',
      weather: field.weather,
      terrain: field.terrain,
      isGravity: field.gravity,
      isBeadsOfRuin: field.beadsOfRuin,
      isSwordOfRuin: field.swordOfRuin,
      isTabletsOfRuin: field.tabletsOfRuin,
      isVesselOfRuin: field.vesselOfRuin,
      attackerSide: side(field.attackerSide),
      defenderSide: side(field.defenderSide),
    });
  }
}

export class DamageServiceFactory {
  protected static services = new Map<StatSystem, DamageService>();

  static forStatSystem(statSystem: StatSystem) {
    let service = DamageServiceFactory.services.get(statSystem);
    if (!service) {
      service = new DamageService(statSystem);
      DamageServiceFactory.services.set(statSystem, service);
    }
    return service;
  }
}
