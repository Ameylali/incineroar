import { encode } from '@razr/formdata';
import mongoose from 'mongoose';
import { cookies } from 'next/headers';

import {
  MAX_BATTLE_LOG_LENGTH,
  MAX_BATTLE_NOTES_LENGTH,
  MAX_BATTLES_PER_IMPORT,
  MAX_TURNS_PER_BATTLE,
} from '@/src/constants/training-limits';
import TrainingRepository from '@/src/db/models/training';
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

  it.each([
    ['data', { data: 'x'.repeat(MAX_BATTLE_LOG_LENGTH + 1) }],
    [
      'notes',
      { data: '|turn|1', notes: 'x'.repeat(MAX_BATTLE_NOTES_LENGTH + 1) },
    ],
  ])(
    'rejects an imported battle whose %s is too long',
    async (property, battle) => {
      const result = await importBattles(
        initialState,
        encode({
          trainingId: 'training',
          source: 'showdown-sim-protocol',
          battles: [{ name: 'Battle', ...battle }],
        }),
      );

      expect(result).toMatchObject({
        success: false,
        errors: {
          battles: {
            items: [
              { properties: { [property]: { errors: [expect.any(String)] } } },
            ],
          },
        },
      });
    },
  );
});

describe('editing your own battle', () => {
  let userId: string;
  let trainingId: string;
  let battleId: string;

  const addTeam = async (name: string) =>
    (
      await new UserRepository().addNewTeam(userId, {
        name,
        season: 2025,
        format: 'Regulation I',
        description: '',
        tags: [],
        data: 'Incineroar @ Safety Goggles\nAbility: Intimidate\n- Fake Out',
      })
    ).id;
  const newVersion = (teamId: string) =>
    new UserRepository().updateTeam(userId, teamId, {
      data: `Pelipper @ Damp Rock\nAbility: Drizzle\n- Hurricane\n- ${teamId}`,
    });
  const edit = (fields: { teamId?: string; teamVersion?: number }) =>
    editBattle(
      initialState,
      encode({
        id: battleId,
        trainingId,
        name: 'Game 1',
        notes: '',
        turns: [],
        ...fields,
      }),
    );
  const savedBattle = () =>
    new UserRepository().getBattleById(userId, trainingId, battleId);

  beforeAll(async () => {
    const users = new UserRepository();
    const { id } = await users.create({
      username: 'editor',
      password: 'a-test-password',
    });
    userId = id;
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

  it('links one of your teams to the battle, or none', async () => {
    const teamId = await addTeam('Sun');

    expect(await edit({ teamId })).toEqual({ success: true });
    expect(await savedBattle()).toMatchObject({
      team: { id: teamId, name: 'Sun' },
    });

    expect(await edit({})).toEqual({ success: true });
    expect(await savedBattle()).toMatchObject({ team: null });
  });

  it('records the team version the battle was played with', async () => {
    const teamId = await addTeam('Rain');
    await newVersion(teamId);

    expect(await edit({ teamId, teamVersion: 1 })).toEqual({ success: true });
    expect(await savedBattle()).toMatchObject({
      team: { id: teamId },
      teamVersion: 1,
    });

    expect(await edit({ teamId, teamVersion: 3 })).toMatchObject({
      success: false,
      error: 'Team version not found',
    });
    expect(await savedBattle()).toMatchObject({ teamVersion: 1 });
  });

  it("keeps the battle's team version, unless it moves to another team", async () => {
    const sun = await addTeam('Sun');
    const rain = await addTeam('Rain');
    await newVersion(rain);
    await edit({ teamId: sun, teamVersion: 1 });
    await newVersion(sun);

    expect(await edit({ teamId: sun })).toEqual({ success: true });
    expect(await savedBattle()).toMatchObject({ teamVersion: 1 });

    expect(await edit({ teamId: rain })).toEqual({ success: true });
    expect(await savedBattle()).toMatchObject({
      team: { id: rain },
      teamVersion: 2,
    });
  });
});

describe('editing your own training', () => {
  it('links one of your teams to the training', async () => {
    const users = new UserRepository();
    const { id: userId } = await users.create({
      username: 'coach',
      password: 'a-test-password',
    });
    const { id: teamId } = await users.addNewTeam(userId, {
      name: 'Sand',
      season: 2025,
      format: 'Regulation I',
      description: '',
      tags: [],
      data: 'Tyranitar @ Smooth Rock\nAbility: Sand Stream\n- Rock Slide',
    });
    const [{ id: trainingId }] = await users.getTrainings(userId);
    jest
      .mocked(cookies)
      .mockResolvedValue(
        await cookieStoreFor({ id: userId, username: 'coach', role: 'user' }),
      );
    const formData = new FormData();
    formData.set('id', trainingId);
    formData.set('name', 'Sand practice');
    formData.set('description', 'Ladder');
    formData.set('teamId', teamId);

    expect(await editTraining(initialState, formData)).toEqual({
      success: true,
    });
    expect(await users.getTrainingById(userId, trainingId)).toMatchObject({
      name: 'Sand practice',
      description: 'Ladder',
      team: { id: teamId, name: 'Sand' },
    });
  });
});

describe('importing battles', () => {
  let userId: string;
  let trainingId: string;

  const importing = (logs: string[]) =>
    importBattles(
      initialState,
      encode({
        trainingId,
        source: 'showdown-sim-protocol',
        battles: logs.map((data, index) => ({ name: `Replay ${index}`, data })),
      }),
    );
  const savedBattles = async () => {
    const users = new UserRepository();
    const { battles } = await users.getTrainingById(userId, trainingId);
    return battles.map(({ name }) => name);
  };

  beforeEach(async () => {
    const users = new UserRepository();
    const username = `importer${Date.now()}`;
    ({ id: userId } = await users.create({
      username,
      password: 'a-test-password',
    }));
    trainingId = (await users.getTrainings(userId))[0].id;
    jest
      .mocked(cookies)
      .mockResolvedValue(
        await cookieStoreFor({ id: userId, username, role: 'user' }),
      );
  });

  afterEach(() => jest.restoreAllMocks());

  it('saves every battle, in order', async () => {
    expect(await importing(['|turn|1', '|turn|1'])).toMatchObject({
      success: true,
    });
    expect(await savedBattles()).toEqual(['Replay 0', 'Replay 1']);
  });

  it('keeps the notes sent with a battle', async () => {
    const notes =
      '[Showdown replay](https://replay.pokemonshowdown.com/gen9vgc2025regi-1)';

    const result = await importBattles(
      initialState,
      encode({
        trainingId,
        source: 'showdown-sim-protocol',
        battles: [
          { name: 'Linked', data: '|turn|1', notes },
          { name: 'Uploaded', data: '|turn|1' },
        ],
      }),
    );

    expect(result).toMatchObject({ success: true });
    const { battles } = await new UserRepository().getTrainingById(
      userId,
      trainingId,
    );
    expect(battles.map(({ name, notes }) => ({ name, notes }))).toEqual([
      { name: 'Linked', notes },
      { name: 'Uploaded', notes: '' },
    ]);
  });

  it('keeps the team sheets, in canonical names, when the battle is edited', async () => {
    const log = [
      '|poke|p1|Rotom-Wash, L50|',
      '|poke|p2|Aegislash, L50, F|',
      '|showteam|p1|Rotom-Wash||SitrusBerry|Levitate|WillOWisp,Thunderbolt,HydroPump,VoltSwitch|Bold|||||50|',
      '|turn|1',
    ].join('\r\n');
    const teamSheets = {
      p1: {
        source: 'open-team-sheet',
        members: [
          {
            species: 'rotom-wash',
            item: 'Sitrus Berry',
            ability: 'Levitate',
            moves: ['Will-O-Wisp', 'Thunderbolt', 'Hydro Pump', 'Volt Switch'],
            nature: 'Bold',
            level: 50,
          },
        ],
      },
      p2: {
        source: 'team-preview',
        members: [{ species: 'aegislash', level: 50 }],
      },
    };
    const users = new UserRepository();

    expect(await importing([log])).toMatchObject({ success: true });
    const [{ id: battleId }] = (await users.getTrainingById(userId, trainingId))
      .battles;
    expect(
      (await users.getBattleById(userId, trainingId, battleId)).teamSheets,
    ).toEqual(teamSheets);

    expect(
      await editBattle(
        initialState,
        encode({
          id: battleId,
          trainingId,
          name: 'Edited',
          notes: '',
          turns: [],
        }),
      ),
    ).toEqual({ success: true });
    expect(
      await users.getBattleById(userId, trainingId, battleId),
    ).toMatchObject({ name: 'Edited', teamSheets });
  });

  it('saves none of them when one is invalid', async () => {
    const count = await mongoose.models.Battle.countDocuments();

    // the second battle ends up with a turn number that is not a number
    expect(
      await importing(['|turn|1', '|turn|x\r\n|win|someone']),
    ).toMatchObject({ success: false });

    expect(await savedBattles()).toEqual([]);
    expect(await mongoose.models.Battle.countDocuments()).toBe(count);
  });

  it('saves none of them when they exceed the limit together', async () => {
    jest.replaceProperty(TrainingRepository, 'BATTLES_PER_TRAININGS_LIMIT', 1);

    expect(await importing(['|turn|1', '|turn|1'])).toMatchObject({
      success: false,
      error: 'Can not create, exceeded limit of 1',
    });

    expect(await savedBattles()).toEqual([]);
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
