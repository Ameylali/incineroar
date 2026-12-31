/**
 * @jest-environment node
 */
import { NextRequest } from 'next/server';

import { UnauthenticatedError, verifyUserAuth } from '@/src/actions/auth';

import { GET } from './route';

const mockGetFormats = jest.fn();
// the real module pulls in jose, which only ships ES modules
jest.mock('../../../../src/actions/auth', () => ({
  UnauthenticatedError: class UnauthenticatedError extends Error {},
  UnauthorizedError: class UnauthorizedError extends Error {},
  verifyUserAuth: jest.fn(),
}));
jest.mock('../../../../src/db/DBConnection', () => ({
  __esModule: true,
  default: { connect: jest.fn() },
}));
jest.mock('../../../../src/db/models/tournament', () => ({
  __esModule: true,
  default: class {
    getFormats = mockGetFormats;
  },
  TournamentNotFoundError: class TournamentNotFoundError extends Error {},
}));
// Next's cache keeps a result per arguments; the integration test can only
// run it as a plain function
jest.mock('next/cache', () => {
  const results = new Map<string, unknown>();
  return {
    unstable_cache:
      (fn: (...args: unknown[]) => unknown) =>
      (...args: unknown[]) => {
        const key = JSON.stringify(args);
        if (!results.has(key)) results.set(key, fn(...args));
        return results.get(key);
      },
  };
});

const listFormats = async () => {
  const response = await GET(
    new NextRequest('http://localhost/api/tournament/formats'),
  );
  return { status: response.status, body: (await response.json()) as unknown };
};

describe('GET /api/tournament/formats', () => {
  const authMock = jest.mocked(verifyUserAuth);

  it('lists nothing for a request without a session', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    authMock.mockRejectedValueOnce(new UnauthenticatedError());

    expect(await listFormats()).toEqual({
      status: 401,
      body: { message: 'User not authenticaded' },
    });
    expect(mockGetFormats).not.toHaveBeenCalled();
  });

  it('reads the formats once and then serves them from the cache', async () => {
    authMock.mockResolvedValue({ id: '1', username: 'ash', role: 'user' });
    const formats = [{ format: 'Reg M-D', tournaments: 2 }];
    mockGetFormats.mockResolvedValue(formats);

    expect(await listFormats()).toEqual({ status: 200, body: { formats } });
    expect(await listFormats()).toEqual({ status: 200, body: { formats } });
    expect(mockGetFormats).toHaveBeenCalledTimes(1);
  });
});
