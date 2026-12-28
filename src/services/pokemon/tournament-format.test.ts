import TournamentFormatService from './tournament-format';

const event = {
  title: '2027 Las Vegas VGC Regional Championships',
  date: 'December 4-6, 2026',
};
const fetchMock = jest.fn<
  Promise<{
    ok: boolean;
    status: number;
    json: () => Promise<unknown>;
  }>,
  [url: string, options?: RequestInit]
>();
const originalFetch = Object.getOwnPropertyDescriptor(globalThis, 'fetch');
const catalogResponse = {
  ok: true,
  status: 200,
  json: () =>
    Promise.resolve({
      data: [
        {
          id: 'nvidia/nemotron-3.5-lightning-free',
          pricing: { input: '0', output: '0' },
        },
      ],
    }),
};

describe('educated tournament format guessing', () => {
  beforeAll(() =>
    Object.defineProperty(globalThis, 'fetch', {
      value: fetchMock,
      writable: true,
      configurable: true,
    }),
  );
  afterAll(() => {
    if (originalFetch)
      Object.defineProperty(globalThis, 'fetch', originalFetch);
    else Reflect.deleteProperty(globalThis, 'fetch');
  });
  beforeEach(() => {
    fetchMock.mockReset().mockImplementation((url) =>
      Promise.resolve(
        url.endsWith('/models')
          ? catalogResponse
          : {
              ok: true,
              status: 200,
              json: () =>
                Promise.resolve({
                  choices: [
                    {
                      message: {
                        content: JSON.stringify({
                          format: 'Reg H',
                          reason: 'A plausible ruleset for this event date.',
                        }),
                      },
                    },
                  ],
                }),
            },
      ),
    );
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  it('accepts an educated guess without confidence or verified sources', async () => {
    const onError = jest.fn();
    const service = new TournamentFormatService({
      token: 'test-token',
      onError,
    });
    expect(await service.guess(event)).toBe('reg h');
    expect(onError).not.toHaveBeenCalled();
    const [url, options] = fetchMock.mock.calls[1];
    expect(url).toBe('https://ai-gateway.vercel.sh/v1/chat/completions');
    if (typeof options?.body !== 'string')
      throw new Error('Expected JSON request body');
    const body: unknown = JSON.parse(options.body);
    expect(body).toMatchObject({
      model: 'nvidia/nemotron-3.5-lightning-free',
      messages: [
        { role: 'system' },
        { role: 'user', content: JSON.stringify(event) },
      ],
      response_format: { type: 'json_schema' },
    });
  });

  it('reports missing credentials only once without making requests', async () => {
    const onError = jest.fn();
    const service = new TournamentFormatService({ onError });
    expect(await service.guess(event)).toBe('unknown');
    expect(await service.guess(event)).toBe('unknown');
    expect(fetchMock).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('propagates cancellation during inference without reporting an AI failure', async () => {
    const controller = new AbortController();
    const reason = new Error('Cancelled');
    fetchMock
      .mockResolvedValueOnce(catalogResponse)
      .mockImplementationOnce((_url, options) => {
        controller.abort(reason);
        expect(options?.signal?.aborted).toBe(true);
        return Promise.reject(reason);
      });
    const onError = jest.fn();
    const service = new TournamentFormatService({
      token: 'test-token',
      signal: controller.signal,
      onError,
    });

    await expect(service.guess(event)).rejects.toBe(reason);
    expect(onError).not.toHaveBeenCalled();
  });

  it('reports an unknown guess with its reason and continues guessing', async () => {
    fetchMock.mockResolvedValueOnce(catalogResponse).mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: () =>
        Promise.resolve({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  format: 'unknown',
                  reason:
                    'The event date does not suggest a plausible ruleset.',
                }),
              },
            },
          ],
        }),
    });
    const onError = jest.fn();
    const service = new TournamentFormatService({
      token: 'test-token',
      onError,
    });
    expect(await service.guess(event)).toBe('unknown');
    expect(onError).toHaveBeenCalledWith(
      expect.stringContaining(
        'The event date does not suggest a plausible ruleset.',
      ),
    );
    expect(await service.guess({ ...event, title: 'Another tournament' })).toBe(
      'reg h',
    );
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it.each([401, 402, 403, 429])(
    'stops further requests after HTTP %s',
    async (status) => {
      fetchMock.mockResolvedValueOnce(catalogResponse).mockResolvedValueOnce({
        ok: false,
        status,
        json: () => Promise.resolve({}),
      });
      const onError = jest.fn();
      const service = new TournamentFormatService({
        token: 'test-token',
        onError,
      });
      expect(await service.guess(event)).toBe('unknown');
      expect(await service.guess(event)).toBe('unknown');
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(onError).toHaveBeenCalledWith(
        expect.stringContaining(`HTTP ${status}`),
      );
    },
  );

  it('reports invalid model responses and continues with other events', async () => {
    fetchMock.mockResolvedValueOnce(catalogResponse);
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: () =>
        Promise.resolve({
          choices: [
            {
              message: {
                content: '{"format":"OU","reason":"Not a VGC format"}',
              },
            },
          ],
        }),
    });
    const onError = jest.fn();
    const service = new TournamentFormatService({
      token: 'test-token',
      onError,
    });
    expect(await service.guess(event)).toBe('unknown');
    expect(await service.guess({ ...event, title: 'Another tournament' })).toBe(
      'reg h',
    );
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('reports request timeouts instead of aborting the import', async () => {
    fetchMock
      .mockResolvedValueOnce(catalogResponse)
      .mockRejectedValueOnce(new Error('Request timed out'));
    const onError = jest.fn();
    const service = new TournamentFormatService({
      token: 'test-token',
      onError,
    });
    expect(await service.guess(event)).toBe('unknown');
    expect(onError).toHaveBeenCalledWith(
      expect.stringContaining('Request timed out'),
    );
  });

  it('limits a run to twenty requests and defers remaining guesses', async () => {
    const onError = jest.fn();
    const service = new TournamentFormatService({
      token: 'test-token',
      onError,
    });
    for (let index = 0; index < 20; index++) {
      expect(await service.guess(event)).toBe('reg h');
    }
    expect(await service.guess(event)).toBe('unknown');
    expect(await service.guess(event)).toBe('unknown');
    expect(fetchMock).toHaveBeenCalledTimes(21);
    expect(console.warn).toHaveBeenCalledTimes(1);
    expect(onError).not.toHaveBeenCalled();
  });

  it('stops spending time on AI after sixty seconds', async () => {
    let now = 0;
    jest.spyOn(Date, 'now').mockImplementation(() => {
      const result = now;
      now += 20_000;
      return result;
    });
    const service = new TournamentFormatService({
      token: 'test-token',
      onError: jest.fn(),
    });
    for (let index = 0; index < 3; index++)
      expect(await service.guess(event)).toBe('reg h');
    expect(await service.guess(event)).toBe('unknown');
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it.each([
    { input: '0.0001', output: '0' },
    { input: '0', output: '0.0001' },
    { input: '', output: '0' },
  ])(
    'does not send inference requests when zero pricing cannot be confirmed: %j',
    async (pricing) => {
      fetchMock.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () =>
          Promise.resolve({
            data: [{ id: 'nvidia/nemotron-3.5-lightning-free', pricing }],
          }),
      });
      const onError = jest.fn();
      const service = new TournamentFormatService({
        token: 'test-token',
        onError,
      });
      expect(await service.guess(event)).toBe('unknown');
      expect(await service.guess(event)).toBe('unknown');
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(onError).toHaveBeenCalledTimes(1);
    },
  );
});
