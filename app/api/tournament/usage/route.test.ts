/**
 * @jest-environment node
 */
import { NextRequest } from 'next/server';

import { UnauthenticatedError, verifyUserAuth } from '@/src/actions/auth';

import { GET } from './route';

const mockGetTeamsOfFormat = jest.fn();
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
    getTeamsOfFormat = mockGetTeamsOfFormat;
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

const usageOf = async (format: string) => {
  const response = await GET(
    new NextRequest(
      `http://localhost/api/tournament/usage?format=${encodeURIComponent(format)}`,
    ),
  );
  return { status: response.status, body: (await response.json()) as unknown };
};

describe('GET /api/tournament/usage', () => {
  const authMock = jest.mocked(verifyUserAuth);

  it('ranks a format once, however it is typed', async () => {
    authMock.mockResolvedValue({ id: '1', username: 'ash', role: 'user' });
    mockGetTeamsOfFormat.mockResolvedValue({
      tournaments: 1,
      teams: ['Garchomp @ Choice Scarf\nAbility: Rough Skin\n- Protect', ''],
    });
    const ranking = {
      tournaments: 1,
      teams: 2,
      pokemon: [
        {
          species: 'garchomp',
          usage: 0.5,
          builds: [{ item: 'Choice Scarf', share: 1 }],
        },
      ],
    };

    expect(await usageOf('Reg M-D')).toEqual({ status: 200, body: ranking });
    expect(await usageOf('regulation set m-d')).toEqual({
      status: 200,
      body: ranking,
    });
    expect(mockGetTeamsOfFormat).toHaveBeenCalledTimes(1);
  });

  it('ranks nothing for a request without a session', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    authMock.mockRejectedValue(new UnauthenticatedError());

    expect(await usageOf('Reg M-C')).toEqual({
      status: 401,
      body: { message: 'User not authenticaded' },
    });
    expect(mockGetTeamsOfFormat).not.toHaveBeenCalled();
  });
});
