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

const set = (species: string, item: string, ability: string) =>
  `${species} @ ${item}\nAbility: ${ability}\n- Protect`;
const team = (player: string, ...sets: string[]) => ({
  player,
  data: sets.join('\n\n'),
});

describe('GET /api/tournament/usage', () => {
  setupTestDatabase();
  setupJwtKeys();

  let token: string;

  beforeAll(async () => {
    ({ token } = await createAccount('player'));
    const tournaments = new TournamentRepository();
    const pikachu = set('Pikachu', 'Light Ball', 'Static');
    await tournaments.create({
      name: 'Regional',
      season: 2026,
      format: 'Regulation Set M-D',
      teams: [
        team(
          'Ash',
          set('Garchomp', 'Choice Scarf', 'Rough Skin'),
          set('Incineroar', 'Sitrus Berry', 'Intimidate'),
        ),
        team(
          'Brock',
          set('Garchomp', 'Garchompite', 'Rough Skin'),
          set('Incineroar', 'Safety Goggles', 'Intimidate'),
        ),
      ],
    });
    await tournaments.create({
      name: 'Cup',
      season: 2026,
      format: 'reg md',
      teams: [
        team(
          'Misty',
          set('Garchomp', 'choice scarf', 'Rough Skin'),
          set('Tornadus', 'Focus Sash', 'Prankster'),
        ),
        team('Gary', set('Incineroar', 'Sitrus Berry', 'Intimidate')),
      ],
    });
    await tournaments.create({
      name: 'Last season',
      season: 2026,
      format: 'reg m-c',
      teams: [team('Red', pikachu)],
    });
    await tournaments.create({
      name: 'Undated',
      season: 2026,
      format: 'unknown',
      teams: [team('Blue', pikachu)],
    });
  });

  const usageOf = async (query: string) => {
    const response = await callRoute({ handler: GET, query }, token);
    return {
      status: response.status,
      body: (await response.json()) as unknown,
    };
  };
  const format = (name: string) => `?format=${encodeURIComponent(name)}`;
  const empty = { tournaments: 0, teams: 0, pokemon: [] };

  it('ranks the Pokémon of every tournament in a format, however it was typed', async () => {
    expect(await usageOf(format('Reg M-D'))).toEqual({
      status: 200,
      body: {
        tournaments: 2,
        teams: 4,
        pokemon: [
          {
            species: 'garchomp',
            usage: 0.75,
            builds: [
              { item: 'Choice Scarf', share: 2 / 3 },
              { item: 'Garchompite', share: 1 / 3 },
            ],
          },
          { species: 'incineroar', usage: 0.75, builds: [{ share: 1 }] },
          { species: 'tornadus', usage: 0.25, builds: [{ share: 1 }] },
        ],
      },
    });
  });

  it('leaves out other formats and tournaments of unknown format', async () => {
    expect(await usageOf(format('reg m-c'))).toEqual({
      status: 200,
      body: {
        tournaments: 1,
        teams: 1,
        pokemon: [{ species: 'pikachu', usage: 1, builds: [{ share: 1 }] }],
      },
    });
    for (const name of ['unknown', 'reg z', '---']) {
      expect(await usageOf(format(name))).toEqual({ status: 200, body: empty });
    }
  });

  it('rejects a missing or overlong format', async () => {
    for (const query of ['', '?format=', format('x'.repeat(51))]) {
      expect(await usageOf(query)).toEqual({
        status: 400,
        body: { message: 'Invalid format' },
      });
    }
  });
});
