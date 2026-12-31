import mongoose from 'mongoose';

import TournamentRepository from '@/src/db/models/tournament';
import { callRoute, createAccount } from '@/src/test-utils/api';
import { setupJwtKeys } from '@/src/test-utils/auth';
import { setupTestDatabase } from '@/src/test-utils/database';
import { clearCache } from '@/src/test-utils/next-cache';

import * as tournamentById from '../[id]/route';
import * as tournaments from '../route';
import { GET } from './route';

// no session cookie, so the route reads the Authorization header
jest.mock('next/headers', () => ({
  cookies: () => Promise.resolve({ get: () => undefined }),
}));
jest.mock('next/cache', () =>
  jest.requireActual<typeof import('../../../../src/test-utils/next-cache')>(
    '../../../../src/test-utils/next-cache',
  ),
);

describe('GET /api/tournament/formats', () => {
  setupTestDatabase();
  setupJwtKeys();

  let token: string;

  beforeAll(async () => {
    ({ token } = await createAccount('player'));
  });

  beforeEach(async () => {
    await mongoose.connection.collection('tournaments').deleteMany({});
    clearCache();
  });

  const tournamentsIn = async (...played: [string, number][]) => {
    const tournaments = new TournamentRepository();
    for (const [index, [format, season]] of played.entries()) {
      await tournaments.create({
        name: `Cup ${index}`,
        season,
        format,
        teams: [{ player: 'Ash', data: 'Pikachu @ Light Ball' }],
      });
    }
  };
  const listFormats = async () => {
    const response = await callRoute({ handler: GET }, token);
    return {
      status: response.status,
      body: (await response.json()) as unknown,
    };
  };

  it('lists no format before any tournament is imported', async () => {
    expect(await listFormats()).toEqual({
      status: 200,
      body: { formats: [] },
    });
  });

  it('counts a format once, however it was typed, by its most common spelling', async () => {
    // 'REG M-D' sorts before the most common spelling, and 'reg mc' ties
    await tournamentsIn(
      ['REG M-D', 2026],
      ['reg md', 2026],
      ['Regulation Set M-D', 2026],
      ['Reg M-D', 2026],
      ['Reg M-D', 2026],
      ['reg mc', 2026],
      ['Reg M-C', 2026],
    );

    expect(await listFormats()).toEqual({
      status: 200,
      body: {
        formats: [
          { format: 'Reg M-D', tournaments: 5 },
          { format: 'Reg M-C', tournaments: 2 },
        ],
      },
    });
  });

  it("lists the latest season's formats first, then the most played", async () => {
    await tournamentsIn(
      ['Reg I', 2025],
      ['Reg I', 2025],
      ['Reg I', 2025],
      ['Reg M-C', 2026],
      ['Reg M-D', 2026],
      ['Reg M-D', 2026],
      ['unknown', 2026],
    );

    expect(await listFormats()).toEqual({
      status: 200,
      body: {
        formats: [
          { format: 'Reg M-D', tournaments: 2 },
          { format: 'Reg M-C', tournaments: 1 },
          { format: 'Reg I', tournaments: 3 },
        ],
      },
    });
  });

  it('lists a format as soon as a tournament in it is added, until deleted', async () => {
    const admin = await createAccount('admin', 'admin');
    await tournamentsIn(['Reg I', 2025]);
    expect(await listFormats()).toEqual({
      status: 200,
      body: { formats: [{ format: 'Reg I', tournaments: 1 }] },
    });

    const added = await callRoute(
      {
        handler: tournaments.POST,
        method: 'POST',
        body: {
          name: 'Regional',
          season: 2026,
          format: 'Reg M-D',
          source: 'pokedata',
          data: '[]',
        },
      },
      admin.token,
    );
    const { tournament } = (await added.json()) as {
      tournament: { id: string };
    };

    expect(await listFormats()).toEqual({
      status: 200,
      body: {
        formats: [
          { format: 'Reg M-D', tournaments: 1 },
          { format: 'Reg I', tournaments: 1 },
        ],
      },
    });

    await callRoute(
      {
        handler: tournamentById.DELETE,
        method: 'DELETE',
        params: { id: tournament.id },
      },
      admin.token,
    );

    expect(await listFormats()).toEqual({
      status: 200,
      body: { formats: [{ format: 'Reg I', tournaments: 1 }] },
    });
  });
});
