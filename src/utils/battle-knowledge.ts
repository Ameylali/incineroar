import { type PokemonSet } from '@/src/services/pokemon';
import { ActionKeyWords } from '@/src/services/pokemon/battle';
import {
  Action,
  Battle,
  CommonSet,
  TeamSheet,
  TeamSheetMember,
} from '@/src/types/api';
import { toPokeApiName } from '@/src/utils/pokeapi-names';
import { normalizeSpeciesName, toId } from '@/src/utils/string';

export type Side = 'p1' | 'p2';

/** What a battle showed of one of a side's Pokémon */
export interface KnownPokemon {
  /** As the battle names it: "urshifu-rapid-strike" */
  species: string;
  /** It came out, rather than only being on its team sheet */
  appeared: boolean;
  /** Its open team sheet, or its team preview */
  sheet?: TeamSheetMember;
  /** The moves it used, in order */
  moves: string[];
  /** What it held when it came in, if something showed it */
  item?: string;
  ability?: string;
  teraType?: string;
  /** The Mega it evolved into */
  mega?: string;
  /** Other formes it changed into, in order */
  formes: string[];
}

export interface SideKnowledge {
  pokemon: KnownPokemon[];
  /** Where its sheet came from, if it has one */
  sheet?: TeamSheet['source'];
}

/** p1 is always the user */
export type BattleKnowledge = Record<Side, SideKnowledge>;

export type KnowledgeSource = 'sheet' | 'revealed' | 'common';

export interface Known<T> {
  value: T;
  source: KnowledgeSource;
}

/** A Pokémon's likeliest set, each part with where it came from */
export interface KnownBuild {
  species: string;
  level?: number;
  nature?: Known<string>;
  item?: Known<string>;
  ability?: Known<string>;
  teraType?: Known<string>;
  moves: Known<string>[];
  mega?: string;
}

const { ACTIVATED, HEAL, ITEM, TERA } = ActionKeyWords;
const UNKNOWN = ActionKeyWords.UNKNOWN;
const MOVES_PER_SET = 4;
const NOT_MOVES = new Set([UNKNOWN, 'Struggle'].map(toId));
const MEGA_FORME = /-mega(?:-[a-z])?$/;

// How the parser names the actions that show an item
/** The user holds it: Air Balloon, berries, Focus Sash */
const HELD = new RegExp(`^(?:revealed|ate|lost) ${ITEM} (.+?)(?: due to .+)?$`);
/** The target holds it: Frisk, Knock Off */
const SHOWN = new RegExp(`^.+ (?:revealed|removed) ${ITEM} (.+) (?:of|from)$`);
/** The target held it, and the user took it: Thief, Pickpocket */
const TAKEN = new RegExp(`^.+ got ${ITEM} (.+) from$`);
/** The user holds something else now: Trick */
const RECEIVED = new RegExp(`^got ${ITEM} `);
/** Leftovers, Rocky Helmet */
const ITEM_EFFECT = /^item: (.+?) (?:caused|inflicted) /;
/** What an ability did, after its name: "Drought set weather SunnyDay" */
const ABILITY_EFFECT =
  / (?:caused|inflicted|revealed|got|set|transformed|blocked|started|ended|cured|cleared)\b.*$/;

/** One Pokémon, however it's spelled: "Indeedee-F" is "indeedee-female" */
export const speciesKey = (species: string) =>
  toPokeApiName(normalizeSpeciesName(species));

/** "p2:amoonguss" is p2's; an untagged name is the acting player's */
export const actorOf = (actor: string, player: Action['player']) => {
  const [side, species] = actor.includes(':')
    ? actor.split(':')
    : [player, actor];
  return { side, species };
};

/** Each side's Pokémon, in the order the turns name them */
export const pickedTeams = (battle: Battle) => {
  const teams: Record<Side, Set<string>> = {
    p1: new Set(),
    p2: new Set(),
  };
  battle.turns.forEach((turn) => {
    turn.actions.forEach((action) => {
      [action.user, ...action.targets].forEach((actor) => {
        const { side, species } = actorOf(actor, action.player);
        if (side === 'p1' || side === 'p2') teams[side].add(species);
      });
    });
  });
  const team = (side: Side) =>
    Array.from(teams[side])
      .filter((species) => species && species.length > 0)
      .map((species) => ({ species })) as PokemonSet[];
  return { teamP1: team('p1'), teamP2: team('p2') };
};

class KnownSide {
  readonly pokemon: KnownPokemon[] = [];
  protected bySpecies = new Map<string, KnownPokemon>();
  protected itemChanged = new Set<KnownPokemon>();

  constructor(readonly sheet?: TeamSheet) {
    sheet?.members.forEach((member) => this.add(member.species, member));
  }

  protected add(species: string, sheet?: TeamSheetMember) {
    const known: KnownPokemon = {
      species,
      appeared: false,
      ...(sheet && { sheet }),
      moves: [],
      formes: [],
    };
    this.pokemon.push(known);
    this.bySpecies.set(speciesKey(species), known);
    return known;
  }

  /** The Pokémon, or the one that changed into this forme, which came out */
  get(species: string) {
    const known = this.bySpecies.get(speciesKey(species)) ?? this.add(species);
    known.appeared = true;
    return known;
  }

  changedForme(known: KnownPokemon, forme: string) {
    const key = speciesKey(forme);
    if (key === speciesKey(known.species) || this.bySpecies.has(key)) return;
    this.bySpecies.set(key, known);
    if (isMegaForme(forme)) known.mega = forme;
    else known.formes.push(forme);
  }

  /** The first item shown is the one it came in with, unless it changed */
  held(known: KnownPokemon | undefined, item: string) {
    if (!known || known.item || this.itemChanged.has(known)) return;
    if (item !== UNKNOWN) known.item = item;
  }

  heldOther(known: KnownPokemon | undefined) {
    if (known) this.itemChanged.add(known);
  }
}

/** A Mega forme: "charizard-mega-y" */
export const isMegaForme = (species: string) =>
  MEGA_FORME.test(speciesKey(species));

/** It changed forme: the one targeted is the user's new forme */
export const isFormeChange = (action: Action) =>
  !!action.player &&
  action.type !== 'move' &&
  action.type !== 'switch' &&
  !!action.user &&
  !action.user.includes(':') &&
  action.targets.length === 1 &&
  !action.targets[0].includes(':');

/** Who an item or ability belongs to: heals are the target's own */
const ownerOf = (action: Action) =>
  action.name === HEAL || action.name.endsWith(` ${HEAL}`)
    ? action.targets[0]
    : action.user || action.targets[0];

const abilityOf = ({ name }: Action) => {
  // another's ability, as Armor Tail stopping it, or one it no longer has
  if (name.includes(' due to ')) return undefined;
  const ability = name
    .replace(new RegExp(`^${ACTIVATED} `), '')
    .replace(ABILITY_EFFECT, '')
    .trim();
  return ability || undefined;
};

/**
 * What a battle showed of each side: its team sheet, the Pokémon that came
 * out, the moves they used, and the items, abilities, Tera types and Megas
 * that showed
 */
export const battleKnowledge = (
  battle: Pick<Battle, 'turns' | 'teamSheets'>,
): BattleKnowledge => {
  const sides: Record<Side, KnownSide> = {
    p1: new KnownSide(battle.teamSheets?.p1),
    p2: new KnownSide(battle.teamSheets?.p2),
  };
  const resolve = (actor: string | undefined, player: Action['player']) => {
    if (!actor) return undefined;
    const { side, species } = actorOf(actor, player);
    if ((side !== 'p1' && side !== 'p2') || !species || species === UNKNOWN) {
      return undefined;
    }
    return { side: sides[side], known: sides[side].get(species) };
  };

  for (const turn of battle.turns) {
    for (const action of turn.actions) {
      const { name, player } = action;
      const user = resolve(action.user, player);
      if (isFormeChange(action)) {
        user?.side.changedForme(user.known, action.targets[0]);
      } else {
        action.targets.forEach((target) => resolve(target, player));
      }

      if (action.type === 'move') {
        if (user && !NOT_MOVES.has(toId(name))) {
          const { moves } = user.known;
          if (!moves.some((move) => toId(move) === toId(name))) {
            moves.push(name);
          }
        }
        continue;
      }
      if (name.startsWith(`${TERA} to `)) {
        if (user && !user.known.teraType) {
          user.known.teraType = name.slice(`${TERA} to `.length);
        }
        continue;
      }

      const target = resolve(action.targets[0], player);
      const held = HELD.exec(name);
      const shown = SHOWN.exec(name);
      const taken = TAKEN.exec(name);
      const effect = ITEM_EFFECT.exec(name);
      if (held) user?.side.held(user.known, held[1]);
      else if (shown) target?.side.held(target.known, shown[1]);
      else if (taken) {
        target?.side.held(target.known, taken[1]);
        user?.side.heldOther(user.known);
      } else if (RECEIVED.test(name)) user?.side.heldOther(user.known);
      else if (effect) {
        const owner = resolve(ownerOf(action), player);
        owner?.side.held(owner.known, effect[1]);
      }

      if (action.type === 'ability') {
        const ability = abilityOf(action);
        const owner = resolve(ownerOf(action), player);
        if (ability && owner && !owner.known.ability) {
          owner.known.ability = ability;
        }
      }
    }
  }

  return {
    p1: { pokemon: sides.p1.pokemon, sheet: sides.p1.sheet?.source },
    p2: { pokemon: sides.p2.pokemon, sheet: sides.p2.sheet?.source },
  };
};

/** The side's Pokémon that is this species, or changed into it */
export const findKnown = (side: SideKnowledge, species: string) => {
  const key = speciesKey(species);
  return side.pokemon.find((pokemon) =>
    [pokemon.species, pokemon.mega, ...pokemon.formes].some(
      (name) => name && speciesKey(name) === key,
    ),
  );
};

/** The common set of a species, however either spells it */
export const commonSetOf = (species: string, sets: CommonSet[] = []) => {
  const key = speciesKey(species);
  return sets.find((set) => speciesKey(set.species) === key);
};

const first = <T>(
  ...candidates: [T | undefined, KnowledgeSource][]
): Known<T> | undefined => {
  const found = candidates.find(([value]) => value !== undefined);
  return found && { value: found[0] as T, source: found[1] };
};

/**
 * A Pokémon's likeliest build: its team sheet first, then what the battle
 * showed, then what tournament teams run most
 */
export const knownBuild = (
  pokemon: KnownPokemon,
  common?: CommonSet,
): KnownBuild => {
  const { sheet } = pokemon;
  const moves: Known<string>[] = [];
  const addMoves = (names: string[], source: KnowledgeSource) =>
    names.forEach((value) => {
      if (
        moves.length < MOVES_PER_SET &&
        !moves.some((move) => toId(move.value) === toId(value))
      ) {
        moves.push({ value, source });
      }
    });
  addMoves(sheet?.moves ?? [], 'sheet');
  addMoves(pokemon.moves, 'revealed');
  addMoves(common?.moves.map(({ value }) => value) ?? [], 'common');

  const build: KnownBuild = { species: pokemon.species, moves };
  const level = sheet?.level;
  const nature = first<string>([sheet?.nature, 'sheet']);
  const item = first(
    [sheet?.item, 'sheet'],
    [pokemon.item, 'revealed'],
    [common?.items[0]?.value, 'common'],
  );
  const ability = first(
    [sheet?.ability, 'sheet'],
    [pokemon.ability, 'revealed'],
    [common?.abilities[0]?.value, 'common'],
  );
  const teraType = first(
    [sheet?.teraType, 'sheet'],
    [pokemon.teraType, 'revealed'],
    [common?.teraTypes[0]?.value, 'common'],
  );
  return {
    ...build,
    ...(level && { level }),
    ...(nature && { nature }),
    ...(item && { item }),
    ...(ability && { ability }),
    ...(teraType && { teraType }),
    ...(pokemon.mega && { mega: pokemon.mega }),
  };
};
