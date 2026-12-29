import { encode } from '@razr/formdata';

import {
  MAX_BATTLES_PER_IMPORT,
  MAX_TURNS_PER_BATTLE,
} from '@/src/constants/training-limits';
import { setupTestDatabase } from '@/src/test-utils/database';

import { editBattle, importBattles } from './actions';

const initialState = { success: false, data: {} as never };

describe('battle form size limits', () => {
  setupTestDatabase();

  it('rejects an edit with too many turns', async () => {
    const turns = Array.from(
      { length: MAX_TURNS_PER_BATTLE + 1 },
      (_, index) => ({ index, actions: [] }),
    );

    const result = await editBattle(
      initialState,
      encode({
        id: 'battle',
        trainingId: 'training',
        name: 'Battle',
        notes: '',
        turns,
      }),
    );

    expect(result).toMatchObject({
      success: false,
      errors: { turns: { errors: [expect.any(String)] } },
    });
  });

  it('rejects an import with too many battles', async () => {
    const battles = Array.from(
      { length: MAX_BATTLES_PER_IMPORT + 1 },
      (_, index) => ({ name: `Battle ${index}`, data: '|turn|1' }),
    );

    const result = await importBattles(
      initialState,
      encode({
        trainingId: 'training',
        source: 'showdown-sim-protocol',
        battles,
      }),
    );

    expect(result).toMatchObject({
      success: false,
      errors: { battles: { errors: [expect.any(String)] } },
    });
  });
});
