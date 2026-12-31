import {
  MAX_BATTLE_LOG_LENGTH,
  MAX_REPLAY_LINKS_PER_IMPORT,
} from '@/src/constants/training-limits';

import {
  fetchReplayBattles,
  getReplayId,
  parseReplayLinks,
  replayName,
} from './replayLinks';

const ID = 'gen9vgc2025regi-2736621563';

describe('getReplayId', () => {
  it.each([
    `https://replay.pokemonshowdown.com/${ID}`,
    `http://replay.pokemonshowdown.com/${ID}`,
    `replay.pokemonshowdown.com/${ID}`,
    `https://replay.pokemonshowdown.com/${ID}/`,
    `https://replay.pokemonshowdown.com/${ID}?p2#t5`,
    `https://replay.pokemonshowdown.com/${ID}.json`,
    `https://replay.pokemonshowdown.com/${ID}.log`,
    `https://REPLAY.pokemonshowdown.com/${ID.toUpperCase()}`,
  ])('reads %s', (link) => {
    expect(getReplayId(link)).toBe(ID);
  });

  it('keeps the password of a private replay and the server', () => {
    expect(
      getReplayId(
        'https://replay.pokemonshowdown.com/smogtours-gen9ou-1-abc123pw',
      ),
    ).toBe('smogtours-gen9ou-1-abc123pw');
  });

  it.each([
    `https://example.com/${ID}`,
    `https://replay.pokemonshowdown.com.example.com/${ID}`,
    `https://pokemonshowdown.com/replay/${ID}`,
    `https://replay.pokemonshowdown.com:8443/${ID}`,
    `https://user@replay.pokemonshowdown.com/${ID}`,
    `https://replay.pokemonshowdown.com/formats/${ID}`,
    `https://replay.pokemonshowdown.com/${ID}%2F..%2Fsearch`,
    'https://replay.pokemonshowdown.com/search',
    'https://replay.pokemonshowdown.com/',
    `https://replay.pokemonshowdown.com/${'a'.repeat(150)}-1`,
    'javascript:alert(1)',
    'not a link',
  ])('rejects %s', (link) => {
    expect(getReplayId(link)).toBeUndefined();
  });
});

describe('parseReplayLinks', () => {
  const link = (id: string) => `https://replay.pokemonshowdown.com/${id}`;

  it('reads one link per line, skipping blank lines and repeats', () => {
    expect(
      parseReplayLinks(
        [link('gen9-1'), '', `  ${link('gen9-2')}  `, link('gen9-1')].join(
          '\r\n',
        ),
      ),
    ).toEqual({
      links: [
        { line: 1, id: 'gen9-1' },
        { line: 3, id: 'gen9-2' },
      ],
    });
    expect(parseReplayLinks()).toEqual({ links: [] });
  });

  it('names the lines that are not replay links', () => {
    expect(parseReplayLinks(`${link('gen9-1')}\nnope`).error).toBe(
      'Line 2 is not a replay link',
    );
    expect(parseReplayLinks(`nope\n${link('gen9-1')}\nnope`).error).toBe(
      'Lines 1, 3 are not replay links',
    );
  });

  it(`accepts at most ${MAX_REPLAY_LINKS_PER_IMPORT} links`, () => {
    const links = (count: number) =>
      Array.from({ length: count }, (_, index) => link(`gen9-${index}`)).join(
        '\n',
      );

    expect(parseReplayLinks(links(MAX_REPLAY_LINKS_PER_IMPORT)).error).toBe(
      undefined,
    );
    expect(parseReplayLinks(links(MAX_REPLAY_LINKS_PER_IMPORT + 1)).error).toBe(
      `Import at most ${MAX_REPLAY_LINKS_PER_IMPORT} links at a time`,
    );
  });
});

// noon UTC is the same day in every time zone from UTC-11 to UTC+11
const uploadtime = Date.UTC(2026, 11, 30, 12) / 1000;
const replay = {
  id: ID,
  format: '[Gen 9] VGC 2025 Reg I',
  players: ['Jay Why 96', 'scrubblord22'],
  log: '|player|p1|Jay Why 96|1|\n|player|p2|scrubblord22|2|\n|turn|1',
  uploadtime,
  private: 0,
};

describe('replayName', () => {
  it('names the battle like a downloaded replay', () => {
    expect(replayName(replay)).toBe(
      'Gen9VGC2025RegI-2026-12-30-jaywhy96-scrubblord22',
    );
  });

  it('fits the battle name limit', () => {
    expect(
      replayName({ ...replay, players: ['a'.repeat(60), 'b'.repeat(60)] }),
    ).toHaveLength(100);
  });
});

describe('fetchReplayBattles', () => {
  const fetchMock = jest.fn<
    Promise<Partial<Response>>,
    [string, RequestInit]
  >();
  const answer = (status: number, body?: unknown) =>
    Promise.resolve({
      ok: status >= 200 && status < 300,
      status,
      json: () =>
        body === undefined
          ? Promise.reject(new SyntaxError('Unexpected end of JSON input'))
          : Promise.resolve(body),
    });
  const links = (count: number) =>
    Array.from({ length: count }, (_, index) => ({
      line: index + 1,
      id: `gen9-${index + 1}`,
    }));

  beforeAll(() => {
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  afterAll(() => {
    // jsdom has no fetch of its own
    delete (global as { fetch?: unknown }).fetch;
  });

  beforeEach(() => fetchMock.mockReset());

  it('asks Showdown for the JSON of each replay, without cookies', async () => {
    fetchMock.mockReturnValue(answer(200, replay));

    await fetchReplayBattles(links(2), '', new AbortController().signal);

    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      'https://replay.pokemonshowdown.com/gen9-1.json',
      'https://replay.pokemonshowdown.com/gen9-2.json',
    ]);
    expect(fetchMock.mock.calls[0][1]).toMatchObject({
      credentials: 'omit',
      redirect: 'error',
    });
  });

  it('builds the battle the form sends', async () => {
    fetchMock.mockReturnValue(answer(200, replay));

    const result = await fetchReplayBattles(
      [{ line: 1, id: `${ID}-abc123pw` }],
      'Scrubb Lord 22',
      new AbortController().signal,
    );

    expect(result).toEqual({
      battles: [
        {
          name: 'Gen9VGC2025RegI-2026-12-30-jaywhy96-scrubblord22',
          data: '|player|p1|Jay Why 96|1|\r\n|player|p2|scrubblord22|2|\r\n|turn|1',
          playerTag: 'p2',
          notes: `[Showdown replay](https://replay.pokemonshowdown.com/${ID}-abc123pw)`,
        },
      ],
      errors: [],
    });
  });

  it('reports each link that failed, by line', async () => {
    fetchMock
      .mockReturnValueOnce(answer(200, replay))
      .mockReturnValueOnce(answer(404))
      .mockReturnValueOnce(answer(503))
      .mockReturnValueOnce(Promise.reject(new TypeError('Failed to fetch')))
      .mockReturnValueOnce(answer(200))
      .mockReturnValueOnce(answer(200, [replay]))
      .mockReturnValueOnce(answer(200, { ...replay, players: ['solo'] }))
      .mockReturnValueOnce(
        answer(200, { ...replay, log: 'x'.repeat(MAX_BATTLE_LOG_LENGTH + 1) }),
      );

    const result = await fetchReplayBattles(
      links(8),
      '',
      new AbortController().signal,
    );

    expect(result.battles).toHaveLength(1);
    expect(result.errors).toEqual([
      'Line 2: replay not found',
      'Line 3: Showdown answered with error 503',
      'Line 4: could not reach Showdown',
      'Line 5: not a replay',
      'Line 6: not a replay',
      'Line 7: not a replay',
      `Line 8: the battle log is longer than ${MAX_BATTLE_LOG_LENGTH} characters`,
    ]);
  });

  it('says Showdown did not answer when the import gives up', async () => {
    const controller = new AbortController();
    fetchMock.mockImplementation((_url, { signal }) => {
      return new Promise((_resolve, reject) => {
        signal?.addEventListener('abort', () =>
          reject(new DOMException('Aborted', 'AbortError')),
        );
      });
    });

    const fetching = fetchReplayBattles(links(1), '', controller.signal);
    controller.abort();

    expect(await fetching).toEqual({
      battles: [],
      errors: ['Line 1: Showdown did not answer in time'],
    });
  });
});
