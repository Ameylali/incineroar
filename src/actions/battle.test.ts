import {
  MAX_ACTION_TEXT_LENGTH,
  MAX_ACTIONS_PER_TURN,
  MAX_TURNS_PER_BATTLE,
} from '../constants/training-limits';
import { validateCreateBattleData } from './battle';

jest.mock('../db/DBConnection', () => ({ __esModule: true, default: {} }));
jest.mock('../db/models/user', () => ({ __esModule: true, default: class {} }));

const turnsOf = (count: number, actionsPerTurn = 1, text = 'Protect') =>
  Array.from({ length: count }, (_, index) => ({
    index,
    actions: Array.from({ length: actionsPerTurn }, (_, actionIndex) => ({
      index: actionIndex,
      type: 'move',
      name: text,
      user: text,
      targets: [],
    })),
  }));

const battleWith = (turns: ReturnType<typeof turnsOf>) => ({
  name: 'Battle',
  notes: '',
  turns,
});

describe('battle size limits', () => {
  it.each([
    ['turns', turnsOf(MAX_TURNS_PER_BATTLE)],
    ['actions in a turn', turnsOf(1, MAX_ACTIONS_PER_TURN)],
    [
      'characters in an action',
      turnsOf(1, 1, 'x'.repeat(MAX_ACTION_TEXT_LENGTH)),
    ],
  ])('accepts the maximum number of %s', (_label, turns) => {
    expect(validateCreateBattleData(battleWith(turns)).success).toBe(true);
  });

  it.each([
    ['turns', turnsOf(MAX_TURNS_PER_BATTLE + 1)],
    ['actions in a turn', turnsOf(1, MAX_ACTIONS_PER_TURN + 1)],
    [
      'characters in an action',
      turnsOf(1, 1, 'x'.repeat(MAX_ACTION_TEXT_LENGTH + 1)),
    ],
  ])('rejects too many %s', (_label, turns) => {
    expect(validateCreateBattleData(battleWith(turns)).success).toBe(false);
  });
});
