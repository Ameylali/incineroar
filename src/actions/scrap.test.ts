import { Pokemon, PokemonClient } from 'pokenode-ts';

import TournamentRepository from '../db/models/tournament';
import { acquireTournamentImportLock } from '../db/tournament-import-lock';
import TournamentParserFactory, {
  PokedataRawData,
} from '../services/pokemon/tournament';
import TournamentFormatService from '../services/pokemon/tournament-format';
import { Tournament } from '../types/api';
import { fetchRawData } from '../utils/fetch';
import { importTournamentData } from './scrap';
import { createTournamentWithAuth } from './tournament';

const mockSendEmail = jest.fn().mockResolvedValue(undefined);
const mockGuessFormat = jest.fn().mockResolvedValue('reg h');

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
    updateUnknownFormat() {
      return Promise.resolve();
    }
  },
}));
jest.mock('../db/tournament-import-lock', () => ({
  acquireTournamentImportLock: jest.fn(),
}));
jest.mock('../services/email', () => ({
  __esModule: true,
  default: jest.fn().mockImplementation(() => ({ sendEmail: mockSendEmail })),
}));
jest.mock('../utils/fetch', () => ({ fetchRawData: jest.fn() }));
jest.mock('../services/pokemon/tournament-format', () => ({
  __esModule: true,
  default: jest.fn(),
}));
jest.mock('./tournament', () => ({ createTournamentWithAuth: jest.fn() }));

const oldUrl = 'https://pokedata.ovh/standingsVGC';
const newUrl = 'https://www.pokedata.ovh/standings2';
const oldTitle = "2026 San Juan VGC 's Standings - March 7-8, 2026";
const listing = `
  <button onclick="location.href='../standings2'">New standings</button>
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
  const releaseLock = jest.fn().mockResolvedValue(undefined);
  const names = new Set<string>();

  beforeEach(() => {
    names.clear();
    mockGuessFormat.mockReset().mockResolvedValue('reg h');
    jest.mocked(TournamentFormatService).mockImplementation(function (
      this: TournamentFormatService,
    ) {
      this.guess = mockGuessFormat;
      return this;
    });
    jest.mocked(acquireTournamentImportLock).mockResolvedValue(releaseLock);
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
      format: 'reg h',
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
    expect(mockGuessFormat).toHaveBeenCalledTimes(1);
    expect(mockGuessFormat).toHaveBeenCalledWith({
      title: '2027 New VGC',
      date: 'December 4-6, 2026',
    });

    createMock.mockClear();
    expect(await importTournamentData()).toEqual([]);
    expect(createMock).not.toHaveBeenCalled();
  });

  it('reuses educated guesses across divisions and legacy backfill of the same event', async () => {
    await importTournamentData();
    expect(mockGuessFormat).toHaveBeenCalledTimes(2);
    expect(createMock.mock.calls.map(([data]) => data.format)).toEqual([
      'reg h',
      'reg h',
      'reg h',
      'reg h',
      'reg h',
    ]);
    expect(
      createMock.mock.calls.find(
        ([data]) => data.source === 'pokedata_url',
      )?.[0],
    ).toMatchObject({
      name: `${oldTitle} - Seniors`,
      format: 'reg h',
    });
  });

  it('enriches existing unknown records without recreating tournaments or overwriting known formats', async () => {
    const records = new Map<string, Tournament>();
    for (const [id, name, format] of [
      ['1', `${oldTitle} - Masters`, 'reg g'],
      ['2', `${oldTitle} - Juniors`, 'unknown'],
      ['3', `${oldTitle} - Seniors`, 'reg g'],
      [
        '4',
        "2027 New VGC 's Standings - December 4-6, 2026 - Masters",
        'unknown',
      ],
      [
        '5',
        "2027 New VGC 's Standings - December 4-6, 2026 - Juniors",
        'unknown',
      ],
    ]) {
      records.set(name, {
        id,
        name,
        format,
        season: 2026,
        teams: [],
        statSystem: 'evs',
        createdAt: '',
      });
    }
    jest
      .spyOn(TournamentRepository.prototype, 'findByName')
      .mockImplementation((name) => Promise.resolve(records.get(name) ?? null));
    const update = jest
      .spyOn(TournamentRepository.prototype, 'updateUnknownFormat')
      .mockImplementation((id, format) => {
        for (const record of records.values()) {
          if (record.id === id) record.format = format;
        }
        return Promise.resolve();
      });

    expect(await importTournamentData()).toEqual([]);
    expect(createMock).not.toHaveBeenCalled();
    expect(mockGuessFormat).toHaveBeenCalledTimes(2);
    expect(update.mock.calls).toEqual([
      ['2', 'reg h'],
      ['4', 'reg h'],
      ['5', 'reg h'],
    ]);
    expect(records.get(`${oldTitle} - Masters`)?.format).toBe('reg g');
    expect(fetchMock).not.toHaveBeenCalledWith(
      `${newUrl}/RosterData/1000002.json`,
    );
  });

  it('imports tournaments as unknown and emails missing format windows', async () => {
    names.add(`${oldTitle} - Masters`);
    names.add(`${oldTitle} - Juniors`);
    names.add(`${oldTitle} - Seniors`);
    const actual = jest.requireActual<
      typeof import('../services/pokemon/tournament-format')
    >('../services/pokemon/tournament-format');
    jest
      .mocked(TournamentFormatService)
      .mockImplementation((options) => new actual.default(options));

    await expect(importTournamentData()).rejects.toThrow(
      'Tournament import failed with 1 error(s)',
    );
    expect(createMock).toHaveBeenCalledTimes(2);
    expect(createMock.mock.calls.map(([data]) => data.format)).toEqual([
      'unknown',
      'unknown',
    ]);
    expect(mockSendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        body: 'Could not determine format for 2027 New VGC (December 4-6, 2026): no matching format window',
      }),
    );
  });

  it('reports failed format updates and continues importing other divisions', async () => {
    names.add(`${oldTitle} - Masters`);
    names.add(`${oldTitle} - Juniors`);
    names.add(`${oldTitle} - Seniors`);
    const existing: Tournament = {
      id: 'existing-master',
      name: "2027 New VGC 's Standings - December 4-6, 2026 - Masters",
      format: 'unknown',
      season: 2027,
      teams: [],
      statSystem: 'evs',
      createdAt: '',
    };
    const findByName = jest.spyOn(TournamentRepository.prototype, 'findByName');
    const find = findByName.getMockImplementation()!;
    findByName.mockImplementation((name) =>
      name === existing.name ? Promise.resolve(existing) : find(name),
    );
    jest
      .spyOn(TournamentRepository.prototype, 'updateUnknownFormat')
      .mockRejectedValueOnce(new Error('Database update failed'));

    await expect(importTournamentData()).rejects.toThrow(
      'Tournament import failed with 1 error(s)',
    );
    expect(createMock).toHaveBeenCalledTimes(1);
    expect(createMock.mock.calls[0][0].name).toBe(
      "2027 New VGC 's Standings - December 4-6, 2026 - Juniors",
    );
    expect(mockSendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        body: `Failed to update format for ${existing.name}: Database update failed`,
      }),
    );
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

    await expect(importTournamentData()).rejects.toThrow(
      'Tournament import failed with 1 error(s)',
    );
    expect(createMock).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalled();
  });

  it('fails when the legacy listing cannot be parsed', async () => {
    fetchMock.mockResolvedValueOnce('<p>No tournaments</p>');

    await expect(importTournamentData()).rejects.toThrow(
      'No tournament buttons found on the page',
    );
    expect(createMock).not.toHaveBeenCalled();
    expect(releaseLock).toHaveBeenCalled();
  });

  it('does not acquire a lock for an already cancelled import', async () => {
    const controller = new AbortController();
    const reason = new Error('Cancelled');
    controller.abort(reason);

    await expect(
      importTournamentData({ signal: controller.signal }),
    ).rejects.toBe(reason);
    expect(acquireTournamentImportLock).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('releases the lock when cancelled while acquiring it', async () => {
    const controller = new AbortController();
    const reason = new Error('Cancelled');
    jest.mocked(acquireTournamentImportLock).mockImplementationOnce(() => {
      controller.abort(reason);
      return Promise.resolve(releaseLock);
    });

    await expect(
      importTournamentData({ signal: controller.signal }),
    ).rejects.toBe(reason);
    expect(releaseLock).toHaveBeenCalledTimes(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('releases the lock after cancellation without importing or emailing a failure', async () => {
    const controller = new AbortController();
    const reason = new Error('Cancelled');
    fetchMock.mockImplementationOnce(() => {
      controller.abort(reason);
      return Promise.resolve(listing);
    });

    await expect(
      importTournamentData({ signal: controller.signal }),
    ).rejects.toBe(reason);
    expect(fetchMock).toHaveBeenCalledWith(oldUrl, 3, controller.signal);
    expect(releaseLock).toHaveBeenCalledTimes(1);
    expect(createMock).not.toHaveBeenCalled();
    expect(mockSendEmail).not.toHaveBeenCalled();
  });

  it('preserves the import error when releasing the lock also fails', async () => {
    fetchMock.mockRejectedValueOnce(new Error('upstream failed'));
    releaseLock.mockRejectedValueOnce(new Error('lock release failed'));
    await expect(importTournamentData()).rejects.toThrow('upstream failed');
    expect(console.error).toHaveBeenCalledWith(
      'Failed to release tournament import lock',
      expect.any(Error),
    );
  });

  it('fails when a listed legacy tournament has no title', async () => {
    const fetchPage = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (url) =>
      url === `${oldUrl}/0000001` ? '<p>Unavailable</p>' : fetchPage(url),
    );

    await expect(importTournamentData()).rejects.toThrow(
      'Missing legacy title for tournament 0000001',
    );
    expect(releaseLock).toHaveBeenCalled();
  });

  it('names legacy tournaments with the title serialized as the DOM did', async () => {
    const source =
      'Pok&eacute;mon &#39;Cup&#39; &amp; <b>Co</b>&nbsp;&lt;VGC&gt;';
    const heading = "Pokémon 'Cup' &amp; <b>Co</b>&nbsp;&lt;VGC&gt;";
    const element = document.createElement('h2');
    element.innerHTML = source;
    expect(element.innerHTML).toBe(heading);
    const fetchPage = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (url) =>
      url === `${oldUrl}/0000001` ? `<h2>${source}</h2>` : fetchPage(url),
    );

    await importTournamentData();

    expect(createMock.mock.calls.map(([data]) => data.name)).toEqual([
      `${heading} - Masters`,
      `${heading} - Juniors`,
      "2027 New VGC 's Standings - December 4-6, 2026 - Masters",
      "2027 New VGC 's Standings - December 4-6, 2026 - Juniors",
      `${heading} - Seniors`,
    ]);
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

  it('matches punctuation, accents, case, and VG aliases to legacy tournaments', async () => {
    names.add(`${oldTitle} - Masters`);
    names.add(`${oldTitle} - Seniors`);
    names.add(`${oldTitle} - Juniors`);
    const fetchPage = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (url) =>
      url === `${newUrl}/`
        ? currentListing.replace('2026 San Juan VGC', '2026 SÁN-JUAN vg')
        : fetchPage(url),
    );

    await importTournamentData();
    expect(fetchMock).not.toHaveBeenCalledWith(
      `${newUrl}/RosterData/1000001.json`,
    );
    expect(createMock).toHaveBeenCalledTimes(2);
  });

  it('preserves previously imported new-source names when matching a legacy event', async () => {
    names.add("2026 SÁN-JUAN vg 's Standings - March 07, 2026 - Masters");
    names.add(`${oldTitle} - Juniors`);
    names.add(`${oldTitle} - Seniors`);
    const fetchPage = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (url) =>
      url === `${newUrl}/`
        ? currentListing.replace('2026 San Juan VGC', '2026 SÁN-JUAN vg')
        : fetchPage(url),
    );

    await importTournamentData();
    expect(createMock).toHaveBeenCalledTimes(2);
    expect(createMock.mock.calls.map(([data]) => data.name)).not.toContain(
      `${oldTitle} - Masters`,
    );
  });

  it('does not match similar names on different dates', async () => {
    names.add(`${oldTitle} - Masters`);
    names.add(`${oldTitle} - Seniors`);
    names.add(`${oldTitle} - Juniors`);
    const fetchPage = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (url) =>
      url === `${newUrl}/`
        ? currentListing.replace('March 07, 2026', 'March 08, 2026')
        : fetchPage(url),
    );

    await importTournamentData();
    expect(createMock.mock.calls.map(([data]) => data.name)).toContain(
      "2026 San Juan VGC 's Standings - March 08, 2026 - Masters",
    );
  });

  it('reports ambiguous normalized matches rather than guessing', async () => {
    const fetchPage = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (url) => {
      if (url === oldUrl) {
        return `${listing}<button onclick="location.href='0000002/'">2026 SAN-JUAN VG - March 7, 2026</button>`;
      }
      if (url === `${oldUrl}/0000002`) return `<h2>${oldTitle}</h2>`;
      return fetchPage(url);
    });

    await expect(importTournamentData()).rejects.toThrow(
      'Tournament import failed with 1 error(s)',
    );
    expect(mockSendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        body: 'Ambiguous legacy tournament match for 2026 San Juan VGC: 0000001, 0000002',
      }),
    );
    expect(fetchMock).not.toHaveBeenCalledWith(
      `${newUrl}/RosterData/1000001.json`,
    );
    expect(fetchMock).not.toHaveBeenCalledWith(`${oldUrl}/0000001`);
    expect(fetchMock).not.toHaveBeenCalledWith(`${oldUrl}/0000002`);
    expect(createMock).toHaveBeenCalledTimes(2);
  });

  it('skips legacy matches when multiple new events normalize to the same key', async () => {
    const fetchPage = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (url) =>
      url === `${newUrl}/`
        ? `${currentListing}<div class="tournament vg">
             <div class="title">2026 SAN-JUAN VG</div><div class="dates">March 7, 2026</div>
             <input name="id" value="1000003">
           </div>`
        : url === `${newUrl}/1000003`
          ? detail
          : fetchPage(url),
    );

    await expect(importTournamentData()).rejects.toThrow(
      'Tournament import failed with 2 error(s)',
    );
    expect(fetchMock).not.toHaveBeenCalledWith(`${oldUrl}/0000001`);
    expect(createMock).toHaveBeenCalledTimes(2);
  });

  it('skips ambiguous new events even without a legacy match', async () => {
    names.add(`${oldTitle} - Masters`);
    names.add(`${oldTitle} - Seniors`);
    names.add(`${oldTitle} - Juniors`);
    const fetchPage = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (url) =>
      url === `${newUrl}/`
        ? `${currentListing}<div class="tournament vg">
             <div class="title">2027 NEW VG</div><div class="dates">December 4, 2026</div>
             <input name="id" value="1000003">
           </div>`
        : fetchPage(url),
    );

    await expect(importTournamentData()).rejects.toThrow(
      'Tournament import failed with 2 error(s)',
    );
    expect(fetchMock).not.toHaveBeenCalledWith(`${newUrl}/1000002`);
    expect(fetchMock).not.toHaveBeenCalledWith(`${newUrl}/1000003`);
    expect(createMock).not.toHaveBeenCalled();
    expect(mockSendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        body: 'Ambiguous current tournament match for 2027 New VGC: 1000002\nAmbiguous current tournament match for 2027 NEW VG: 1000003',
      }),
    );
  });

  it('does not import legacy divisions covered by an imported combined event', async () => {
    names.add(`${oldTitle} - Masters`);
    const fetchPage = fetchMock.getMockImplementation()!;
    const senior = { ...roster[1], n: 'Senior', d: 'S' };
    fetchMock.mockImplementation(async (url) => {
      if (url === `${newUrl}/1000001`) {
        return '<div class="division"><input name="division" value="Junior-Senior"></div>';
      }
      if (url === `${newUrl}/RosterData/1000001.json`) {
        return JSON.stringify([...roster, senior]);
      }
      return fetchPage(url);
    });

    await importTournamentData();
    const createdNames = createMock.mock.calls.map(([data]) => data.name);
    expect(createdNames).toContain(`${oldTitle} - Seniors (Junior-Senior)`);
    expect(createdNames).not.toContain(`${oldTitle} - Juniors`);
    expect(createdNames).not.toContain(`${oldTitle} - Seniors`);
  });

  it('reports a combined event that overlaps existing legacy divisions', async () => {
    names.add(`${oldTitle} - Masters`);
    names.add(`${oldTitle} - Juniors`);
    names.add(`${oldTitle} - Seniors`);
    const fetchPage = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (url) =>
      url === `${newUrl}/1000001`
        ? '<div class="division"><input name="division" value="Junior-Senior"></div>'
        : fetchPage(url),
    );

    await expect(importTournamentData()).rejects.toThrow(
      'Tournament import failed with 1 error(s)',
    );
    expect(createMock.mock.calls.map(([data]) => data.name)).not.toContain(
      `${oldTitle} - Seniors (Junior-Senior)`,
    );
    expect(mockSendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        body: `Combined division ${oldTitle} - Seniors (Junior-Senior) overlaps existing individual divisions: ${oldTitle} - Juniors, ${oldTitle} - Seniors`,
      }),
    );
  });

  it('avoids combined and legacy duplicates of an existing new-source division', async () => {
    const currentJunior =
      "2026 San Juan VGC 's Standings - March 07, 2026 - Juniors";
    names.add(currentJunior);
    names.add(`${oldTitle} - Seniors`);
    names.add(`${oldTitle} - Masters`);
    const fetchPage = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (url) =>
      url === `${newUrl}/1000001`
        ? '<div class="division"><input name="division" value="Junior-Senior"></div>'
        : fetchPage(url),
    );

    await expect(importTournamentData()).rejects.toThrow(
      'Tournament import failed with 1 error(s)',
    );
    expect(createMock).toHaveBeenCalledTimes(2);
    expect(mockSendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        body: `Combined division ${oldTitle} - Seniors (Junior-Senior) overlaps existing individual divisions: ${currentJunior}, ${oldTitle} - Seniors`,
      }),
    );
  });

  it('does not backfill legacy divisions covered by an existing combined event', async () => {
    names.add(
      "2026 San Juan VGC 's Standings - March 07, 2026 - Seniors (Junior-Senior)",
    );
    names.add(`${oldTitle} - Masters`);
    const fetchPage = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (url) =>
      url === `${newUrl}/1000001`
        ? '<div class="division"><input name="division" value="Junior-Senior"></div>'
        : fetchPage(url),
    );

    await importTournamentData();
    expect(createMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).not.toHaveBeenCalledWith(
      `${newUrl}/RosterData/1000001.json`,
    );
  });

  it('imports combined junior-senior teams under seniors and recognizes Master', async () => {
    names.add(`${oldTitle} - Masters`);
    names.add(`${oldTitle} - Seniors`);
    names.add(`${oldTitle} - Juniors`);
    const fetchPage = fetchMock.getMockImplementation()!;
    const senior = { ...roster[1], n: 'Senior', d: 'S' };
    fetchMock.mockImplementation(async (url) => {
      if (url === `${newUrl}/1000002`) {
        return `
          <div class="division"><input name="division" value="Junior-Senior"></div>
          <div class="division"><input name="division" value="Master"></div>
        `;
      }
      if (url === `${newUrl}/RosterData/1000002.json`) {
        return JSON.stringify([...roster, senior]);
      }
      return fetchPage(url);
    });

    await importTournamentData();
    expect(createMock).toHaveBeenCalledTimes(2);
    const [combined, masters] = createMock.mock.calls.map(([data]) => data);
    expect(combined.name).toBe(
      "2027 New VGC 's Standings - December 4-6, 2026 - Seniors (Junior-Senior)",
    );
    expect(JSON.parse(combined.data)).toEqual([
      expect.objectContaining({ name: 'Junior' }),
      expect.objectContaining({ name: 'Senior' }),
    ]);
    expect(masters.name).toBe(
      "2027 New VGC 's Standings - December 4-6, 2026 - Masters",
    );
    expect(JSON.parse(masters.data)).toEqual([
      expect.objectContaining({ name: 'Master' }),
    ]);
    createMock.mockClear();
    await importTournamentData();
    expect(createMock).not.toHaveBeenCalled();
  });

  it('uses the highest division for a mixed card regardless of ordering', async () => {
    names.add(`${oldTitle} - Masters`);
    names.add(`${oldTitle} - Seniors`);
    names.add(`${oldTitle} - Juniors`);
    const fetchPage = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (url) =>
      url === `${newUrl}/1000002`
        ? '<div class="division"><input name="division" value="Master-Junior"></div>'
        : fetchPage(url),
    );
    await importTournamentData();
    expect(createMock.mock.calls[0][0].name).toBe(
      "2027 New VGC 's Standings - December 4-6, 2026 - Masters (Master-Junior)",
    );
    expect(JSON.parse(createMock.mock.calls[0][0].data)).toEqual([
      expect.objectContaining({ name: 'Master' }),
      expect.objectContaining({ name: 'Junior' }),
    ]);
  });

  it('reports unknown divisions and continues importing other divisions and tournaments', async () => {
    names.add(`${oldTitle} - Seniors`);
    names.add(`${oldTitle} - Juniors`);
    const fetchPage = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (url) =>
      url === `${newUrl}/1000001`
        ? `
          <div class="division"><input name="division" value="Other"></div>
          <div class="division"><input name="division" value="Junior-Unknown"></div>
          <div class="division"><input name="division" value="Masters"></div>
        `
        : fetchPage(url),
    );
    await expect(importTournamentData()).rejects.toThrow(
      'Tournament import failed with 2 error(s)',
    );
    expect(console.error).toHaveBeenCalledWith(
      'Unknown division Other for tournament 1000001',
    );
    expect(console.error).toHaveBeenCalledWith(
      'Unknown division Junior-Unknown for tournament 1000001',
    );
    expect(mockSendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        body: [
          'Unknown division Other for tournament 1000001',
          'Unknown division Junior-Unknown for tournament 1000001',
        ].join('\n'),
      }),
    );
    expect(createMock.mock.calls.map(([data]) => data.name)).toEqual([
      `${oldTitle} - Masters`,
      "2027 New VGC 's Standings - December 4-6, 2026 - Masters",
      "2027 New VGC 's Standings - December 4-6, 2026 - Juniors",
    ]);
    expect(releaseLock).toHaveBeenCalled();
  });

  it('skips fetching a roster when every division is unknown', async () => {
    names.add(`${oldTitle} - Masters`);
    names.add(`${oldTitle} - Seniors`);
    names.add(`${oldTitle} - Juniors`);
    const fetchPage = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (url) =>
      url === `${newUrl}/1000001`
        ? '<div class="division"><input name="division" value="Other"></div>'
        : fetchPage(url),
    );

    await expect(importTournamentData()).rejects.toThrow(
      'Tournament import failed with 1 error(s)',
    );
    expect(fetchMock).not.toHaveBeenCalledWith(
      `${newUrl}/RosterData/1000001.json`,
    );
    expect(createMock).toHaveBeenCalledTimes(2);
    expect(mockSendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        body: 'Unknown division Other for tournament 1000001',
      }),
    );
  });

  beforeAll(() => {
    jest.spyOn(PokemonClient.prototype, 'getPokemonById').mockResolvedValue({
      name: 'pikachu',
    } as Pokemon);
  });
});
