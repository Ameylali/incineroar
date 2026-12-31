import TeamRepository from '@/src/db/models/team';
import UserRepository from '@/src/db/models/user';
import { callRoute, createAccount } from '@/src/test-utils/api';
import { setupJwtKeys } from '@/src/test-utils/auth';
import { setupTestDatabase } from '@/src/test-utils/database';

import { POST } from './route';

// no session cookie, so the route reads the Authorization header
jest.mock('next/headers', () => ({
  cookies: () => Promise.resolve({ get: () => undefined }),
}));

const sun = 'Incineroar @ Safety Goggles\nAbility: Intimidate\n- Fake Out';
const rain = 'Pelipper @ Damp Rock\nAbility: Drizzle\n- Hurricane';

describe('POST /api/user/team/[id]/restore', () => {
  setupTestDatabase();
  setupJwtKeys();

  const teamWithTwoVersions = async (username: string) => {
    const users = new UserRepository();
    const owner = await createAccount(username);
    const { id } = await users.addNewTeam(owner.id, {
      name: 'Sun',
      season: 2025,
      format: 'Regulation I',
      description: '',
      tags: [],
      data: sun,
    });
    await users.updateTeam(owner.id, id, { data: rain });
    return { owner, id };
  };

  const restore = (id: string, token: string, body: unknown) =>
    callRoute({ handler: POST, method: 'POST', params: { id }, body }, token);

  const pastes = async (id: string) =>
    (await new TeamRepository().getVersions(id)).map(
      ({ version, data }) => `v${version}: ${data.split('\n')[0]}`,
    );

  it('makes an earlier paste the current one, as a new version', async () => {
    const { owner, id } = await teamWithTwoVersions('sabrina');

    const response = await restore(id, owner.token, { version: 1 });

    expect(response.status).toBe(200);
    const { team } = (await response.json()) as { team: object };
    expect(team).toMatchObject({ id, version: 3, data: sun });
    // the earlier versions stay out of the team, as in GET /user/team/[id]
    expect(team).not.toHaveProperty('versions');
    expect(await pastes(id)).toEqual([
      'v1: Incineroar @ Safety Goggles',
      'v2: Pelipper @ Damp Rock',
      'v3: Incineroar @ Safety Goggles',
    ]);
  });

  it("answers 404 to a version the team doesn't have", async () => {
    const { owner, id } = await teamWithTwoVersions('koga');

    const response = await restore(id, owner.token, { version: 7 });

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      message: 'Team version not found',
    });
    expect(await pastes(id)).toEqual([
      'v1: Incineroar @ Safety Goggles',
      'v2: Pelipper @ Damp Rock',
    ]);
  });

  it.each([
    ['version 0', 'janine', { version: 0 }],
    ['a fractional version', 'misty', { version: 1.5 }],
    ['a version as text', 'brock', { version: '1' }],
    ['no version', 'erika', {}],
    ['no body', 'surge', undefined],
  ])('answers 400 to %s', async (_case, username, body) => {
    const { owner, id } = await teamWithTwoVersions(username);

    const response = await restore(id, owner.token, body);

    expect(response.status).toBe(400);
    expect(await pastes(id)).toHaveLength(2);
  });

  it("answers 404 to another user's team, and leaves it alone", async () => {
    const { id } = await teamWithTwoVersions('blaine');
    const intruder = await createAccount('giovanni');

    const response = await restore(id, intruder.token, { version: 1 });

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ message: 'Team not found' });
    expect(await pastes(id)).toEqual([
      'v1: Incineroar @ Safety Goggles',
      'v2: Pelipper @ Damp Rock',
    ]);
  });
});
