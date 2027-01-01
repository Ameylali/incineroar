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
const scarf = 'Incineroar @ Choice Scarf\nAbility: Intimidate\n- Fake Out';

describe('POST /api/user/team/[id]/versions', () => {
  setupTestDatabase();
  setupJwtKeys();

  const newTeam = async (username: string) => {
    const owner = await createAccount(username);
    const { id } = await new UserRepository().addNewTeam(owner.id, {
      name: 'Sun',
      season: 2025,
      format: 'Regulation I',
      description: '',
      tags: [],
      data: sun,
    });
    return { owner, id };
  };

  const save = (id: string, token: string, body: unknown) =>
    callRoute({ handler: POST, method: 'POST', params: { id }, body }, token);

  const pastes = async (id: string) =>
    (await new TeamRepository().getVersions(id)).map(
      ({ version, data }) => `v${version}: ${data.split('\n')[0]}`,
    );

  it('makes the paste the current one, as a new version', async () => {
    const { owner, id } = await newTeam('sabrina');

    const response = await save(id, owner.token, { data: scarf });

    expect(response.status).toBe(200);
    const { team } = (await response.json()) as { team: object };
    expect(team).toMatchObject({ id, version: 2, data: scarf });
    expect(team).not.toHaveProperty('versions');
    expect(await pastes(id)).toEqual([
      'v1: Incineroar @ Safety Goggles',
      'v2: Incineroar @ Choice Scarf',
    ]);
  });

  it.each([
    ['an empty paste', 'janine', { data: '' }],
    ['a paste too long', 'misty', { data: 'a'.repeat(5001) }],
    ['a paste that is not text', 'brock', { data: 7 }],
    ['no paste', 'erika', {}],
    ['no body', 'surge', undefined],
  ])('answers 400 to %s', async (_case, username, body) => {
    const { owner, id } = await newTeam(username);

    const response = await save(id, owner.token, body);

    expect(response.status).toBe(400);
    expect(await pastes(id)).toEqual(['v1: Incineroar @ Safety Goggles']);
  });

  it("answers 404 to another user's team, and leaves it alone", async () => {
    const { id } = await newTeam('blaine');
    const intruder = await createAccount('giovanni');

    const response = await save(id, intruder.token, { data: scarf });

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ message: 'Team not found' });
    expect(await pastes(id)).toEqual(['v1: Incineroar @ Safety Goggles']);
  });

  it('answers 401 without a session', async () => {
    const { id } = await newTeam('lance');

    const response = await save(id, '', { data: scarf });

    expect(response.status).toBe(401);
    expect(await pastes(id)).toEqual(['v1: Incineroar @ Safety Goggles']);
  });
});
