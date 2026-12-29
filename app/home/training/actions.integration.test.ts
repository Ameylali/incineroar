import { encode } from '@razr/formdata';
import { cookies } from 'next/headers';

import {
  MAX_BATTLES_PER_IMPORT,
  MAX_TURNS_PER_BATTLE,
} from '@/src/constants/training-limits';
import UserRepository from '@/src/db/models/user';
import { cookieStoreFor, setupJwtKeys } from '@/src/test-utils/auth';
import { setupTestDatabase } from '@/src/test-utils/database';

import {
  createBattle,
  createTraining,
  editBattle,
  editTraining,
  importBattles,
} from './actions';

jest.mock('next/headers', () => ({ cookies: jest.fn() }));

const initialState = { success: false, data: {} as never };

setupTestDatabase();
setupJwtKeys();

describe('battle form size limits', () => {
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

describe('editing your own battle', () => {
  let trainingId: string;
  let battleId: string;

  beforeAll(async () => {
    const users = new UserRepository();
    const { id } = await users.create({
      username: 'editor',
      password: 'a-test-password',
    });
    trainingId = (await users.getTrainings(id))[0].id;
    battleId = (
      await users.addNewBattle(id, trainingId, {
        name: 'Game 1',
        notes: '',
        turns: [],
      })
    ).id;
    jest
      .mocked(cookies)
      .mockResolvedValue(
        await cookieStoreFor({ id, username: 'editor', role: 'user' }),
      );
  });

  it('accepts everything the API accepts', async () => {
    const result = await editBattle(
      initialState,
      encode({
        id: battleId,
        trainingId,
        name: 'n'.repeat(100),
        notes: 'x'.repeat(5000),
        turns: [
          {
            index: 0,
            actions: [
              {
                index: 0,
                type: 'move',
                player: 'p3',
                name: 'Protect',
                user: 'Incineroar',
                targets: [],
              },
            ],
          },
        ],
      }),
    );

    expect(result).toEqual({ success: true });
  });
});

describe("another user's trainings and teams", () => {
  let ownerId: string;
  let teamId: string;
  let trainingId: string;
  let battleId: string;
  let ownTrainingId: string;

  const form = (fields: Record<string, string>) => {
    const formData = new FormData();
    Object.entries(fields).forEach(([key, value]) => formData.set(key, value));
    return formData;
  };

  beforeAll(async () => {
    const users = new UserRepository();
    const password = 'a-test-password';
    ({ id: ownerId } = await users.create({ username: 'owner', password }));
    const { id } = await users.create({ username: 'intruder', password });
    teamId = (
      await users.addNewTeam(ownerId, {
        name: 'Sun',
        season: 2025,
        format: 'Regulation I',
        description: '',
        tags: [],
        data: 'Incineroar @ Safety Goggles\nAbility: Intimidate\n- Fake Out',
      })
    ).id;
    trainingId = (
      await users.addNewTraining(ownerId, { name: 'Prep', description: '' })
    ).id;
    battleId = (
      await users.addNewBattle(ownerId, trainingId, {
        name: 'Game 1',
        notes: '',
        turns: [],
      })
    ).id;
    ownTrainingId = (await users.getTrainings(id))[0].id;
    jest
      .mocked(cookies)
      .mockResolvedValue(
        await cookieStoreFor({ id, username: 'intruder', role: 'user' }),
      );
  });

  it("can't be edited or linked", async () => {
    expect(
      await editTraining(
        initialState,
        form({ id: trainingId, name: 'Taken over', description: '' }),
      ),
    ).toMatchObject({ success: false, error: 'Training not found' });
    expect(
      await editTraining(
        initialState,
        form({ id: ownTrainingId, name: 'Mine', description: '', teamId }),
      ),
    ).toMatchObject({ success: false, error: 'Team not found' });
    expect(
      await createTraining(
        initialState,
        form({ name: 'Linked', description: '', teamId }),
      ),
    ).toMatchObject({ success: false, error: 'Team not found' });
    await expect(
      new UserRepository().getTrainingById(ownerId, trainingId),
    ).resolves.toMatchObject({ name: 'Prep' });
  });

  it("can't have battles added, imported or edited", async () => {
    const edit = (ids: { trainingId: string; id: string }) =>
      editBattle(
        initialState,
        encode({ ...ids, name: 'Taken over', notes: '', turns: [] }),
      );

    expect(await edit({ trainingId, id: battleId })).toMatchObject({
      error: 'Training not found',
    });
    expect(
      await edit({ trainingId: ownTrainingId, id: battleId }),
    ).toMatchObject({ error: 'Battle not found' });
    expect(await createBattle(trainingId)).toMatchObject({ battle: null });
    expect(
      await importBattles(
        initialState,
        encode({
          trainingId,
          source: 'showdown-sim-protocol',
          battles: [{ name: 'Injected', data: '|turn|1' }],
        }),
      ),
    ).toMatchObject({ error: 'Training not found' });
    await expect(
      new UserRepository().getTrainingById(ownerId, trainingId),
    ).resolves.toMatchObject({ battles: [{ name: 'Game 1' }] });
  });
});
