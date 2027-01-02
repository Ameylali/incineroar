import {
  AbilityName,
  Args,
  BattleArgName,
  EffectName,
  KWArgs,
  MoveName,
  PokemonIdent,
  PositionLetter,
  Protocol,
} from '@pkmn/protocol';
import { type PokemonSet, Teams } from '@pkmn/sets';

import {
  MAX_BATTLE_FORMAT_LENGTH,
  MAX_TEAM_SHEET_MEMBERS,
  MAX_TEAM_SHEET_MOVES,
} from '@/src/constants/training-limits';
import {
  Action,
  Battle,
  CreateBattleData,
  TeamSheetMember,
  TeamSheets,
  Turn,
} from '@/src/types/api';
import { BattleDataSource } from '@/src/types/form';
import { normalizeSpeciesName, toId } from '@/src/utils/string';

interface ActionWithContext extends Action {
  flags?: {
    isMissingTargets?: boolean;
  };
}

export interface BattleMetadata
  extends Omit<CreateBattleData, 'turns' | 'result'> {
  playerTag: Side;
}
export type ParserType = BattleDataSource;

export interface BattleParser<T> {
  parserType: ParserType;
  parse(battle: BattleMetadata, rawData: T): CreateBattleData;
}

/**
 * Canonical names for those open team sheets pack without punctuation, which
 * unpack as "Uturn" or "Will O Wisp". The calculator's names are, on the
 * server: its data is too big for the browser.
 */
export interface SetNames {
  move(name?: string): string | undefined;
  item(name?: string): string | undefined;
  ability(name?: string): string | undefined;
}

export const ActionKeyWords = {
  DAMAGE: 'damage',
  FORME: 'forme',
  CANT: 'cant',
  FAINTED: 'fainted',
  FAILED: 'failed',
  BLOCKED: 'blocked',
  MISSED: 'missed',
  AFFECTED: 'affected',
  CURED: 'cured',
  BOOST_INCREASED: 'increased',
  BOOST_DECREASED: 'decreased',
  BOOST_CHANGED: 'changed',
  WEATHER: 'weather',
  STARTED: 'started',
  ENDED: 'ended',
  CRIT: 'critical',
  Z_MOVE: 'Z move',
  HIT: 'hit',
  TERA: 'terastallize',
  MEGA: 'megaevolved',
  PRIMAL: 'primal',
  ABILITY_CHANGED: 'ability changed',
  HEAL: 'heal',
  ACTIVATED: 'activated',
  ITEM: 'item',
  DYNAMAX: 'dynamaxed',
  GIGANTAMAX: 'gigantamaxed',
  BURST: 'ultra burst',
  TRANSFORMED: 'transformed',
  SUPPRESSED: 'suppressed',
  INVERTED: 'inverted',
  SWAPPED: 'swapped',
  CLEARED: 'cleared',
  COPIED: 'copied',
  UNKNOWN: 'unknown',
};

type Side = Exclude<Action['player'], undefined>;

interface SSPPContext {
  invertSides?: boolean;
  currTurnIndex: number;
  turns: Turn[];
  currActions: ActionWithContext[];
  usernameToPlayerMap: { [key: string]: Side | undefined };
  result?: Battle['result'];
  nicknameToPokemonMap: {
    [position in Side]: { [nickname: string]: string | undefined };
  };
  pokemonInPositionMap: {
    [position in Side]: { [position in PositionLetter]?: string };
  };
  /** Team preview's species, and their ids as the log spells them */
  preview: { [side in SheetSide]: { id: string; member: TeamSheetMember }[] };
  openTeamSheets: { [side in SheetSide]?: TeamSheetMember[] };
  format?: string;
}

type SheetSide = keyof TeamSheets;

type CommandHandler = (
  lineData: (string | undefined)[],
  ctx: SSPPContext,
) => void;

interface FromData {
  from?: {
    type?: string;
    name?: string;
    raw?: string;
    fromName?: string;
  };
  inferredActionType: Action['type'];
}

type FromArg = AbilityName | MoveName | EffectName;

export class ShowdownSimProtocolParser
  implements BattleParser<string[] | string>
{
  parserType = 'showdown-sim-protocol' as const;

  constructor(protected names?: SetNames) {}

  protected commandHandlers: Record<string, CommandHandler> = {
    tier: (lineData, ctx) => {
      const format = lineData[1]?.trim();
      if (format && format.length <= MAX_BATTLE_FORMAT_LENGTH) {
        ctx.format = format;
      }
    },
    poke: (lineData, ctx) => {
      const { args } = this.parseLineData<'|poke|'>(lineData);
      const [_, rawSide, details] = args;
      const side = this.sheetSide(rawSide, ctx);
      if (!side || !details) return;
      const { speciesForme, level } = Protocol.parseDetails(
        '',
        '' as PokemonIdent,
        details,
      );
      ctx.preview[side].push({
        id: toId(speciesForme),
        member: { species: normalizeSpeciesName(speciesForme), level },
      });
    },
    showteam: (lineData, ctx) => {
      // the packed team has | in it
      const [_, rawSide, ...packed] = lineData;
      const side = this.sheetSide(rawSide, ctx);
      const team = Teams.unpackTeam(packed.join('|'));
      if (!side || !team) return;
      ctx.openTeamSheets[side] = team.team.map((set) => this.sheetMember(set));
    },
    turn: (lineData, ctx) => {
      const { args } = this.parseLineData<'|turn|'>(lineData);
      const [_, rawTurnIndex] = args;
      const turnIndex = Number(rawTurnIndex) - 1;
      if (turnIndex > 0) {
        this.pushTurn(ctx);
      }
      ctx.currTurnIndex = turnIndex;
    },
    win: (lineData, ctx) => {
      const { args } = this.parseLineData<'|win|'>(lineData);
      const [_, winner] = args;
      if (!winner) {
        throw new CommandHandlerError('Winner is undefined', lineData, ctx);
      }
      const winnerPlayer = ctx.usernameToPlayerMap[winner];
      if (winnerPlayer === 'p1') {
        ctx.result = 'win';
      } else if (winnerPlayer === 'p2') {
        ctx.result = 'loose';
      }
      this.pushTurn(ctx);
    },
    player: (lineData, ctx) => {
      const { args } = this.parseLineData<'|player|'>(lineData);
      const [_, player, username] = args;
      if (!username) {
        throw new CommandHandlerError('Username is undefined', lineData, ctx);
      }
      ctx.usernameToPlayerMap[username] = ctx.invertSides
        ? this.oppositeSide(player)
        : player;
    },
    tie: (_lineData, ctx) => {
      ctx.result = 'tie';
    },
    move: (lineData, ctx) => {
      const { args } = this.parseLineData<'|move|'>(lineData);
      const [_, rawPokemon, move, rawTarget] = args;
      const { player, pokemon } = this.parsePokemon(rawPokemon, ctx);
      let target: string | undefined = undefined;
      if (rawTarget && rawTarget !== 'null') {
        const { taggedPokemon: parsedTarget } = this.parsePokemon(
          rawTarget,
          ctx,
        );
        target = parsedTarget;
      }
      this.pushAction(
        {
          player,
          type: 'move',
          name: move ?? ActionKeyWords.UNKNOWN,
          user: pokemon ?? ActionKeyWords.UNKNOWN,
          targets: target ? [target] : [],
          flags: {
            isMissingTargets: !target,
          },
        },
        ctx,
      );
    },
    '-damage': (lineData, ctx) => {
      const { args, kwArgs } = this.parseLineData<'|-damage|'>(lineData);
      const [_, rawPokemon, _rawHp] = args;
      const { taggedPokemon } = this.parsePokemon(rawPokemon, ctx);
      if (kwArgs.from && kwArgs.of) {
        const { from, inferredActionType: type } = this.parseFrom(kwArgs.from);
        const { taggedPokemon: ofPokemon } = this.parsePokemon(kwArgs.of, ctx);
        const fromName = from?.fromName;
        this.pushAction(
          {
            type,
            name: `${fromName ?? ActionKeyWords.UNKNOWN} inflicted ${ActionKeyWords.DAMAGE} to`,
            user: ofPokemon ?? '',
            targets: [taggedPokemon ?? ActionKeyWords.UNKNOWN],
          },
          ctx,
        );
      } else {
        const lastMoveAction = this.findLastMoveAction(ctx);
        if (
          lastMoveAction &&
          lastMoveAction.flags?.isMissingTargets &&
          taggedPokemon
        ) {
          lastMoveAction.targets.push(taggedPokemon);
        }
      }
    },
    switch: (lineData, ctx) => {
      this.registerPokemon('|switch|', lineData, ctx);
      this.pokemonSwitch('|switch|', lineData, ctx);
    },
    drag: (lineData, ctx) => {
      this.registerPokemon('|drag|', lineData, ctx);
      this.pokemonSwitch('|drag|', lineData, ctx);
    },
    detailschange: (lineData, ctx) =>
      this.registerFormeChange(
        '|detailschange|',
        'changed its forme to',
        lineData,
        ctx,
        {
          shouldIncludePlayer: true,
        },
      ),
    '-formechange': (lineData, ctx) => {
      const { args, kwArgs } = this.parseLineData<'|-formechange|'>(lineData);
      const [_, rawPokemon, species] = args;
      const { from, inferredActionType: type } = this.parseFrom(kwArgs.from);
      const name = from?.fromName;
      const { pokemon, player } = this.parsePokemon(rawPokemon, ctx);
      this.pushAction(
        {
          player,
          type,
          name: name ?? `changed its ${ActionKeyWords.FORME} to`,
          targets: [
            species ? normalizeSpeciesName(species) : ActionKeyWords.UNKNOWN,
          ],
          user: pokemon ?? ActionKeyWords.UNKNOWN,
        },
        ctx,
      );
      this.registerPokemon('|-formechange|', lineData, ctx);
    },
    replace: (lineData, ctx) =>
      this.registerFormeChange('|replace|', 'illusion ended', lineData, ctx),
    cant: (lineData, ctx) => {
      const { args } = this.parseLineData<'|cant|'>(lineData);
      const [_, rawPokemon, rawReason, move] = args;
      const reason = Protocol.parseEffect(rawReason);
      const { taggedPokemon } = this.parsePokemon(rawPokemon, ctx);
      this.pushAction(
        {
          type: reason.type === 'ability' ? 'ability' : 'effect',
          name: `${ActionKeyWords.CANT} not ${move ?? 'perform previous action'} due to ${reason.name}`,
          targets: [],
          user: taggedPokemon ?? ActionKeyWords.UNKNOWN,
        },
        ctx,
      );
    },
    faint: (lineData, ctx) => {
      const { args } = this.parseLineData<'|faint|'>(lineData);
      const [_, rawPokemon] = args;
      const { taggedPokemon } = this.parsePokemon(rawPokemon, ctx);
      const lastMove = this.findLastMoveAction(ctx);
      let faintedBy = undefined;
      if (
        lastMove &&
        taggedPokemon &&
        lastMove.targets.includes(taggedPokemon)
      ) {
        if (lastMove.user.includes(':')) {
          faintedBy = lastMove.user;
        } else if (lastMove.player) {
          faintedBy = `${lastMove.player}:${lastMove.user}`;
        } else {
          faintedBy = lastMove.user;
        }
      }
      this.pushAction(
        {
          type: 'effect',
          name: `${ActionKeyWords.FAINTED} by`,
          targets: faintedBy ? [faintedBy] : [],
          user: taggedPokemon ?? ActionKeyWords.UNKNOWN,
        },
        ctx,
      );
    },
    '-fail': (lineData, ctx) => {
      const { args } = this.parseLineData<'|-fail|'>(lineData);
      const [_, rawPokemon, action] = args;
      const { taggedPokemon: target } = this.parsePokemon(rawPokemon, ctx);
      const { user = ActionKeyWords.UNKNOWN, player } =
        ctx.currActions.at(-1) ?? {};
      this.pushAction(
        {
          type: 'effect',
          name: `${ActionKeyWords.FAILED} to ${action} against`,
          targets: [target ?? ActionKeyWords.UNKNOWN],
          user,
          player,
        },
        ctx,
      );
    },
    '-block': (lineData, ctx) => {
      const { args, kwArgs } = this.parseLineData<'|-block|'>(lineData);
      const [_, rawTarget, rawBlockerEffect, blockedEffect, rawAttacker] = args;
      const blockerEffect = Protocol.parseEffect(rawBlockerEffect);
      const { taggedPokemon: attacker } = this.parsePokemon(rawAttacker, ctx);
      const { taggedPokemon } = this.parsePokemon(kwArgs.of ?? rawTarget, ctx);
      this.pushAction(
        {
          type: blockerEffect.type === 'ability' ? 'ability' : 'effect',
          name: `${blockerEffect.name} ${ActionKeyWords.BLOCKED} ${blockedEffect} from`,
          targets: attacker ? [attacker] : [],
          user: taggedPokemon ?? ActionKeyWords.UNKNOWN,
        },
        ctx,
      );
    },
    '-miss': (lineData, ctx) => {
      const { args } = this.parseLineData<'|-miss|'>(lineData);
      const [_, rawPokemon, rawTarget] = args;
      const { taggedPokemon } = this.parsePokemon(rawPokemon, ctx);
      const { taggedPokemon: target } = this.parsePokemon(rawTarget, ctx);
      const lastAction = ctx.currActions.at(-1);
      let move = ActionKeyWords.UNKNOWN;
      if (lastAction && lastAction.type === 'move') {
        move = lastAction.name;
      }
      this.pushAction(
        {
          type: 'effect',
          name: `${ActionKeyWords.MISSED} ${move} against`,
          targets: target ? [target] : [],
          user: taggedPokemon ?? ActionKeyWords.UNKNOWN,
        },
        ctx,
      );
    },
    '-status': (lineData, ctx) => {
      const { args, kwArgs } = this.parseLineData<'|-status|'>(lineData);
      const [_, rawPokemon, status] = args;
      const { from, inferredActionType: type } = this.parseFrom(kwArgs.from);
      const fromName = from?.fromName;
      const { taggedPokemon } = this.parsePokemon(rawPokemon, ctx);
      const { taggedPokemon: user } = this.parsePokemon(kwArgs.of, ctx);
      this.pushAction(
        {
          type,
          name: fromName
            ? `${fromName} caused ${status} ${ActionKeyWords.AFFECTED}`
            : `${status} ${ActionKeyWords.AFFECTED}`,
          targets: [taggedPokemon ?? ActionKeyWords.UNKNOWN],
          user: user ?? '',
        },
        ctx,
      );
    },
    '-curestatus': (lineData, ctx) => {
      const { args, kwArgs } = this.parseLineData<'|-curestatus|'>(lineData);
      const [_, rawPokemon, status] = args;
      const { from, inferredActionType: type } = this.parseFrom(kwArgs.from);
      const fromName = from?.fromName;
      const { taggedPokemon } = this.parsePokemon(rawPokemon, ctx);
      const { taggedPokemon: user } = this.parsePokemon(kwArgs.of, ctx);
      this.pushAction(
        {
          type,
          name: fromName
            ? `${fromName} ${ActionKeyWords.CURED} ${status}`
            : `${ActionKeyWords.CURED} from ${status}`,
          targets: fromName ? [taggedPokemon ?? ActionKeyWords.UNKNOWN] : [],
          user: fromName
            ? (user ?? '')
            : (taggedPokemon ?? ActionKeyWords.UNKNOWN),
        },
        ctx,
      );
    },
    '-boost': (lineData, ctx) =>
      this.boostChange(
        '|-boost|',
        `${ActionKeyWords.BOOST_INCREASED} by`,
        lineData,
        ctx,
      ),
    '-unboost': (lineData, ctx) =>
      this.boostChange(
        '|-unboost|',
        `${ActionKeyWords.BOOST_DECREASED} by`,
        lineData,
        ctx,
      ),
    '-setboost': (lineData, ctx) =>
      this.boostChange(
        '|-setboost|',
        `${ActionKeyWords.BOOST_CHANGED} to`,
        lineData,
        ctx,
      ),
    '-weather': (lineData, ctx) => {
      const { args, kwArgs } = this.parseLineData<'|-weather|'>(lineData);
      const [_, weather] = args;
      if (kwArgs.upkeep) return;
      if (weather === 'none') {
        this.pushAction(
          {
            type: 'effect',
            name: `${ActionKeyWords.WEATHER} ${ActionKeyWords.ENDED}`,
            user: '',
            targets: [],
          },
          ctx,
        );
        return;
      }
      const { from, inferredActionType: type } = this.parseFrom(kwArgs.from);
      const { taggedPokemon: user } = this.parsePokemon(kwArgs.of, ctx);
      const fromName = from?.fromName;
      this.pushAction(
        {
          type,
          name:
            (fromName ? `${fromName} set ` : '') +
            `${ActionKeyWords.WEATHER} ${weather}`,
          user: user ?? '',
          targets: [],
        },
        ctx,
      );
    },
    '-fieldstart': (lineData, ctx) =>
      this.field('|-fieldstart|', ActionKeyWords.STARTED, lineData, ctx),
    '-fieldend': (lineData, ctx) =>
      this.field('|-fieldend|', ActionKeyWords.ENDED, lineData, ctx),
    '-sidestart': (lineData, ctx) =>
      this.side('|-sidestart|', ActionKeyWords.STARTED, lineData, ctx),
    '-sideend': (lineData, ctx) =>
      this.side('|-sideend|', ActionKeyWords.ENDED, lineData, ctx),
    '-start': (lineData, ctx) =>
      this.volatileEffect('|-start|', ActionKeyWords.STARTED, lineData, ctx),
    '-end': (lineData, ctx) =>
      this.volatileEffect('|-end|', ActionKeyWords.ENDED, lineData, ctx),
    '-crit': (lineData, ctx) => {
      const { args } = this.parseLineData<'|-crit|'>(lineData);
      const [_, rawPokemon] = args;
      const { taggedPokemon } = this.parsePokemon(rawPokemon, ctx);
      const lastMove = this.findLastMoveAction(ctx);
      this.pushAction(
        {
          type: 'effect',
          name: `${ActionKeyWords.CRIT} hit`,
          targets: [taggedPokemon ?? ActionKeyWords.UNKNOWN],
          user: lastMove?.user ?? ActionKeyWords.UNKNOWN,
          player: lastMove?.player,
        },
        ctx,
      );
    },
    '-ability': (lineData, ctx) => {
      const { args, kwArgs } = this.parseLineData<'|-ability|'>(lineData);
      const [_, rawPokemon, rawAbility] = args;
      const ability = Protocol.parseEffect(rawAbility);
      const { taggedPokemon } = this.parsePokemon(rawPokemon, ctx);

      if (kwArgs.from) {
        const { from } = this.parseFrom(kwArgs.from);
        this.pushAction(
          {
            type: 'effect',
            name: `${ActionKeyWords.ABILITY_CHANGED} to ${ability.name} due to ${from?.name ?? ActionKeyWords.UNKNOWN}`,
            targets: [],
            user: taggedPokemon ?? ActionKeyWords.UNKNOWN,
          },
          ctx,
        );
        return;
      }

      this.pushAction(
        {
          type: 'ability',
          name: ability.name,
          targets: [],
          user: taggedPokemon ?? ActionKeyWords.UNKNOWN,
        },
        ctx,
      );
    },
    '-zpower': (lineData, ctx) => {
      const { args } = this.parseLineData<'|-zpower|'>(lineData);
      const [_, rawPokemon] = args;
      const { taggedPokemon } = this.parsePokemon(rawPokemon, ctx);
      this.pushAction(
        {
          type: 'effect',
          name: `used ${ActionKeyWords.Z_MOVE}`,
          targets: [],
          user: taggedPokemon ?? ActionKeyWords.UNKNOWN,
        },
        ctx,
      );
    },
    '-activate': (lineData, ctx) => {
      const { args } = this.parseLineData<'|-activate|'>(lineData);
      const [_, rawPokemon, rawEffect] = args;
      const effect = Protocol.parseEffect(rawEffect);
      const { taggedPokemon } = this.parsePokemon(rawPokemon, ctx);
      this.pushAction(
        {
          type: effect.type === 'ability' ? 'ability' : 'effect',
          name: `${ActionKeyWords.ACTIVATED} ${effect.name}`,
          targets: [],
          user: taggedPokemon ?? ActionKeyWords.UNKNOWN,
        },
        ctx,
      );
    },
    '-hitcount': (lineData, ctx) => {
      const { args } = this.parseLineData<'|-hitcount|'>(lineData);
      const [_, rawPokemon, num] = args;
      const { taggedPokemon } = this.parsePokemon(rawPokemon, ctx);
      this.pushAction(
        {
          type: 'effect',
          name: `${ActionKeyWords.HIT} ${num} times`,
          targets: [],
          user: taggedPokemon ?? ActionKeyWords.UNKNOWN,
        },
        ctx,
      );
    },
    '-heal': (lineData, ctx) => {
      const { args, kwArgs } = this.parseLineData<'|-heal|'>(lineData);
      const [_, rawPokemon] = args;
      const { from, inferredActionType: type } = this.parseFrom(kwArgs.from);
      const fromName = from?.fromName;
      const { taggedPokemon } = this.parsePokemon(rawPokemon, ctx);
      const { taggedPokemon: ofPokemon } = this.parsePokemon(kwArgs.of, ctx);
      this.pushAction(
        {
          type,
          name: (fromName ? `${fromName} caused ` : '') + ActionKeyWords.HEAL,
          targets: [taggedPokemon ?? ActionKeyWords.UNKNOWN],
          user: ofPokemon ?? '',
        },
        ctx,
      );
    },
    '-terastallize': (lineData, ctx) => {
      const { args } = this.parseLineData<'|-terastallize|'>(lineData);
      const [_, rawPokemon, teraType] = args;
      const { taggedPokemon } = this.parsePokemon(rawPokemon, ctx);
      this.pushAction(
        {
          type: 'effect',
          name: `${ActionKeyWords.TERA} to ${teraType}`,
          targets: [],
          user: taggedPokemon ?? ActionKeyWords.UNKNOWN,
        },
        ctx,
      );
    },
    '-mega': (lineData, ctx) =>
      this.registerFormeChange('|-mega|', ActionKeyWords.MEGA, lineData, ctx, {
        shouldIncludePlayer: true,
      }),
    '-burst': (lineData, ctx) =>
      this.registerFormeChange(
        '|-burst|',
        `${ActionKeyWords.BURST} into`,
        lineData,
        ctx,
        { shouldIncludePlayer: true },
      ),
    '-zbroken': (lineData, ctx) => {
      const { args } = this.parseLineData<'|-zbroken|'>(lineData);
      const [_, rawPokemon] = args;
      const { taggedPokemon } = this.parsePokemon(rawPokemon, ctx);
      this.pushAction(
        {
          type: 'effect',
          name: `${ActionKeyWords.FAILED} to fully protect itself`,
          targets: [],
          user: taggedPokemon ?? ActionKeyWords.UNKNOWN,
        },
        ctx,
      );
    },
    '-cureteam': (lineData, ctx) => {
      const { args, kwArgs } = this.parseLineData<'|-cureteam|'>(lineData);
      const [_, rawPokemon] = args;
      const { from, inferredActionType: type } = this.parseFrom(kwArgs.from);
      const { taggedPokemon } = this.parsePokemon(rawPokemon, ctx);
      this.pushAction(
        {
          type,
          name: `${ActionKeyWords.CURED} the team` + this.dueTo(from?.fromName),
          targets: [],
          user: taggedPokemon ?? ActionKeyWords.UNKNOWN,
        },
        ctx,
      );
    },
    '-item': (lineData, ctx) => {
      const { args, kwArgs } = this.parseLineData<'|-item|'>(lineData);
      const [_, rawPokemon, rawItem] = args;
      const item = rawItem || ActionKeyWords.UNKNOWN;
      const { from, inferredActionType: type } = this.parseFrom(kwArgs.from);
      const fromName = from?.fromName;
      const { taggedPokemon } = this.parsePokemon(rawPokemon, ctx);
      const { taggedPokemon: ofPokemon } = this.parsePokemon(kwArgs.of, ctx);
      const holder = taggedPokemon ?? ActionKeyWords.UNKNOWN;
      if (kwArgs.identify) {
        // Frisk and the like: [of] found out what the holder carries
        this.pushAction(
          {
            type,
            name: `${fromName ?? ActionKeyWords.UNKNOWN} revealed ${ActionKeyWords.ITEM} ${item} of`,
            targets: [holder],
            user: ofPokemon ?? '',
          },
          ctx,
        );
        return;
      }
      if (ofPokemon) {
        // Thief, Magician, Pickpocket: taken from [of]
        this.pushAction(
          {
            type,
            name: `${fromName ?? ActionKeyWords.UNKNOWN} got ${ActionKeyWords.ITEM} ${item} from`,
            targets: [ofPokemon],
            user: holder,
          },
          ctx,
        );
        return;
      }
      this.pushAction(
        {
          type,
          name: fromName
            ? `got ${ActionKeyWords.ITEM} ${item}` + this.dueTo(fromName)
            : // Air Balloon announces itself on switch-in
              `revealed ${ActionKeyWords.ITEM} ${item}`,
          targets: [],
          user: holder,
        },
        ctx,
      );
    },
    '-enditem': (lineData, ctx) => {
      const { args, kwArgs } = this.parseLineData<'|-enditem|'>(lineData);
      // the item changed hands, and the -item line that follows says so
      if (kwArgs.silent) return;
      const [_, rawPokemon, rawItem] = args;
      const item = rawItem || ActionKeyWords.UNKNOWN;
      const { from, inferredActionType: type } = this.parseFrom(kwArgs.from);
      // Bug Bite and Pluck come as [from] stealeat|[move] MOVE
      const source = kwArgs.move ?? from?.fromName;
      const { taggedPokemon } = this.parsePokemon(rawPokemon, ctx);
      const { taggedPokemon: ofPokemon } = this.parsePokemon(kwArgs.of, ctx);
      const holder = taggedPokemon ?? ActionKeyWords.UNKNOWN;
      if (ofPokemon) {
        this.pushAction(
          {
            type,
            name: `${source ?? ActionKeyWords.UNKNOWN} removed ${ActionKeyWords.ITEM} ${item} from`,
            targets: [holder],
            user: ofPokemon,
          },
          ctx,
        );
        return;
      }
      const verb = kwArgs.eat || kwArgs.weaken ? 'ate' : 'lost';
      this.pushAction(
        {
          type,
          name: `${verb} ${ActionKeyWords.ITEM} ${item}` + this.dueTo(source),
          targets: [],
          user: holder,
        },
        ctx,
      );
    },
    '-endability': (lineData, ctx) => {
      const { args, kwArgs } = this.parseLineData<'|-endability|'>(lineData);
      const [_, rawPokemon, ability] = args;
      const { from, inferredActionType: type } = this.parseFrom(kwArgs.from);
      const { taggedPokemon } = this.parsePokemon(rawPokemon, ctx);
      this.pushAction(
        {
          type,
          name:
            (ability && ability !== 'none' ? `${ability} ` : '') +
            `ability ${ActionKeyWords.SUPPRESSED}` +
            this.dueTo(from?.fromName),
          targets: [],
          user: taggedPokemon ?? ActionKeyWords.UNKNOWN,
        },
        ctx,
      );
    },
    '-transform': (lineData, ctx) => {
      const { args, kwArgs } = this.parseLineData<'|-transform|'>(lineData);
      const [_, rawPokemon, rawTarget] = args;
      const { from, inferredActionType: type } = this.parseFrom(kwArgs.from);
      const fromName = from?.fromName;
      const { taggedPokemon } = this.parsePokemon(rawPokemon, ctx);
      const { taggedPokemon: target } = this.parsePokemon(rawTarget, ctx);
      this.pushAction(
        {
          type,
          name:
            (fromName ? `${fromName} ` : '') +
            `${ActionKeyWords.TRANSFORMED} into`,
          targets: [target ?? ActionKeyWords.UNKNOWN],
          user: taggedPokemon ?? ActionKeyWords.UNKNOWN,
        },
        ctx,
      );
    },
    '-invertboost': (lineData, ctx) =>
      this.boostReset(
        '|-invertboost|',
        `boosts ${ActionKeyWords.INVERTED}`,
        lineData,
        ctx,
      ),
    '-clearboost': (lineData, ctx) =>
      this.boostReset(
        '|-clearboost|',
        `boosts ${ActionKeyWords.CLEARED}`,
        lineData,
        ctx,
      ),
    '-clearnegativeboost': (lineData, ctx) =>
      this.boostReset(
        '|-clearnegativeboost|',
        `negative boosts ${ActionKeyWords.CLEARED}`,
        lineData,
        ctx,
      ),
    '-clearallboost': (lineData, ctx) => {
      const { kwArgs } = this.parseLineData<'|-clearallboost|'>(lineData);
      const { from, inferredActionType: type } = this.parseFrom(kwArgs.from);
      this.pushAction(
        {
          type,
          name:
            `all boosts ${ActionKeyWords.CLEARED}` + this.dueTo(from?.fromName),
          targets: [],
          user: '',
        },
        ctx,
      );
    },
    '-clearpositiveboost': (lineData, ctx) => {
      const { args } = this.parseLineData<'|-clearpositiveboost|'>(lineData);
      const [_, rawTarget, rawPokemon, rawEffect] = args;
      const effect = Protocol.parseEffect(rawEffect);
      const { taggedPokemon: target } = this.parsePokemon(rawTarget, ctx);
      const { taggedPokemon } = this.parsePokemon(rawPokemon, ctx);
      this.pushAction(
        {
          type: effect.type === 'ability' ? 'ability' : 'effect',
          name: `${effect.name} ${ActionKeyWords.CLEARED} positive boosts of`,
          targets: [target ?? ActionKeyWords.UNKNOWN],
          user: taggedPokemon ?? ActionKeyWords.UNKNOWN,
        },
        ctx,
      );
    },
    '-swapboost': (lineData, ctx) =>
      this.boostTransfer(
        '|-swapboost|',
        `${ActionKeyWords.SWAPPED} %s with`,
        lineData,
        ctx,
      ),
    '-copyboost': (lineData, ctx) =>
      this.boostTransfer(
        '|-copyboost|',
        `${ActionKeyWords.COPIED} %s from`,
        lineData,
        ctx,
      ),
    '-swapsideconditions': (_lineData, ctx) => {
      this.pushAction(
        {
          type: 'effect',
          name: `side conditions ${ActionKeyWords.SWAPPED}`,
          targets: [],
          user: '',
        },
        ctx,
      );
    },
    '-primal': (lineData, ctx) => {
      const { args } = this.parseLineData<'|-primal|'>(lineData);
      const [_, rawPokemon] = args;
      const { taggedPokemon } = this.parsePokemon(rawPokemon, ctx);
      this.pushAction(
        {
          type: 'effect',
          name: `reverted to its ${ActionKeyWords.PRIMAL} forme`,
          targets: [],
          user: taggedPokemon ?? ActionKeyWords.UNKNOWN,
        },
        ctx,
      );
    },
  };

  parse(metadata: BattleMetadata, rawData: string[] | string) {
    const data = typeof rawData === 'string' ? rawData.split('\r\n') : rawData;
    const { turns, result, teamSheets, format } = this.parseTurns(data, {
      invertSides: metadata.playerTag === 'p2',
    });
    const battle: CreateBattleData = {
      ...metadata,
      turns,
      result,
      ...(teamSheets && { teamSheets }),
      ...(format && { format }),
    };
    return battle;
  }

  protected parseTurns(
    data: string[],
    { invertSides }: { invertSides?: boolean },
  ) {
    const ctx: SSPPContext = {
      invertSides,
      currTurnIndex: 0,
      turns: [],
      currActions: [],
      usernameToPlayerMap: {},
      nicknameToPokemonMap: {
        p1: {},
        p2: {},
        p3: {},
        p4: {},
      },
      pokemonInPositionMap: {
        p1: {},
        p2: {},
        p3: {},
        p4: {},
      },
      preview: { p1: [], p2: [] },
      openTeamSheets: {},
    };
    for (const line of data) {
      const [_, ...lineData] = line.split('|');
      const command = lineData[0];
      try {
        if (command in this.commandHandlers) {
          this.commandHandlers[command](lineData, ctx);
        }
      } catch (error) {
        console.warn('Failed to parse line', error);
      }
    }
    if (ctx.currActions.length) {
      console.warn('Some actions were not assigned');
    }
    return {
      turns: ctx.turns,
      result: ctx.result,
      teamSheets: this.teamSheets(ctx),
      format: ctx.format,
    };
  }

  /** Each side's open team sheet, or else its team preview */
  protected teamSheets(ctx: SSPPContext): TeamSheets | undefined {
    const sheets: TeamSheets = {};
    for (const side of ['p1', 'p2'] as const) {
      const preview = ctx.preview[side].map(({ id, member }) => ({
        id,
        member: {
          ...member,
          species: this.revealedForme(member.species, side, ctx),
        },
      }));
      const open = ctx.openTeamSheets[side];
      if (open?.length) {
        sheets[side] = {
          source: 'open-team-sheet',
          members: open.slice(0, MAX_TEAM_SHEET_MEMBERS).map((member) => ({
            ...member,
            // nicknamed sets pack their species without punctuation
            species:
              preview.find(({ id }) => id === toId(member.species))?.member
                .species ?? normalizeSpeciesName(member.species),
          })),
        };
      } else if (preview.length) {
        sheets[side] = {
          source: 'team-preview',
          members: preview
            .slice(0, MAX_TEAM_SHEET_MEMBERS)
            .map(({ member }) => member),
        };
      }
    }
    return sheets.p1 || sheets.p2 ? sheets : undefined;
  }

  /** Team preview hides some formes, as Urshifu-*: the one that switched in */
  protected revealedForme(species: string, side: SheetSide, ctx: SSPPContext) {
    if (!species.endsWith('-*')) return species;
    const base = species.slice(0, -2);
    return (
      Object.values(ctx.nicknameToPokemonMap[side]).find(
        (seen) => seen === base || seen?.startsWith(`${base}-`),
      ) ?? base
    );
  }

  protected sheetMember(set: PokemonSet): TeamSheetMember {
    const moves = set.moves
      .slice(0, MAX_TEAM_SHEET_MOVES)
      .map((move) => this.names?.move(move) ?? move);
    return {
      species: set.species,
      ...(set.item && { item: this.names?.item(set.item) ?? set.item }),
      ...(set.ability && {
        ability: this.names?.ability(set.ability) ?? set.ability,
      }),
      ...(moves.length && { moves }),
      ...(set.nature && { nature: set.nature }),
      ...(set.teraType && { teraType: set.teraType }),
      ...(set.level && { level: set.level }),
    };
  }

  /** p1 or p2, swapped when the user is p2; team sheets have no other sides */
  protected sheetSide(
    rawSide: string | undefined,
    ctx: SSPPContext,
  ): SheetSide | undefined {
    if (rawSide !== 'p1' && rawSide !== 'p2') return undefined;
    return ctx.invertSides ? this.oppositeSide(rawSide) : rawSide;
  }

  protected parseLineData<command extends BattleArgName>(
    lineData: (string | undefined)[],
  ) {
    const { args, kwArgs } = Protocol.parseBattleLine(
      ['', ...lineData].join('|'),
    ) as {
      args: Args[command];
      kwArgs: KWArgs[command];
    };
    return { args, kwArgs };
  }

  protected pushTurn(ctx: SSPPContext) {
    ctx.turns.push({
      index: ctx.currTurnIndex,
      actions: ctx.currActions,
    });
    ctx.currActions = [];
  }

  protected pushAction(
    action: Omit<ActionWithContext, 'index'>,
    ctx: SSPPContext,
  ) {
    const index = ctx.currActions.length;
    ctx.currActions.push({
      index,
      ...action,
    });
  }

  protected findLastMoveAction(ctx: SSPPContext) {
    for (let index = 0; index < ctx.currActions.length; index++) {
      if (ctx.currActions.at(-(index + 1))?.type === 'move') {
        return ctx.currActions.at(-(index + 1));
      }
    }
    return undefined;
  }

  protected parsePokemon(
    rawPokemon: PokemonIdent | '' | undefined,
    ctx: SSPPContext,
  ) {
    if (!rawPokemon) {
      return {
        player: undefined,
        pokemon: undefined,
        taggedPokemon: undefined,
        position: undefined,
      };
    }
    const {
      player: _player,
      name: nameOrNickname,
      position,
    } = Protocol.parsePokemonIdent(rawPokemon);
    let player = _player;
    if (ctx.invertSides) {
      player = this.oppositeSide(player);
    }
    const pokemon =
      ctx.nicknameToPokemonMap[player][nameOrNickname] ?? nameOrNickname;
    return { player, pokemon, taggedPokemon: `${player}:${pokemon}`, position };
  }

  protected parseFrom(from: FromArg | undefined) {
    const result: FromData = {
      inferredActionType: 'effect',
      from: undefined,
    };
    if (from) {
      const { type, name } = Protocol.parseEffect(from);
      result.from = {
        type,
        name,
        raw: from,
      };
      result.inferredActionType = this.getTypeFrom(result);
      result.from.fromName =
        result.inferredActionType === 'ability'
          ? result.from.name
          : result.from.raw;
    }
    return result;
  }

  protected registerPokemon<
    command extends
      | '|switch|'
      | '|drag|'
      | '|-formechange|'
      | '|detailschange|'
      | '|replace|'
      | '|-mega|'
      | '|-burst|',
  >(_command: command, lineData: (string | undefined)[], ctx: SSPPContext) {
    const { args } = this.parseLineData<command>(lineData);
    const [_, rawPokemon, detailsOrSpecies] = args;
    if (!rawPokemon || !detailsOrSpecies) {
      throw new CommandHandlerError(
        'pokemon or details is undefined',
        lineData,
        ctx,
      );
    }
    const { player, pokemon: nameOrNickname } = this.parsePokemon(
      rawPokemon,
      ctx,
    );
    let species = undefined;
    if (detailsOrSpecies.__brand === 'SpeciesName') {
      species = detailsOrSpecies;
    } else {
      const { speciesForme } = Protocol.parseDetails(
        nameOrNickname ?? '',
        rawPokemon,
        detailsOrSpecies,
      );
      species = speciesForme;
    }
    if (player && nameOrNickname) {
      ctx.nicknameToPokemonMap[player][nameOrNickname] = species
        ? normalizeSpeciesName(species)
        : nameOrNickname;
    } else {
      console.warn('Failed to register pokemon', lineData);
    }
  }

  protected registerFormeChange<
    command extends '|detailschange|' | '|replace|' | '|-mega|' | '|-burst|',
  >(
    _command: command,
    reason: string,
    lineData: (string | undefined)[],
    ctx: SSPPContext,
    options: { shouldIncludePlayer?: boolean } = {},
  ) {
    const { args } = this.parseLineData<command>(lineData);
    const [_, rawPokemon, detailsOrSpecies] = args;
    if (!rawPokemon) {
      throw new CommandHandlerError('pokemon is undefined', lineData, ctx);
    }
    const { player, taggedPokemon, pokemon } = this.parsePokemon(
      rawPokemon,
      ctx,
    );
    let species = undefined;
    if (detailsOrSpecies.__brand === 'SpeciesName') {
      species = detailsOrSpecies;
    } else {
      const { speciesForme } = Protocol.parseDetails(
        pokemon ?? '',
        rawPokemon,
        detailsOrSpecies,
      );
      species = speciesForme;
    }
    this.pushAction(
      {
        player: options.shouldIncludePlayer ? player : undefined,
        type: 'effect',
        name: reason,
        targets: [species ? normalizeSpeciesName(species) : species],
        user:
          (options.shouldIncludePlayer ? pokemon : taggedPokemon) ??
          ActionKeyWords.UNKNOWN,
      },
      ctx,
    );
    this.registerPokemon<command>(_command, lineData, ctx);
  }

  protected boostChange<
    command extends '|-boost|' | '|-unboost|' | '|-setboost|',
  >(
    _command: command,
    label: string,
    lineData: (string | undefined)[],
    ctx: SSPPContext,
  ) {
    const { args, kwArgs } = this.parseLineData<command>(lineData);
    const [_, rawPokemon, stat, amount] = args;
    const { from, inferredActionType: type } = this.parseFrom(kwArgs.from);
    const fromName = from?.fromName;
    const { taggedPokemon } = this.parsePokemon(rawPokemon, ctx);
    const { taggedPokemon: ofPokemon } = this.parsePokemon(kwArgs.of, ctx);
    this.pushAction(
      {
        type,
        name: fromName
          ? `${fromName} caused ${stat} ${label} ${amount} to`
          : `${stat} ${label} ${amount}`,
        targets: fromName ? [taggedPokemon ?? ActionKeyWords.UNKNOWN] : [],
        user: fromName
          ? (ofPokemon ?? '')
          : (taggedPokemon ?? ActionKeyWords.UNKNOWN),
      },
      ctx,
    );
  }

  protected volatileEffect<command extends '|-start|' | '|-end|'>(
    _command: command,
    label: string,
    lineData: (string | undefined)[],
    ctx: SSPPContext,
  ) {
    const { args, kwArgs } = this.parseLineData<command>(lineData);
    const [_, rawPokemon, rawEffect] = args;
    const { from, inferredActionType } = this.parseFrom(kwArgs.from);
    const fromName = from?.fromName;
    const { taggedPokemon } = this.parsePokemon(rawPokemon, ctx);
    const { taggedPokemon: ofPokemon } = this.parsePokemon(kwArgs.of, ctx);
    const effect = Protocol.parseEffect(rawEffect);
    if (effect.name === 'Dynamax') {
      const started = label === ActionKeyWords.STARTED;
      const gigantamax = lineData[3] === 'Gmax';
      this.pushAction(
        {
          type: 'effect',
          name: started
            ? gigantamax
              ? ActionKeyWords.GIGANTAMAX
              : ActionKeyWords.DYNAMAX
            : `dynamax ${ActionKeyWords.ENDED}`,
          targets: [],
          user: taggedPokemon ?? ActionKeyWords.UNKNOWN,
        },
        ctx,
      );
      return;
    }
    this.pushAction(
      {
        type: effect.type === 'ability' ? 'ability' : inferredActionType,
        name:
          (fromName ? `${fromName} caused ` : '') +
          `${effect.name} ${label} on`,
        targets: [taggedPokemon ?? ActionKeyWords.UNKNOWN],
        user: ofPokemon ?? '',
      },
      ctx,
    );
  }

  protected field<command extends '|-fieldstart|' | '|-fieldend|'>(
    _command: command,
    label: string,
    lineData: (string | undefined)[],
    ctx: SSPPContext,
  ) {
    const { args, kwArgs } = this.parseLineData<command>(lineData);
    const [_, condition] = args;
    const { from, inferredActionType: type } = this.parseFrom(kwArgs.from);
    const fromName = from?.fromName;
    const { taggedPokemon: ofPokemon } = this.parsePokemon(kwArgs.of, ctx);
    this.pushAction(
      {
        type,
        name: (fromName ? `${fromName} caused ` : '') + `${condition} ${label}`,
        user: ofPokemon ?? '',
        targets: [],
      },
      ctx,
    );
  }

  protected side<command extends '|-sidestart|' | '|-sideend|'>(
    _command: command,
    label: string,
    lineData: (string | undefined)[],
    ctx: SSPPContext,
  ) {
    const { args } = this.parseLineData<command>(lineData);
    const [_, rawSide, condition] = args;
    const [player, ...username] = rawSide.split(': ');
    const side = ctx.invertSides
      ? [this.oppositeSide(player as Side), ...username].join(': ')
      : rawSide;
    this.pushAction(
      {
        type: 'effect',
        name: `${condition} ${label} for ${side}`,
        user: '',
        targets: [],
      },
      ctx,
    );
  }

  /** Boosts of one Pokémon changed as a whole: inverted or cleared. */
  protected boostReset<
    command extends
      | '|-invertboost|'
      | '|-clearboost|'
      | '|-clearnegativeboost|',
  >(
    _command: command,
    label: string,
    lineData: (string | undefined)[],
    ctx: SSPPContext,
  ) {
    const { args, kwArgs } = this.parseLineData<command>(lineData);
    const [_, rawPokemon] = args;
    const { from, inferredActionType: type } = this.parseFrom(kwArgs.from);
    const { taggedPokemon } = this.parsePokemon(rawPokemon, ctx);
    this.pushAction(
      {
        type,
        name: label + this.dueTo(from?.fromName),
        targets: [],
        user: taggedPokemon ?? ActionKeyWords.UNKNOWN,
      },
      ctx,
    );
  }

  /** The first Pokémon swapped or copied boosts with the second one. */
  protected boostTransfer<command extends '|-swapboost|' | '|-copyboost|'>(
    _command: command,
    label: string,
    lineData: (string | undefined)[],
    ctx: SSPPContext,
  ) {
    const { args, kwArgs } = this.parseLineData<command>(lineData);
    const [_, rawPokemon, rawTarget, stats] = args;
    const { inferredActionType: type } = this.parseFrom(kwArgs.from);
    const { taggedPokemon } = this.parsePokemon(rawPokemon, ctx);
    const { taggedPokemon: target } = this.parsePokemon(rawTarget, ctx);
    this.pushAction(
      {
        type,
        name: label.replace('%s', stats ? `${stats} boosts` : 'boosts'),
        targets: [target ?? ActionKeyWords.UNKNOWN],
        user: taggedPokemon ?? ActionKeyWords.UNKNOWN,
      },
      ctx,
    );
  }

  protected dueTo(source: string | undefined) {
    return source ? ` due to ${source}` : '';
  }

  protected getTypeFrom(data: FromData): Action['type'] {
    return data.from?.type === 'ability' ? 'ability' : 'effect';
  }

  protected pokemonSwitch<command extends '|switch|' | '|drag|'>(
    _command: command,
    lineData: (string | undefined)[],
    ctx: SSPPContext,
  ) {
    const { args } = this.parseLineData<command>(lineData);
    const [_, rawPokemon] = args;
    const { pokemon, player, position } = this.parsePokemon(rawPokemon, ctx);
    let prevPokemon: string | undefined = undefined;
    if (player && position) {
      prevPokemon = ctx.pokemonInPositionMap[player][position];
    }
    this.pushAction(
      {
        player,
        type: 'switch',
        name: 'to',
        user: prevPokemon ?? '',
        targets: [pokemon ?? ActionKeyWords.UNKNOWN],
      },
      ctx,
    );
    if (player && position) {
      ctx.pokemonInPositionMap[player][position] = pokemon;
    }
  }

  protected oppositeSide(side: Side) {
    if (side === 'p1') return 'p2';
    if (side === 'p2') return 'p1';
    throw new CommandHandlerError(`Not implemented opposite side for ${side}`);
  }
}

export class ParseError extends Error {}

export class CommandHandlerError extends Error {
  lineData?: (string | undefined)[];
  ctx?: SSPPContext;

  constructor(
    message: string,
    lineData?: (string | undefined)[],
    ctx?: SSPPContext,
  ) {
    super(message);
    this.lineData = lineData;
    this.ctx = ctx;
  }
}

export default class BattleParserFactory {
  protected static parsers: Record<
    ParserType,
    (names?: SetNames) => BattleParser<string[] | string>
  > = {
    'showdown-sim-protocol': (names) => new ShowdownSimProtocolParser(names),
  };

  /** With `names`, team sheets get canonical move, item and ability names */
  static getParser(parserType: ParserType, names?: SetNames) {
    return BattleParserFactory.parsers[parserType](names);
  }
}
