import { cookies } from 'next/headers';

import TeamRepository from '@/src/db/models/team';
import UserRepository from '@/src/db/models/user';
import { cookieStoreFor, setupJwtKeys } from '@/src/test-utils/auth';
import { setupTestDatabase } from '@/src/test-utils/database';
import { CreateTeamData } from '@/src/types/api';

import { restoreTeamVersion, updateTeam } from './actions';

jest.mock('next/headers', () => ({ cookies: jest.fn() }));

const team: CreateTeamData = {
  name: 'Sun',
  season: 2025,
  format: 'Regulation I',
  description: '',
  tags: [],
  data: 'Incineroar @ Safety Goggles\nAbility: Intimidate\n- Fake Out',
};

const createUser = async (username: string) => {
  const { id } = await new UserRepository().create({
    username,
    password: 'a-test-password',
  });
  return { id, username, role: 'user' as const };
};

const rename = (id: string, name: string) => {
  const form = new FormData();
  form.set('id', id);
  form.set('name', name);
  form.set('season', String(team.season));
  form.set('format', team.format);
  form.set('description', team.description);
  form.set('data', team.data);
  return updateTeam({ success: false, data: { ...team, id } }, form);
};

setupTestDatabase();
setupJwtKeys();

describe('updateTeam', () => {
  it('only lets the owner change a team', async () => {
    const users = new UserRepository();
    const owner = await createUser('Misty');
    const intruder = await createUser('Brock');
    const { id: teamId } = await users.addNewTeam(owner.id, team);

    jest.mocked(cookies).mockResolvedValue(await cookieStoreFor(intruder));
    expect(await rename(teamId, 'Taken over')).toMatchObject({
      success: false,
      error: 'Team not found',
    });
    expect(await users.getTeamById(owner.id, teamId)).toMatchObject({
      name: 'Sun',
    });

    jest.mocked(cookies).mockResolvedValue(await cookieStoreFor(owner));
    expect(await rename(teamId, 'Rain')).toEqual({ success: true });
    expect(await users.getTeamById(owner.id, teamId)).toMatchObject({
      name: 'Rain',
    });
  });

  it('saves a changed paste as a new version, unless told not to', async () => {
    const users = new UserRepository();
    const owner = await createUser('Erika');
    const { id: teamId } = await users.addNewTeam(owner.id, team);
    jest.mocked(cookies).mockResolvedValue(await cookieStoreFor(owner));
    const savePaste = (data: string, newVersion?: string) => {
      const form = new FormData();
      form.set('id', teamId);
      form.set('name', team.name);
      form.set('season', String(team.season));
      form.set('format', team.format);
      form.set('description', team.description);
      form.set('data', data);
      if (newVersion) form.set('newVersion', newVersion);
      return updateTeam(
        { success: false, data: { ...team, id: teamId } },
        form,
      );
    };
    const rain = 'Pelipper @ Damp Rock\nAbility: Drizzle\n- Hurricane';
    const sand = 'Tyranitar @ Choice Band\nAbility: Sand Stream\n- Rock Slide';

    expect(await savePaste(rain)).toEqual({ success: true });
    expect(await users.getTeamById(owner.id, teamId)).toMatchObject({
      version: 2,
      data: rain,
    });

    expect(await savePaste(sand, 'false')).toEqual({ success: true });
    expect(await users.getTeamById(owner.id, teamId)).toMatchObject({
      version: 2,
      data: sand,
    });

    expect(await savePaste(rain, 'true')).toEqual({ success: true });
    expect(await users.getTeamById(owner.id, teamId)).toMatchObject({
      version: 3,
      data: rain,
    });
  });
});

describe('restoreTeamVersion', () => {
  const rain = 'Pelipper @ Damp Rock\nAbility: Drizzle\n- Hurricane';

  const teamWithTwoVersions = async (username: string) => {
    const users = new UserRepository();
    const owner = await createUser(username);
    const { id } = await users.addNewTeam(owner.id, team);
    await users.updateTeam(owner.id, id, { data: rain });
    jest.mocked(cookies).mockResolvedValue(await cookieStoreFor(owner));
    return { owner, id };
  };

  const pastes = async (id: string) =>
    (await new TeamRepository().getVersions(id)).map(
      ({ version, data }) => `v${version}: ${data.split('\n')[0]}`,
    );

  it('makes an earlier paste the current one, as a new version', async () => {
    const { id } = await teamWithTwoVersions('Sabrina');

    expect(await restoreTeamVersion({ id, version: 1 })).toEqual({
      success: true,
    });
    expect(await pastes(id)).toEqual([
      'v1: Incineroar @ Safety Goggles',
      'v2: Pelipper @ Damp Rock',
      'v3: Incineroar @ Safety Goggles',
    ]);
  });

  it("doesn't restore a version the team doesn't have", async () => {
    const { id } = await teamWithTwoVersions('Koga');

    expect(await restoreTeamVersion({ id, version: 7 })).toMatchObject({
      success: false,
      error: 'Team version not found',
    });
    expect(await restoreTeamVersion({ id, version: 0 })).toMatchObject({
      success: false,
      errors: { version: { errors: ['Invalid version'] } },
    });
    expect(await pastes(id)).toEqual([
      'v1: Incineroar @ Safety Goggles',
      'v2: Pelipper @ Damp Rock',
    ]);
  });

  it("doesn't restore another user's team", async () => {
    const { id } = await teamWithTwoVersions('Blaine');
    const intruder = await createUser('Giovanni');
    jest.mocked(cookies).mockResolvedValue(await cookieStoreFor(intruder));

    expect(await restoreTeamVersion({ id, version: 1 })).toMatchObject({
      success: false,
      error: 'Team not found',
    });
    expect(await pastes(id)).toEqual([
      'v1: Incineroar @ Safety Goggles',
      'v2: Pelipper @ Damp Rock',
    ]);
  });
});
