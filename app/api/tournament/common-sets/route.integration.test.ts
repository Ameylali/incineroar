import TournamentRepository from '@/src/db/models/tournament';
import { callRoute, createAccount } from '@/src/test-utils/api';
import { setupJwtKeys } from '@/src/test-utils/auth';
import { setupTestDatabase } from '@/src/test-utils/database';

import { GET } from './route';

// no session cookie, so the route reads the Authorization header
jest.mock('next/headers', () => ({
  cookies: () => Promise.resolve({ get: () => undefined }),
}));
// Next's cache only exists in a Next server
jest.mock('next/cache', () => ({ unstable_cache: <T>(fn: T) => fn }));

const set = (species: string, item: string, ...moves: string[]) =>
  [
    `${species} @ ${item}`,
    'Ability: Intimidate',
    ...moves.map((m) => `- ${m}`),
  ].join('\n');
const team = (player: string, ...sets: string[]) => ({
  player,
  data: sets.join('\n\n'),
});

describe('GET /api/tournament/common-sets', () => {
  setupTestDatabase();
  setupJwtKeys();

  let token: string;

  beforeAll(async () => {
    ({ token } = await createAccount('player'));
    const tournaments = new TournamentRepository();
    await tournaments.create({
      name: 'Regional',
      season: 2026,
      format: 'Regulation Set M-D',
      teams: [
        team('Ash', set('Incineroar', 'Sitrus Berry', 'Fake Out', 'Knock Off')),
        team('Brock', set('Incineroar', 'Leftovers', 'Fake Out', 'Protect')),
      ],
    });
    await tournaments.create({
      name: 'Cup',
      season: 2026,
      format: 'reg md',
      teams: [team('Misty', set('Incineroar', 'sitrus berry', 'Fake Out'))],
    });
    await tournaments.create({
      name: 'Last season',
      season: 2026,
      format: 'reg m-c',
      teams: [team('Red', set('Pikachu', 'Light Ball', 'Fake Out'))],
    });
  });

  const commonSetsOf = async (query: string) => {
    const response = await callRoute({ handler: GET, query }, token);
    return {
      status: response.status,
      body: (await response.json()) as unknown,
    };
  };
  const format = (name: string) => `?format=${encodeURIComponent(name)}`;

  it('counts the sets of every tournament in a format, however it was typed', async () => {
    expect(await commonSetsOf(format('Reg M-D'))).toEqual({
      status: 200,
      body: {
        tournaments: 2,
        teams: 3,
        sets: [
          {
            species: 'incineroar',
            teams: 3,
            items: [
              { value: 'Sitrus Berry', share: 2 / 3 },
              { value: 'Leftovers', share: 1 / 3 },
            ],
            abilities: [{ value: 'Intimidate', share: 1 }],
            teraTypes: [],
            moves: [
              { value: 'Fake Out', share: 1 },
              { value: 'Knock Off', share: 1 / 3 },
              { value: 'Protect', share: 1 / 3 },
            ],
          },
        ],
      },
    });
  });

  it('leaves out other formats', async () => {
    expect(await commonSetsOf(format('reg m-c'))).toMatchObject({
      status: 200,
      body: { tournaments: 1, sets: [{ species: 'pikachu' }] },
    });
    expect(await commonSetsOf(format('reg z'))).toEqual({
      status: 200,
      body: { tournaments: 0, teams: 0, sets: [] },
    });
  });

  it('rejects a missing or overlong format', async () => {
    for (const query of ['', '?format=', format('x'.repeat(51))]) {
      expect(await commonSetsOf(query)).toEqual({
        status: 400,
        body: { message: 'Invalid format' },
      });
    }
  });

  it('answers only requests with a session', async () => {
    const response = await callRoute({
      handler: GET,
      query: format('Reg M-D'),
    });
    expect(response.status).toBe(401);
  });
});
