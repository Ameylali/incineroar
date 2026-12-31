/**
 * @jest-environment node
 */
import { NextRequest } from 'next/server';

import { UnauthenticatedError, verifyUserAuth } from '@/src/actions/auth';
import { getCachedFormatUsage } from '@/src/actions/tournament';

import { GET } from './route';

// the real module pulls in jose, which only ships ES modules
jest.mock('../../../../src/actions/auth', () => ({
  UnauthenticatedError: class UnauthenticatedError extends Error {},
  UnauthorizedError: class UnauthorizedError extends Error {},
  verifyUserAuth: jest.fn(),
}));
jest.mock('../../../../src/actions/tournament', () => ({
  getCachedFormatUsage: jest.fn(),
}));
jest.mock('../../../../src/db/DBConnection', () => ({
  __esModule: true,
  default: { connect: jest.fn() },
}));

const usageOf = async (format: string) => {
  const response = await GET(
    new NextRequest(
      `http://localhost/api/tournament/usage?format=${encodeURIComponent(format)}`,
    ),
  );
  return { status: response.status, body: (await response.json()) as unknown };
};

describe('GET /api/tournament/usage', () => {
  const ranking = { tournaments: 1, teams: 2, pokemon: [] };
  const authMock = jest.mocked(verifyUserAuth);
  const usageMock = jest.mocked(getCachedFormatUsage);

  beforeEach(() => {
    usageMock.mockResolvedValue(ranking);
  });

  // the integration test runs Next's cache as a plain function
  it('serves the cached ranking of the format as typed', async () => {
    authMock.mockResolvedValue({ id: '1', username: 'ash', role: 'user' });

    expect(await usageOf('Reg M-D')).toEqual({ status: 200, body: ranking });
    expect(usageMock).toHaveBeenCalledWith('Reg M-D');
  });

  it('ranks nothing for a request without a session', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    authMock.mockRejectedValue(new UnauthenticatedError());

    expect(await usageOf('Reg M-D')).toEqual({
      status: 401,
      body: { message: 'User not authenticaded' },
    });
    expect(usageMock).not.toHaveBeenCalled();
  });
});
