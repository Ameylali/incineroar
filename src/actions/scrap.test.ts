import { Pokemon, PokemonClient } from 'pokenode-ts';

import TournamentRepository from '../db/models/tournament';
import TournamentParserFactory, {
  PokedataRawData,
} from '../services/pokemon/tournament';
import { Tournament } from '../types/api';
import { fetchRawData } from '../utils/fetch';
import { importTournamentData } from './scrap';
import { createTournamentWithAuth } from './tournament';

jest.mock('../db/DBConnection', () => ({
  __esModule: true,
  default: { connect: jest.fn() },
}));
jest.mock('../db/models/tournament', () => ({
  __esModule: true,
  default: class {
    findByName() {
      return Promise.resolve(null);
    }
  },
}));
jest.mock('jsdom', () => {
  const { TextEncoder, TextDecoder } =
    jest.requireActual<typeof import('util')>('util');
  Object.assign(globalThis, { TextEncoder, TextDecoder });
  return jest.requireActual<typeof import('jsdom')>('jsdom');
});
jest.mock('../services/email', () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => ({ sendEmail: jest.fn() })),
}));
jest.mock('../utils/fetch', () => ({ fetchRawData: jest.fn() }));
jest.mock('./tournament', () => ({ createTournamentWithAuth: jest.fn() }));

const oldUrl = 'https://pokedata.ovh/standingsVGC';
const newUrl = 'https://www.pokedata.ovh/standings2';
const oldTitle = "2026 San Juan VGC 's Standings - March 7-8, 2026";
const listing = `
  <button onclick="location.href='../standings2'">New standings</button>
  <button onclick="location.href='0000003/'">Old duplicate - January 1, 2020</button>
  <button onclick="location.href='0000002/'">Old duplicate - January 1, 2020</button>
  <button onclick="location.href='0000001/'">2026 San Juan VGC - March 7-8, 2026</button>
`;
const currentListing = `
  <div class="tournament tcg"><div class="title">Card event</div></div>
  <div class="tournament vg">
    <div class="title">2026 San Juan VGC</div><div class="dates">March 07, 2026</div>
    <input name="id" value="1000001">
  </div>
  <div class="tournament vg">
    <div class="title">2027 New VGC</div><div class="dates">December 4-6, 2026</div>
    <input name="id" value="1000002">
  </div>
`;
const detail = `
  <div class="division"><input name="division" value="Masters"></div>
  <div class="division"><input name="division" value="Junior"></div>
`;
const roster = [
  {
    n: 'Master',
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
  {
    n: 'Junior',
    d: 'J',
    tl: [
      [
        '6',
        '000',
        null,
        null,
        'Blaze',
        'Charizard',
        'Charizardite Y',
        ['Protect'],
      ],
    ],
  },
];

describe('importTournamentData', () => {
  const fetchMock = jest.mocked(fetchRawData);
  const createMock = jest.mocked(createTournamentWithAuth);
  const names = new Set<string>();

  beforeEach(() => {
    names.clear();
    jest
      .spyOn(TournamentRepository.prototype, 'findByName')
      .mockImplementation((name: string) =>
        Promise.resolve(names.has(name) ? ({} as Tournament) : null),
      );
    createMock.mockImplementation((data) => {
      names.add(data.name);
      return Promise.resolve({ name: data.name } as Tournament);
    });
    fetchMock.mockImplementation((url) => {
      const pages: Record<string, string> = {
        [oldUrl]: listing,
        [`${oldUrl}/0000001`]: `<h2>${oldTitle}</h2>`,
        [`${oldUrl}/0000002`]: '<p>No tournament</p>',
        [`${oldUrl}/0000003`]: '<p>No tournament</p>',
        [`${newUrl}/`]: currentListing,
        [`${newUrl}/1000001`]: detail,
        [`${newUrl}/1000002`]: detail,
        [`${newUrl}/RosterData/1000001.json`]: JSON.stringify(roster),
        [`${newUrl}/RosterData/1000002.json`]: JSON.stringify(roster),
      };
      if (!(url in pages))
        return Promise.reject(new Error(`Unexpected URL: ${url}`));
      return Promise.resolve(pages[url]);
    });
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => jest.restoreAllMocks());

  it('imports VGC rosters by division and skips historical overlap on repeat runs', async () => {
    names.add(`${oldTitle} - Masters`);
    names.add(`${oldTitle} - Seniors`);
    names.add(`${oldTitle} - Juniors`);

    const result = await importTournamentData();
    expect(result).toHaveLength(2);
    expect(createMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).not.toHaveBeenCalledWith(
      `${newUrl}/RosterData/1000001.json`,
    );
    expect(fetchMock).not.toHaveBeenCalledWith(
      `${newUrl}/RosterData/1000001_Masters.json`,
    );

    const master = createMock.mock.calls[0][0];
    expect(master).toMatchObject({
      name: "2027 New VGC 's Standings - December 4-6, 2026 - Masters",
      season: 2027,
      source: 'pokedata',
    });
    const masterData = JSON.parse(master.data) as PokedataRawData[];
    expect(masterData).toEqual([
      {
        name: 'Master',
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
    expect(JSON.parse(createMock.mock.calls[1][0].data)).toEqual([
      expect.objectContaining({ name: 'Junior' }),
    ]);

    const parsed = await TournamentParserFactory.getParser('pokedata').parse(
      { name: master.name, season: master.season, format: master.format },
      masterData,
    );
    expect(parsed.teams).toHaveLength(1);
    expect(parsed.teams[0].data).toContain('Thunderbolt');

    createMock.mockClear();
    expect(await importTournamentData()).toEqual([]);
    expect(createMock).not.toHaveBeenCalled();
  });

  it('reports malformed roster data without creating an empty tournament', async () => {
    names.add(`${oldTitle} - Masters`);
    names.add(`${oldTitle} - Seniors`);
    names.add(`${oldTitle} - Juniors`);
    const fetchPage = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (url) =>
      url === `${newUrl}/RosterData/1000002.json`
        ? JSON.stringify([{ n: 'Master', d: 'M', tl: [] }])
        : fetchPage(url),
    );

    expect(await importTournamentData()).toEqual([]);
    expect(createMock).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalled();
  });

  it('backfills a missing legacy division using the original tournament name', async () => {
    names.add(`${oldTitle} - Masters`);
    names.add(`${oldTitle} - Seniors`);

    await importTournamentData();

    expect(createMock.mock.calls.map(([data]) => data.name)).toEqual([
      `${oldTitle} - Juniors`,
      "2027 New VGC 's Standings - December 4-6, 2026 - Masters",
      "2027 New VGC 's Standings - December 4-6, 2026 - Juniors",
    ]);
  });

  beforeAll(() => {
    jest.spyOn(PokemonClient.prototype, 'getPokemonById').mockResolvedValue({
      name: 'pikachu',
    } as Pokemon);
  });
});
