import { revalidateTag } from 'next/cache';
import { NextRequest } from 'next/server';

import { importTournamentData } from '@/src/actions/scrap';
import { TournamentImportInProgressError } from '@/src/db/tournament-import-lock';

import { GET } from './route';

jest.mock('next/server', () => ({
  NextRequest: class {
    headers: Map<string, string>;
    signal: AbortSignal;
    constructor(
      _url: string,
      init?: { headers?: Record<string, string>; signal?: AbortSignal },
    ) {
      this.headers = new Map(Object.entries(init?.headers ?? {}));
      this.signal = init?.signal ?? new AbortController().signal;
    }
  },
  NextResponse: {
    json: (body: object, init?: { status?: number }) => ({
      status: init?.status ?? 200,
      json: () => Promise.resolve(body),
    }),
  },
}));
jest.mock('next/cache', () => ({ revalidateTag: jest.fn() }));
jest.mock('../../../../src/actions/scrap', () => ({
  importTournamentData: jest.fn(),
}));
jest.mock('../../../../src/actions/error-handlers', () => ({
  baseErrorHandler: () => ({ status: 500 }),
}));
jest.mock('../../../../src/db/tournament-import-lock', () => ({
  TournamentImportInProgressError: class extends Error {
    constructor() {
      super('Another tournament import is already running');
    }
  },
}));

describe('scheduled tournament import route', () => {
  const originalSecret = process.env.CRON_SECRET;
  const importMock = jest.mocked(importTournamentData);
  const sigtermListeners = new Set<() => void>();

  const authorizedRequest = (signal?: AbortSignal) =>
    new NextRequest('http://localhost/api/tournament/import', {
      headers: { authorization: 'Bearer configured-secret' },
      signal,
    });
  const importSignal = () => importMock.mock.calls[0][0]?.signal;
  const expectCleanedUp = () => {
    expect(jest.getTimerCount()).toBe(0);
    expect(sigtermListeners.size).toBe(0);
  };

  beforeEach(() => {
    jest.useFakeTimers();
    sigtermListeners.clear();
    process.env.CRON_SECRET = 'configured-secret';
    importMock.mockImplementation(
      ({ signal } = {}) =>
        new Promise((_resolve, reject) => {
          signal?.addEventListener(
            'abort',
            () => reject(new Error('Mock import cancelled')),
            { once: true },
          );
        }),
    );
    jest.spyOn(process, 'once').mockImplementation((event, listener) => {
      if (event === 'SIGTERM') sigtermListeners.add(listener);
      return process;
    });
    jest.spyOn(process, 'off').mockImplementation((event, listener) => {
      if (event === 'SIGTERM') sigtermListeners.delete(listener);
      return process;
    });
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    if (originalSecret === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = originalSecret;
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it('rejects missing secrets and invalid authorization', async () => {
    delete process.env.CRON_SECRET;
    const request = new NextRequest('http://localhost/api/tournament/import', {
      headers: { authorization: 'Bearer undefined' },
    });
    expect((await GET(request)).status).toBe(401);
    process.env.CRON_SECRET = 'configured-secret';
    expect((await GET(request)).status).toBe(401);
    expect(importMock).not.toHaveBeenCalled();
    expect(revalidateTag).not.toHaveBeenCalled();
    expectCleanedUp();
  });

  it('returns success, conflict, and failure statuses for authorized requests', async () => {
    importMock.mockResolvedValueOnce([]);
    expect((await GET(authorizedRequest())).status).toBe(200);
    expect(revalidateTag).toHaveBeenCalledWith('tournaments', { expire: 0 });
    importMock.mockRejectedValueOnce(new TournamentImportInProgressError());
    expect((await GET(authorizedRequest())).status).toBe(409);
    importMock.mockRejectedValueOnce(new Error('failed'));
    expect((await GET(authorizedRequest())).status).toBe(500);
    expectCleanedUp();
  });

  it('stops the import 30 seconds before the time limit', async () => {
    const response = GET(authorizedRequest());

    await jest.advanceTimersByTimeAsync(269_999);
    expect(importSignal()?.aborted).toBe(false);
    await jest.advanceTimersByTimeAsync(1);
    expect(importSignal()?.reason).toEqual(
      new Error('Stopped 30 seconds before the 300-second time limit'),
    );

    const result = await response;
    expect(result.status).toBe(503);
    await expect(result.json()).resolves.toEqual({
      message:
        'Tournament import stopped before it finished; run it again to continue',
    });
    // It may have saved some tournaments before it stopped
    expect(revalidateTag).toHaveBeenCalledWith('tournaments', { expire: 0 });
    expectCleanedUp();
  });

  it('stops the import when the server receives SIGTERM', async () => {
    const response = GET(authorizedRequest());

    expect(sigtermListeners.size).toBe(1);
    sigtermListeners.forEach((listener) => listener());
    expect(importSignal()?.reason).toEqual(
      new Error('Stopped because the server is shutting down'),
    );

    expect((await response).status).toBe(503);
    expectCleanedUp();
  });

  it('stops the import when the request is aborted', async () => {
    const request = new AbortController();
    const response = GET(authorizedRequest(request.signal));

    request.abort();
    expect(importSignal()?.aborted).toBe(true);

    expect((await response).status).toBe(503);
    expectCleanedUp();
  });
});
