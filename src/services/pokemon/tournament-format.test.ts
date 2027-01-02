import TournamentFormatService, {
  formatKey,
  tournamentFormatOf,
} from './tournament-format';

describe('deterministic tournament format guessing', () => {
  const onError = jest.fn();
  const event = { title: '2027 Regional Championships', date: '' };
  let service: TournamentFormatService;

  beforeEach(() => {
    onError.mockReset();
    service = new TournamentFormatService({ onError });
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  it.each([
    ['January 31, 2023', 'reg a'],
    ['February 1, 2023', 'reg b'],
    ['January 3, 2024', 'reg e'],
    ['January 4, 2024', 'reg f'],
    ['December 31, 2024', 'reg h'],
    ['January 6, 2025', 'reg g'],
    ['March 7-8, 2026', 'reg i'],
    ['October 31-November 1, 2026', 'reg m-c'],
    ['June 16, 2026', 'reg m-b'],
    ['December 1, 2026', 'reg m-c'],
    ['February 29, 2020', 'vgc 2020 series 2'],
    ['December 31-January 1, 2021', 'vgc 2020 series 7'],
    ['January 1, 2021', 'vgc 2021 series 7'],
    ['September 1, 2022', 'vgc 2022 series 13'],
  ])('uses the event start date %s to determine %s', async (date, format) => {
    expect(await service.guess({ ...event, date })).toBe(format);
    expect(onError).not.toHaveBeenCalled();
  });

  it.each([
    ['December 4-6, 2026', 'no matching format window'],
    ['September 5, 2026', 'no matching format window'],
    ['November 2026', 'invalid tournament date'],
    ['February 29, 2023', 'invalid tournament date'],
    ['March 10-2, 2026', 'invalid tournament date'],
    ['April 30-May 32, 2026', 'invalid tournament date'],
    ['Notamonth 1, 2026', 'invalid tournament date'],
  ])('reports %s and continues when %s', async (date, reason) => {
    expect(await service.guess({ ...event, date })).toBe('unknown');
    expect(onError).toHaveBeenCalledWith(
      expect.stringContaining(`${date}): ${reason}`),
    );
    expect(await service.guess({ ...event, date: 'March 7, 2026' })).toBe(
      'reg i',
    );
  });

  it('handles more than twenty events without credentials or network calls', async () => {
    const originalFetch = Object.getOwnPropertyDescriptor(globalThis, 'fetch');
    const fetch = jest.fn();
    Object.defineProperty(globalThis, 'fetch', {
      value: fetch,
      configurable: true,
    });
    try {
      for (let index = 0; index < 25; index++) {
        expect(await service.guess({ ...event, date: 'March 7, 2026' })).toBe(
          'reg i',
        );
      }
      expect(fetch).not.toHaveBeenCalled();
      expect(onError).not.toHaveBeenCalled();
    } finally {
      if (originalFetch)
        Object.defineProperty(globalThis, 'fetch', originalFetch);
      else Reflect.deleteProperty(globalThis, 'fetch');
    }
  });

  it('propagates cancellation without reporting a format error', async () => {
    const controller = new AbortController();
    const reason = new Error('Cancelled');
    controller.abort(reason);
    service = new TournamentFormatService({
      onError,
      signal: controller.signal,
    });
    await expect(
      service.guess({ ...event, date: 'March 7, 2026' }),
    ).rejects.toBe(reason);
    expect(onError).not.toHaveBeenCalled();
  });
});

describe('formatKey', () => {
  it.each([
    'reg m-d',
    'Reg M-D',
    ' reg  md ',
    'Regulation Set M-D',
    'regulation m-d',
  ])('reads %p as Regulation M-D', (format) => {
    expect(formatKey(format)).toBe(formatKey('reg m-d'));
  });

  it('tells formats apart', () => {
    expect(formatKey('reg m-d')).not.toBe(formatKey('reg m-c'));
    expect(formatKey('vgc 2024 series 1')).not.toBe(
      formatKey('vgc 2024 series 12'),
    );
  });
});

describe('tournamentFormatOf', () => {
  it.each([
    ['[Gen 9] VGC 2025 Reg I (Bo3)', 'reg i'],
    ['[Gen 9 Champions] VGC 2026 Reg M-A', 'reg m-a'],
    ['Regulation Set M-D', 'reg m-d'],
    ['Regulation I', 'reg i'],
  ])('files %p under %p', (format, tournaments) => {
    expect(formatKey(tournamentFormatOf(format))).toBe(formatKey(tournaments));
  });

  it('keeps a format that names no regulation', () => {
    expect(tournamentFormatOf('VGC 2024 Series 12')).toBe('VGC 2024 Series 12');
    expect(tournamentFormatOf('[Gen 9] Random Battle')).toBe(
      '[Gen 9] Random Battle',
    );
  });
});
