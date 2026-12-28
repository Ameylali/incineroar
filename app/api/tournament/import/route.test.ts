import { NextRequest } from 'next/server';

import { importTournamentData } from '@/src/actions/scrap';
import { TournamentImportInProgressError } from '@/src/db/tournament-import-lock';

import { GET } from './route';

jest.mock('next/server', () => ({
  NextRequest: class {
    headers: Map<string, string>;
    constructor(_url: string, init?: { headers?: Record<string, string> }) {
      this.headers = new Map(Object.entries(init?.headers ?? {}));
    }
  },
  NextResponse: {
    json: (body: object, init?: { status?: number }) => ({
      status: init?.status ?? 200,
      json: () => Promise.resolve(body),
    }),
  },
}));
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

  afterEach(() => {
    if (originalSecret === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = originalSecret;
    jest.restoreAllMocks();
  });

  it('rejects missing secrets and invalid authorization', async () => {
    delete process.env.CRON_SECRET;
    const request = new NextRequest('http://localhost/api/tournament/import', {
      headers: { authorization: 'Bearer undefined' },
    });
    expect((await GET(request)).status).toBe(401);
    process.env.CRON_SECRET = 'configured-secret';
    expect((await GET(request)).status).toBe(401);
    expect(importTournamentData).not.toHaveBeenCalled();
  });

  it('returns success, conflict, and failure statuses for authorized requests', async () => {
    process.env.CRON_SECRET = 'configured-secret';
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const request = new NextRequest('http://localhost/api/tournament/import', {
      headers: { authorization: 'Bearer configured-secret' },
    });

    jest.mocked(importTournamentData).mockResolvedValueOnce([]);
    expect((await GET(request)).status).toBe(200);
    jest
      .mocked(importTournamentData)
      .mockRejectedValueOnce(new TournamentImportInProgressError());
    expect((await GET(request)).status).toBe(409);
    jest
      .mocked(importTournamentData)
      .mockRejectedValueOnce(new Error('failed'));
    expect((await GET(request)).status).toBe(500);
  });

  it('passes the deployed function OIDC token to format guessing', async () => {
    process.env.CRON_SECRET = 'configured-secret';
    jest.mocked(importTournamentData).mockResolvedValueOnce([]);
    const request = new NextRequest('http://localhost/api/tournament/import', {
      headers: {
        authorization: 'Bearer configured-secret',
        'x-vercel-oidc-token': 'test-oidc-token',
      },
    });
    expect((await GET(request)).status).toBe(200);
    expect(importTournamentData).toHaveBeenCalledWith({
      aiGatewayToken: 'test-oidc-token',
    });
  });
});
