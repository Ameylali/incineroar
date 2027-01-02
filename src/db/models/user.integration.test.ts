import mongoose from 'mongoose';

import { setupTestDatabase } from '@/src/test-utils/database';
import { Battle, CreateTeamData } from '@/src/types/api';

import { TeamNotFoundError } from './team';
import { BattleNotFoundError, TrainingNotFoundError } from './training';
import UserRepository, {
  IncorrectPasswordError,
  UserAlreadyExistsError,
} from './user';

const password = 'a-test-password';

const team: CreateTeamData = {
  name: 'Sun',
  season: 2025,
  format: 'Regulation I',
  description: '',
  tags: [],
  data: 'Incineroar @ Safety Goggles\nAbility: Intimidate\n- Fake Out',
};

describe('UserRepository', () => {
  setupTestDatabase();

  const signUp = (username: string) =>
    new UserRepository().create({ username, password });

  it('creates an account with a default training that can sign in', async () => {
    const { id } = await signUp('Ash');
    const users = new UserRepository();

    expect(await users.exists({ username: 'Ash', password })).toMatchObject({
      account: { id, username: 'Ash', role: 'user' },
    });
    expect(
      await users.exists({ username: 'Ash', password: 'wrong' }),
    ).toBeUndefined();
    expect(await users.getTrainings(id)).toMatchObject([
      { name: 'Quick battles', isDefault: true },
    ]);
  });

  it('rejects a username that is already taken, without keeping the password', async () => {
    await signUp('Serena');

    const error = await signUp('serena').catch((e: unknown) => e);

    expect(error).toBeInstanceOf(UserAlreadyExistsError);
    // errors are logged with all their properties
    expect(JSON.stringify(error)).not.toContain(password);
  });

  it('matches usernames exactly, ignoring case', async () => {
    const { id } = await signUp('Dawnstar');
    const users = new UserRepository();

    expect(await users.exists({ username: 'Dawn', password })).toBeUndefined();
    expect(
      await users.exists({ username: 'dawnstar', password }),
    ).toMatchObject({ account: { id, username: 'Dawnstar', role: 'user' } });
    await expect(signUp('Dawn')).resolves.toMatchObject({ username: 'Dawn' });
  });

  it('changes the password only when the current one matches', async () => {
    const { id } = await signUp('Hilda');
    const users = new UserRepository();

    const error = await users
      .changePassword(id, { currentPassword: 'wrong', newPassword: 'leaked' })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(IncorrectPasswordError);
    expect(JSON.stringify(error)).not.toContain('leaked');
    const before = await users.exists({ username: 'Hilda', password });
    expect(before).toMatchObject({ account: { id, username: 'Hilda' } });

    const stamp = await users.changePassword(id, {
      currentPassword: password,
      newPassword: 'a-new-password',
    });
    expect(stamp).not.toBe(before?.stamp);
    expect(await users.exists({ username: 'Hilda', password })).toBeUndefined();
    expect(
      await users.exists({ username: 'Hilda', password: 'a-new-password' }),
    ).toEqual({ account: before?.account, stamp });
    expect(await users.findSession(id)).toEqual({
      account: before?.account,
      stamp,
    });
  });

  it('deletes everything an account owns along with it', async () => {
    const users = new UserRepository();
    const addData = async (username: string) => {
      const { id } = await signUp(username);
      const { id: teamId } = await users.addNewTeam(id, team);
      const trainings = await users.getTrainings(id);
      const { id: battleId } = await users.addNewBattle(id, trainings[0].id, {
        name: 'Game 1',
        notes: '',
        turns: [],
      });
      return {
        id,
        documents: {
          Team: teamId,
          Training: trainings[0].id,
          Battle: battleId,
        },
      };
    };
    const countDocuments = async (documents: Record<string, string>) => {
      let count = 0;
      for (const [model, _id] of Object.entries(documents)) {
        count += await mongoose.models[model].countDocuments({ _id });
      }
      return count;
    };
    const leaving = await addData('Gary');
    const staying = await addData('Tracey');

    await users.deleteById(leaving.id);

    expect(await countDocuments(leaving.documents)).toBe(0);
    expect(await countDocuments(staying.documents)).toBe(3);
  });

  it('reads one training with its battles and teams, as listing does', async () => {
    const users = new UserRepository();
    const { id } = await signUp('May');
    const { id: teamId } = await users.addNewTeam(id, team);
    const training = await users.addNewTraining(id, {
      name: 'Ladder',
      description: '',
      team: await users.getTeamById(id, teamId),
    });
    const battle = await users.addNewBattle(id, training.id, {
      name: 'Game 1',
      notes: '',
      turns: [],
    });

    const [, listed] = await users.getTrainings(id);
    expect(listed).toMatchObject({
      team: { name: 'Sun' },
      battles: [{ name: 'Game 1', team: { name: 'Sun' } }],
    });
    expect(await users.getTrainingById(id, training.id)).toEqual(listed);
    expect(await users.getBattleById(id, training.id, battle.id)).toEqual(
      listed.battles[0],
    );
    expect(battle).toEqual(listed.battles[0]);
  });

  it('discards what it created when it cannot be linked to its owner', async () => {
    const users = new UserRepository();
    const { id } = await signUp('Flint');
    const [training] = await users.getTrainings(id);
    const countDocuments = () =>
      Promise.all(
        ['Team', 'Training', 'Battle'].map((model) =>
          mongoose.models[model].countDocuments(),
        ),
      );
    const before = await countDocuments();
    for (const model of ['User', 'Training']) {
      jest
        .spyOn(mongoose.models[model], 'findByIdAndUpdate')
        .mockRejectedValue(new Error('Connection lost'));
    }

    await expect(users.addNewTeam(id, team)).rejects.toThrow('Connection lost');
    await expect(
      users.addNewTraining(id, { name: 'Prep', description: '' }),
    ).rejects.toThrow('Connection lost');
    await expect(
      users.addNewBattle(id, training.id, {
        name: 'Game 1',
        notes: '',
        turns: [],
      }),
    ).rejects.toThrow('Connection lost');

    jest.restoreAllMocks();
    expect(await countDocuments()).toEqual(before);
  });

  it('does not keep an account that could not be set up', async () => {
    const users = new UserRepository();
    jest
      .spyOn(mongoose.models.Training, 'create')
      .mockRejectedValueOnce(new Error('Connection lost'));

    await expect(signUp('Volkner')).rejects.toThrow('Connection lost');

    expect(await users.isUsernameTaken('Volkner')).toBe(false);
    jest.restoreAllMocks();
  });

  it("does not read another account's trainings or battles", async () => {
    const users = new UserRepository();
    const owner = await signUp('Max');
    const other = await signUp('Joy');
    const [training] = await users.getTrainings(owner.id);
    const battle = await users.addNewBattle(owner.id, training.id, {
      name: 'Game 1',
      notes: '',
      turns: [],
    });
    const [otherTraining] = await users.getTrainings(other.id);

    await expect(
      users.getTrainingById(other.id, training.id),
    ).rejects.toBeInstanceOf(TrainingNotFoundError);
    await expect(
      users.getTrainingById(other.id, 'not-an-id'),
    ).rejects.toBeInstanceOf(TrainingNotFoundError);
    await expect(
      users.getBattleById(other.id, training.id, battle.id),
    ).rejects.toBeInstanceOf(TrainingNotFoundError);
    await expect(
      users.getBattleById(other.id, otherTraining.id, battle.id),
    ).rejects.toBeInstanceOf(BattleNotFoundError);
  });

  it('saves every field of a team, the paste included', async () => {
    const users = new UserRepository();
    const { id } = await signUp('Erika');
    const { id: teamId } = await users.addNewTeam(id, team);
    const changes: CreateTeamData = {
      name: 'Rain',
      season: 2026,
      format: 'Regulation J',
      description: 'Swift Swim',
      tags: ['rain'],
      data: 'Pelipper @ Damp Rock\nAbility: Drizzle\n- Hurricane',
    };

    expect(await users.updateTeam(id, teamId, changes)).toMatchObject(changes);
    expect(await users.getTeamById(id, teamId)).toMatchObject(changes);
  });

  it('returns a training and a battle as they are after an edit', async () => {
    const users = new UserRepository();
    const { id } = await signUp('Clemont');
    const { id: teamId } = await users.addNewTeam(id, team);
    const training = await users.addNewTraining(id, {
      name: 'Ladder',
      description: '',
      team: await users.getTeamById(id, teamId),
    });
    const battle = await users.addNewBattle(id, training.id, {
      name: 'Game 1',
      notes: '',
      turns: [],
    });

    expect(
      await users.updateTraining(id, training.id, {
        name: 'Cup',
        description: 'Top cut',
      }),
    ).toMatchObject({ id: training.id, name: 'Cup', description: 'Top cut' });
    expect(
      await users.updateBattle(id, training.id, battle.id, {
        name: 'Game 2',
        notes: 'Lost to Trick Room',
      }),
    ).toMatchObject({
      id: battle.id,
      name: 'Game 2',
      notes: 'Lost to Trick Room',
    });
    // edits that leave the team out keep it
    expect(await users.getTrainingById(id, training.id)).toMatchObject({
      team: { id: teamId },
      battles: [{ team: { id: teamId } }],
    });
  });

  it('gives new battles the team, season and format of their training', async () => {
    const users = new UserRepository();
    const { id } = await signUp('Sabrina');
    const { id: teamId } = await users.addNewTeam(id, team);
    const training = await users.addNewTraining(id, {
      name: 'Ladder',
      description: '',
      season: 2025,
      format: 'Regulation I',
      team: await users.getTeamById(id, teamId),
    });

    const [battle, imported] = await users.addNewBattles(id, training.id, [
      { name: 'Game 1', notes: '', turns: [] },
      {
        name: 'Game 2',
        notes: '',
        turns: [],
        format: '[Gen 9] VGC 2025 Reg I (Bo3)',
      },
    ]);

    expect(battle).toMatchObject({
      season: 2025,
      format: 'Regulation I',
      team: { id: teamId, name: 'Sun' },
    });
    expect(imported).toMatchObject({ format: 'Regulation I' });
  });

  it("keeps the format of a battle's log when its training has none", async () => {
    const users = new UserRepository();
    const { id } = await signUp('Janine');
    const training = await users.addNewTraining(id, {
      name: 'Ladder',
      description: '',
    });

    const [battle] = await users.addNewBattles(id, training.id, [
      {
        name: 'Game 1',
        notes: '',
        turns: [],
        format: '[Gen 9 Champions] VGC 2026 Reg M-A',
      },
    ]);

    expect(battle).toMatchObject({
      format: '[Gen 9 Champions] VGC 2026 Reg M-A',
    });
  });

  it('records the current version of the training team on new battles', async () => {
    const users = new UserRepository();
    const { id } = await signUp('Koga');
    const { id: teamId } = await users.addNewTeam(id, team);
    // as a team saved before team versions
    await mongoose.connection
      .collection('teams')
      .updateOne(
        { _id: new mongoose.Types.ObjectId(teamId) },
        { $unset: { version: '' } },
      );
    const training = await users.addNewTraining(id, {
      name: 'Ladder',
      description: '',
      team: await users.getTeamById(id, teamId),
    });
    const addBattle = async () =>
      (
        await users.addNewBattles(id, training.id, [
          { name: 'Game', notes: '', turns: [] },
        ])
      )[0];

    expect(await addBattle()).toMatchObject({
      team: { id: teamId },
      teamVersion: 1,
    });

    await users.updateTeam(id, teamId, {
      data: 'Pelipper @ Damp Rock\nAbility: Drizzle\n- Hurricane',
    });

    expect(await addBattle()).toMatchObject({
      team: { id: teamId },
      teamVersion: 2,
    });
  });

  it('reports the record of each version of a team in your battles', async () => {
    const users = new UserRepository();
    const { id } = await signUp('Blaine');
    const { id: teamId } = await users.addNewTeam(id, team);
    const { id: otherTeamId } = await users.addNewTeam(id, {
      ...team,
      name: 'Rain',
    });
    const trainingWith = async (linkedTeamId: string) =>
      (
        await users.addNewTraining(id, {
          name: 'Ladder',
          description: '',
          team: await users.getTeamById(id, linkedTeamId),
        })
      ).id;
    const play = (trainingId: string, ...results: Battle['result'][]) =>
      users.addNewBattles(
        id,
        trainingId,
        results.map((result) => ({
          name: 'Game',
          notes: '',
          turns: [],
          result,
        })),
      );
    const trainingId = await trainingWith(teamId);

    const [legacy] = await play(trainingId, 'win', 'loose');
    // as a battle saved before team versions
    await mongoose.connection
      .collection('battles')
      .updateOne(
        { _id: new mongoose.Types.ObjectId(legacy.id) },
        { $unset: { teamVersion: '' } },
      );
    const rain = 'Pelipper @ Damp Rock\nAbility: Drizzle\n- Hurricane';
    await users.updateTeam(id, teamId, { data: rain });
    await play(trainingId, 'win', 'tie', undefined);
    await play(await trainingWith(teamId), 'loose');
    await play(await trainingWith(otherTeamId), 'win');

    const { versions, results } = await users.getTeamVersions(id, teamId);

    expect(versions.map(({ version, data }) => ({ version, data }))).toEqual([
      { version: 1, data: team.data },
      { version: 2, data: rain },
    ]);
    expect(results).toEqual([
      { version: 1, battles: 2, wins: 1, losses: 1, ties: 0 },
      { version: 2, battles: 4, wins: 1, losses: 1, ties: 1 },
    ]);
  });

  it("doesn't report on another user's team", async () => {
    const users = new UserRepository();
    const owner = await signUp('Lance');
    const other = await signUp('Bruno');
    const { id: teamId } = await users.addNewTeam(owner.id, team);

    await expect(
      users.getTeamVersions(other.id, teamId),
    ).rejects.toBeInstanceOf(TeamNotFoundError);
  });

  it('only lets the owner delete a team', async () => {
    const users = new UserRepository();
    const owner = await signUp('Misty');
    const other = await signUp('Brock');
    const { id: teamId } = await users.addNewTeam(owner.id, team);

    await expect(users.deleteTeam(other.id, teamId)).rejects.toBeInstanceOf(
      TeamNotFoundError,
    );
    expect(await users.getTeamById(owner.id, teamId)).toMatchObject({
      name: 'Sun',
    });

    await users.deleteTeam(owner.id, teamId);
    await expect(users.getTeamById(owner.id, teamId)).rejects.toBeInstanceOf(
      TeamNotFoundError,
    );
  });
});
