import mongoose from 'mongoose';

import { setupTestDatabase } from '@/src/test-utils/database';
import { CreateTeamData } from '@/src/types/api';

import TeamRepository, { TeamNotFoundError } from './team';
import UserRepository from './user';

const SUN = 'Torkoal @ Charcoal\nAbility: Drought\n- Eruption';
const RAIN = 'Pelipper @ Damp Rock\nAbility: Drizzle\n- Hurricane';
const SAND = 'Tyranitar @ Choice Band\nAbility: Sand Stream\n- Rock Slide';

const team: CreateTeamData = {
  name: 'Weather',
  season: 2026,
  format: 'Regulation J',
  description: '',
  tags: [],
  data: SUN,
};

const versionsOf = async (id: string) =>
  (await new TeamRepository().getVersions(id)).map(({ version, data }) => ({
    version,
    data,
  }));

describe('team versions', () => {
  setupTestDatabase();

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('keeps the saved paste as an earlier version when the paste changes', async () => {
    const teams = new TeamRepository();
    const created = await teams.create(team);
    expect(created).toMatchObject({ version: 1 });
    expect(created.versionCreatedAt).toBeUndefined();

    const updated = await teams.updateById(created.id, { data: RAIN });

    expect(updated).toMatchObject({ version: 2, data: RAIN });
    expect(Date.parse(updated.versionCreatedAt!)).not.toBeNaN();
    expect(await teams.getVersions(created.id)).toEqual([
      { version: 1, data: SUN, createdAt: created.createdAt },
      { version: 2, data: RAIN, createdAt: updated.versionCreatedAt },
    ]);
  });

  it('keeps the version when only the details or the spacing change', async () => {
    const teams = new TeamRepository();
    const { id } = await teams.create(team);

    await teams.updateById(id, { name: 'Sun', tags: ['sun'] });
    const respaced = `\n${SUN.replaceAll('\n', '  \r\n')}\n\n`;
    const updated = await teams.updateById(id, { data: respaced });

    expect(updated).toMatchObject({ version: 1, name: 'Sun', data: respaced });
    expect(await versionsOf(id)).toEqual([{ version: 1, data: respaced }]);
  });

  it('replaces the paste in place when asked not to keep a version', async () => {
    const teams = new TeamRepository();
    const { id } = await teams.create(team);

    const updated = await teams.updateById(
      id,
      { data: RAIN },
      { newVersion: false },
    );

    expect(updated).toMatchObject({ version: 1, data: RAIN });
    expect(await versionsOf(id)).toEqual([{ version: 1, data: RAIN }]);
  });

  it('reads a team saved before versions as version 1, without rewriting it', async () => {
    const collection = mongoose.connection.collection('teams');
    const createdAt = new Date('2025-01-01T00:00:00.000Z');
    const { insertedId } = await collection.insertOne({
      ...team,
      createdAt,
      updatedAt: createdAt,
    });
    const id = insertedId.toString();
    const teams = new TeamRepository();

    expect(await teams.getById(id)).toMatchObject({ version: 1, data: SUN });
    expect(await collection.findOne({ _id: insertedId })).not.toHaveProperty(
      'version',
    );

    expect(await teams.updateById(id, { data: RAIN })).toMatchObject({
      version: 2,
    });
    expect((await teams.getVersions(id))[0]).toEqual({
      version: 1,
      data: SUN,
      createdAt: createdAt.toISOString(),
    });
  });

  it('never loads the earlier versions with the team', async () => {
    const users = new UserRepository();
    const { id: userId } = await users.create({
      username: 'Ash',
      password: 'a-test-password',
    });
    const { id } = await users.addNewTeam(userId, team);
    await users.updateTeam(userId, id, { data: RAIN });

    // what the API and server actions send
    const serialized = <T>(value: T) => JSON.parse(JSON.stringify(value)) as T;
    expect(await new TeamRepository().getById(id)).not.toHaveProperty(
      'versions',
    );
    expect(serialized(await users.getTeamById(userId, id))).not.toHaveProperty(
      'versions',
    );
    const { teams } = serialized(await users.getById(userId));
    expect(teams[0]).toMatchObject({ version: 2 });
    expect(teams[0]).not.toHaveProperty('versions');
  });

  it('keeps only the most recent earlier versions', async () => {
    jest.replaceProperty(TeamRepository, 'VERSIONS_LIMIT', 2);
    const teams = new TeamRepository();
    const { id } = await teams.create(team);

    for (const data of [RAIN, SAND, SUN, RAIN]) {
      await teams.updateById(id, { data });
    }

    expect(await versionsOf(id)).toEqual([
      { version: 3, data: SAND },
      { version: 4, data: SUN },
      { version: 5, data: RAIN },
    ]);
  });

  it('keeps every version when two saves race', async () => {
    const teams = new TeamRepository();
    const { id } = await teams.create(team);

    await Promise.all([
      teams.updateById(id, { data: RAIN }),
      teams.updateById(id, { data: SAND }),
    ]);

    const versions = await versionsOf(id);
    expect(versions.map(({ version }) => version)).toEqual([1, 2, 3]);
    expect(versions.map(({ data }) => data).sort()).toEqual(
      [SUN, RAIN, SAND].sort(),
    );
  });

  it('gives up when the team keeps changing while it is saved', async () => {
    const teams = new TeamRepository();
    const { id } = await teams.create(team);
    jest
      .spyOn(mongoose.models.Team, 'findOneAndUpdate')
      .mockResolvedValue(null as never);

    await expect(teams.updateById(id, { data: RAIN })).rejects.toThrow(
      `Team ${id} kept changing while it was being saved`,
    );
    expect(await teams.getById(id)).toMatchObject({ version: 1, data: SUN });
  });

  it('reports a missing team', async () => {
    const teams = new TeamRepository();
    const id = new mongoose.Types.ObjectId().toString();

    await expect(teams.updateById(id, { data: RAIN })).rejects.toThrow(
      TeamNotFoundError,
    );
    await expect(teams.getVersions(id)).rejects.toThrow(TeamNotFoundError);
  });
});
