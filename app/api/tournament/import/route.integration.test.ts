import mongoose from 'mongoose';
import { NextRequest } from 'next/server';
import { Pokemon, PokemonClient } from 'pokenode-ts';

import { setupTestDatabase } from '@/src/test-utils/database';
import { fetchRawData } from '@/src/utils/fetch';

import { GET } from './route';

// Next's cache only exists in a Next server
jest.mock('next/cache', () => ({ revalidateTag: jest.fn() }));
jest.mock('../../../../src/utils/fetch', () => ({
  fetchRawData: jest.fn(),
}));

const legacyUrl = 'https://pokedata.ovh/standingsVGC';
const currentUrl = 'https://www.pokedata.ovh/standings2';
const legacyTitle = "2025 Old VGC 's Standings - May 3-4, 2025";
const masters =
  '<div class="division"><input name="division" value="Masters"></div>';
const event = (id: string, title: string, date: string) =>
  `<div class="tournament vg"><div class="title">${title}</div><div class="dates">${date}</div><input name="id" value="${id}"></div>`;
const roster = JSON.stringify([
  {
    n: 'Ash',
    d: 'M',
    tl: [
      [
        '25',
        '000',
        'Timid',
        'Electric',
        'Static',
        'Pikachu',
        'Light Ball',
        ['Thunderbolt'],
      ],
    ],
  },
]);
const legacyTeams = JSON.stringify([
  {
    name: 'Brock',
    decklist: [
      {
        id: '25',
        teratype: 'Electric',
        ability: 'Static',
        item: 'Light Ball',
        badges: ['Thunderbolt'],
      },
    ],
  },
]);
const pokedata: Record<string, string> = {
  [legacyUrl]: `<button onclick="location.href='0000001/'">2025 Old VGC - May 3-4, 2025</button>`,
  [`${legacyUrl}/0000001`]: `<h2>${legacyTitle}</h2>`,
  ...Object.fromEntries(
    ['Juniors', 'Seniors', 'Masters'].map((division) => [
      `${legacyUrl}/0000001/${division.toLowerCase()}/0000001_${division}.json`,
      legacyTeams,
    ]),
  ),
  [`${currentUrl}/`]:
    event('1000001', '2026 Alpha VGC', 'March 07, 2026') +
    event('1000002', '2026 Beta VGC', 'March 21, 2026'),
  [`${currentUrl}/1000001`]: masters,
  [`${currentUrl}/1000002`]: masters,
  [`${currentUrl}/RosterData/1000001.json`]: roster,
  [`${currentUrl}/RosterData/1000002.json`]: roster,
};

describe('GET /api/tournament/import', () => {
  setupTestDatabase();

  const originalSecret = process.env.CRON_SECRET;

  beforeAll(() => {
    process.env.CRON_SECRET = 'a-cron-secret';
  });

  afterAll(() => {
    if (originalSecret === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = originalSecret;
  });

  beforeEach(async () => {
    await mongoose.connection.collection('tournaments').deleteMany({});
    await mongoose.connection.collection('job_locks').deleteMany({});
    jest.spyOn(PokemonClient.prototype, 'getPokemonById').mockResolvedValue({
      name: 'pikachu',
    } as Pokemon);
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  const lockOwner = async () => {
    const lock = await mongoose.connection
      .collection<{ _id: string; owner: string }>('job_locks')
      .findOne({ _id: 'tournament-import' });
    return lock?.owner;
  };
  const tournamentNames = async () => {
    const tournaments = await mongoose.connection
      .collection<{ name: string }>('tournaments')
      .find()
      .toArray();
    return tournaments.map(({ name }) => name).sort();
  };

  // Pokédata answers every URL but `stopAt`, where the import waits until the
  // returned `stop` aborts the request
  const startImport = async (stopAt?: string) => {
    const request = new AbortController();
    let fetchSignal: AbortSignal | undefined;
    const waiting = new Promise<void>((reached) => {
      jest.mocked(fetchRawData).mockImplementation((url, _retries, signal) => {
        if (url !== stopAt) {
          return url in pokedata
            ? Promise.resolve(pokedata[url])
            : Promise.reject(new Error(`Unexpected URL: ${url}`));
        }
        fetchSignal = signal;
        reached();
        return new Promise((_resolve, reject) => {
          signal?.addEventListener(
            'abort',
            () => reject(new Error('Request aborted')),
            { once: true },
          );
        });
      });
    });
    const response = GET(
      new NextRequest('http://localhost/api/tournament/import', {
        headers: { authorization: 'Bearer a-cron-secret' },
        signal: request.signal,
      }),
    );
    if (stopAt) {
      await waiting;
      expect(fetchSignal?.aborted).toBe(false);
    }
    return { stop: () => request.abort(), response };
  };

  it('releases the lock when a run stops, so the next run starts at once', async () => {
    const first = await startImport(legacyUrl);
    const firstOwner = await lockOwner();
    expect(firstOwner).toEqual(expect.any(String));

    first.stop();
    expect((await first.response).status).toBe(503);
    expect(await lockOwner()).toBeUndefined();

    const second = await startImport(legacyUrl);
    const secondOwner = await lockOwner();
    expect(secondOwner).toEqual(expect.any(String));
    expect(secondOwner).not.toBe(firstOwner);
    second.stop();
    expect((await second.response).status).toBe(503);
    expect(await lockOwner()).toBeUndefined();
  });

  it('keeps what a stopped run imported, and the next run imports the rest', async () => {
    const alpha = "2026 Alpha VGC 's Standings - March 07, 2026 - Masters";
    const stopped = await startImport(`${currentUrl}/RosterData/1000002.json`);
    stopped.stop();
    expect((await stopped.response).status).toBe(503);
    expect(await tournamentNames()).toEqual([alpha]);

    const next = await (await startImport()).response;

    expect(next.status).toBe(200);
    expect(await next.json()).toEqual({ message: 'Imported 4 tournaments' });
    expect(await tournamentNames()).toEqual([
      `${legacyTitle} - Juniors`,
      `${legacyTitle} - Masters`,
      `${legacyTitle} - Seniors`,
      alpha,
      "2026 Beta VGC 's Standings - March 21, 2026 - Masters",
    ]);
    expect(
      jest
        .mocked(fetchRawData)
        .mock.calls.filter(
          ([url]) => url === `${currentUrl}/RosterData/1000001.json`,
        ),
    ).toHaveLength(1);
    expect(await lockOwner()).toBeUndefined();
  });
});
