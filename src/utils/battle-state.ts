import { ActionKeyWords } from '@/src/services/pokemon/battle';
import type {
  CalcField,
  SideConditions,
  StatusName,
  Terrain,
  Weather,
} from '@/src/services/pokemon/damage';
import type { StatID } from '@/src/services/pokemon/speed';
import { Action, Battle } from '@/src/types/api';
import { toId } from '@/src/utils/string';

import {
  actorOf,
  BattleKnowledge,
  findKnown,
  isFormeChange,
  isMegaForme,
  KnownPokemon,
  Side,
  speciesKey,
} from './battle-knowledge';

type Boosts = Partial<Record<StatID, number>>;

/** A Pokémon as it was at some point of a battle */
export interface PokemonMoment {
  side: Side;
  pokemon: KnownPokemon;
  boosts: Boosts;
  status?: StatusName;
  terastallized: boolean;
  mega: boolean;
  /** The forme it was in, other than its Mega */
  forme?: string;
}

/** A move as it was used: by whom, on whom, and the field then */
export interface MoveMoment {
  move: string;
  attacker: PokemonMoment;
  /** The Pokémon it targeted, if the log says */
  defender?: PokemonMoment;
  field: CalcField;
  crit: boolean;
}

const {
  AFFECTED,
  BOOST_CHANGED,
  BOOST_DECREASED,
  BOOST_INCREASED,
  CLEARED,
  COPIED,
  CRIT,
  CURED,
  ENDED,
  INVERTED,
  MEGA,
  STARTED,
  SWAPPED,
  TERA,
  WEATHER,
} = ActionKeyWords;

const STATS: StatID[] = ['atk', 'def', 'spa', 'spd', 'spe'];
const STATUSES = 'brn|par|psn|tox|slp|frz';
const MAX_STAGE = 6;

// How the parser names the actions that change the state
const BOOST = new RegExp(
  `(?:^|caused )(${STATS.join('|')}) (${BOOST_INCREASED}|${BOOST_DECREASED}) by (\\d+)(?: to)?$`,
);
const SET_BOOST = new RegExp(
  `(?:^|caused )(${STATS.join('|')}) ${BOOST_CHANGED} to (-?\\d+)(?: to)?$`,
);
const TRANSFER = new RegExp(
  `^(${SWAPPED}|${COPIED}) (?:(.+) )?boosts (?:with|from)$`,
);
const STATUS = new RegExp(`(?:^|caused )(${STATUSES}) ${AFFECTED}$`);
const CURE = new RegExp(`${CURED} (?:from )?(?:${STATUSES})$`);
const WEATHER_SET = new RegExp(`(?:^|set )${WEATHER} (\\w+)$`);
const TERRAIN = new RegExp(
  `(Electric|Grassy|Misty|Psychic) Terrain (${STARTED}|${ENDED})$`,
);
const GRAVITY = new RegExp(`Gravity (${STARTED}|${ENDED})$`);
const SCREEN = new RegExp(
  `(Reflect|Light Screen|Aurora Veil) (${STARTED}|${ENDED}) for (p[12])\\b`,
);

const WEATHERS: Record<string, Weather> = {
  sunnyday: 'Sun',
  raindance: 'Rain',
  sandstorm: 'Sand',
  snow: 'Snow',
  snowscape: 'Snow',
  hail: 'Hail',
  desolateland: 'Harsh Sunshine',
  primordialsea: 'Heavy Rain',
  deltastream: 'Strong Winds',
};

const SCREENS: Record<string, keyof SideConditions> = {
  Reflect: 'reflect',
  'Light Screen': 'lightScreen',
  'Aurora Veil': 'auroraVeil',
};

const DOUBLES = /doubles|vgc|2v2|champions/i;
const SINGLES =
  /random battle|singles|\b(?:ou|uu|ru|nu|pu|ubers|lc|1v1|monotype)\b/i;

/** VGC is doubles; Showdown's singles formats say so, as Random Battle does */
export const isDoublesFormat = (format?: string) =>
  !format || DOUBLES.test(format) || !SINGLES.test(format);

const clampStage = (stage: number) =>
  Math.max(-MAX_STAGE, Math.min(MAX_STAGE, stage));

const opposite = (side: Side): Side => (side === 'p1' ? 'p2' : 'p1');

/** Follows a battle's actions, keeping the field and each Pokémon's state */
class BattleTracker {
  weather?: Weather;
  terrain?: Terrain;
  gravity = false;
  sides: Record<Side, SideConditions> = { p1: {}, p2: {} };
  protected moments = new Map<KnownPokemon, PokemonMoment>();

  constructor(protected knowledge: BattleKnowledge) {}

  pokemon(actor: string | undefined, player: Action['player']) {
    if (!actor) return undefined;
    const { side, species } = actorOf(actor, player);
    if (side !== 'p1' && side !== 'p2') return undefined;
    const known = findKnown(this.knowledge[side], species);
    if (!known) return undefined;
    let moment = this.moments.get(known);
    if (!moment) {
      moment = {
        side,
        pokemon: known,
        boosts: {},
        terastallized: false,
        mega: false,
      };
      this.moments.set(known, moment);
    }
    return moment;
  }

  apply(action: Action) {
    const { name, player } = action;
    const user = this.pokemon(action.user, player);
    const target = this.pokemon(action.targets[0], player);
    // boosts and statuses name their Pokémon as the target when something
    // caused them, and as the user otherwise
    const subject = action.targets.length ? target : user;

    if (action.type === 'switch') {
      if (user) user.boosts = {};
      return;
    }
    if (action.type === 'move') return;
    if (isFormeChange(action) && user) {
      const [forme] = action.targets;
      if (!isMegaForme(forme)) {
        user.forme =
          speciesKey(forme) === speciesKey(user.pokemon.species)
            ? undefined
            : forme;
      }
    }
    if (name === MEGA) {
      if (user) user.mega = true;
      return;
    }
    if (name.startsWith(`${TERA} to `)) {
      if (user) user.terastallized = true;
      return;
    }

    const boost = BOOST.exec(name);
    if (boost) {
      const [, stat, direction, amount] = boost as unknown as [
        string,
        StatID,
        string,
        string,
      ];
      if (subject) {
        const change =
          (direction === BOOST_INCREASED ? 1 : -1) * Number(amount);
        subject.boosts[stat] = clampStage((subject.boosts[stat] ?? 0) + change);
      }
      return;
    }
    const setBoost = SET_BOOST.exec(name);
    if (setBoost) {
      const [, stat, stage] = setBoost as unknown as [string, StatID, string];
      if (subject) subject.boosts[stat] = clampStage(Number(stage));
      return;
    }
    const transfer = TRANSFER.exec(name);
    if (transfer) {
      if (user && target) this.transfer(user, target, transfer[1], transfer[2]);
      return;
    }
    if (name.startsWith(`all boosts ${CLEARED}`)) {
      this.moments.forEach((moment) => (moment.boosts = {}));
      return;
    }
    if (name.startsWith(`boosts ${CLEARED}`)) {
      if (user) user.boosts = {};
      return;
    }
    if (name.startsWith(`negative boosts ${CLEARED}`)) {
      if (user) user.boosts = this.keep(user.boosts, (stage) => stage > 0);
      return;
    }
    if (name.endsWith(`${CLEARED} positive boosts of`)) {
      if (target) {
        target.boosts = this.keep(target.boosts, (stage) => stage < 0);
      }
      return;
    }
    if (name.startsWith(`boosts ${INVERTED}`)) {
      if (user) {
        user.boosts = Object.fromEntries(
          Object.entries(user.boosts).map(([stat, stage]) => [stat, -stage]),
        );
      }
      return;
    }

    const status = STATUS.exec(name);
    if (status) {
      if (subject) subject.status = status[1] as StatusName;
      return;
    }
    if (CURE.test(name)) {
      if (subject) subject.status = undefined;
      return;
    }
    if (name.startsWith(`${CURED} the team`)) {
      this.moments.forEach((moment) => {
        if (moment.side === user?.side) moment.status = undefined;
      });
      return;
    }

    this.field(name);
  }

  protected field(name: string) {
    if (name === `${WEATHER} ${ENDED}`) {
      this.weather = undefined;
      return;
    }
    const weather = WEATHER_SET.exec(name);
    if (weather) {
      this.weather = WEATHERS[toId(weather[1])];
      return;
    }
    const terrain = TERRAIN.exec(name);
    if (terrain) {
      const [, type, change] = terrain as unknown as [string, Terrain, string];
      if (change === STARTED) this.terrain = type;
      else if (this.terrain === type) this.terrain = undefined;
      return;
    }
    const gravity = GRAVITY.exec(name);
    if (gravity) {
      this.gravity = gravity[1] === STARTED;
      return;
    }
    const screen = SCREEN.exec(name);
    if (screen) {
      const [, condition, change, side] = screen as unknown as [
        string,
        string,
        string,
        Side,
      ];
      this.sides[side] = {
        ...this.sides[side],
        [SCREENS[condition]]: change === STARTED,
      };
      return;
    }
    if (name === `side conditions ${SWAPPED}`) {
      this.sides = { p1: this.sides.p2, p2: this.sides.p1 };
    }
  }

  protected keep(boosts: Boosts, keep: (stage: number) => boolean): Boosts {
    return Object.fromEntries(
      Object.entries(boosts).filter(([, stage]) => keep(stage)),
    );
  }

  /** Power Swap and the like swap some boosts; Psych Up copies them */
  protected transfer(
    user: PokemonMoment,
    target: PokemonMoment,
    kind: string,
    listed?: string,
  ) {
    const stats = listed
      ? (listed.split(/,\s*/) as StatID[]).filter((stat) =>
          STATS.includes(stat),
        )
      : STATS;
    const userBoosts = { ...user.boosts };
    for (const stat of stats) {
      user.boosts[stat] = target.boosts[stat] ?? 0;
      if (kind === SWAPPED) target.boosts[stat] = userBoosts[stat] ?? 0;
    }
  }
}

const snapshot = (moment: PokemonMoment): PokemonMoment => ({
  ...moment,
  boosts: Object.fromEntries(
    Object.entries(moment.boosts).filter(([, stage]) => stage !== 0),
  ),
});

/**
 * A move as it was used: the attacker and its target, their boosts, status,
 * Tera, Mega and forme then, the weather, terrain and screens, Helping Hand,
 * and whether it crit
 */
export const moveMomentAt = (
  battle: Pick<Battle, 'turns' | 'format'>,
  knowledge: BattleKnowledge,
  turnPosition: number,
  actionPosition: number,
): MoveMoment | undefined => {
  const turn = battle.turns[turnPosition];
  const action = turn?.actions[actionPosition];
  if (!action || action.type !== 'move') return undefined;

  const tracker = new BattleTracker(knowledge);
  battle.turns
    .slice(0, turnPosition)
    .forEach(({ actions }) => actions.forEach((past) => tracker.apply(past)));
  const before = turn.actions.slice(0, actionPosition);
  before.forEach((past) => tracker.apply(past));

  const attacker = tracker.pokemon(action.user, action.player);
  if (!attacker) return undefined;
  const defender = tracker.pokemon(action.targets[0], action.player);
  const helpingHand = before.some(
    (past) =>
      past.type === 'move' &&
      toId(past.name) === 'helpinghand' &&
      tracker.pokemon(past.targets[0], past.player) === attacker,
  );
  const after = turn.actions.slice(actionPosition + 1);
  const next = after.findIndex(
    ({ type }) => type === 'move' || type === 'switch',
  );
  const crit =
    !!defender &&
    (next === -1 ? after : after.slice(0, next)).some(
      (effect) =>
        effect.name === `${CRIT} hit` &&
        tracker.pokemon(effect.targets[0], effect.player) === defender,
    );

  return {
    move: action.name,
    attacker: snapshot(attacker),
    ...(defender && { defender: snapshot(defender) }),
    field: {
      doubles: isDoublesFormat(battle.format),
      ...(tracker.weather && { weather: tracker.weather }),
      ...(tracker.terrain && { terrain: tracker.terrain }),
      ...(tracker.gravity && { gravity: true }),
      attackerSide: {
        ...tracker.sides[attacker.side],
        ...(helpingHand && { helpingHand: true }),
      },
      defenderSide: {
        ...tracker.sides[defender?.side ?? opposite(attacker.side)],
      },
    },
    crit,
  };
};
