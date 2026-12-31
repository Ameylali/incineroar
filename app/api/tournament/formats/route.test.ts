/**
 * @jest-environment node
 */
import { NextRequest } from 'next/server';

import { UnauthenticatedError, verifyUserAuth } from '@/src/actions/auth';
import { clearCache } from '@/src/test-utils/next-cache';
import { expireTournamentReads } from '@/src/utils/tournament-cache';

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
jest.mock('next/cache', () =>
  jest.requireActual<typeof import('../../../../src/test-utils/next-cache')>(
    '../../../../src/test-utils/next-cache',
  ),
);

const listFormats = async () => {
  const response = await GET(
    new NextRequest('http://localhost/api/tournament/formats'),
  );
  return { status: response.status, body: (await response.json()) as unknown };
};

describe('GET /api/tournament/formats', () => {
  const authMock = jest.mocked(verifyUserAuth);

  beforeEach(clearCache);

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

  it('lists the formats again once tournaments change', async () => {
    authMock.mockResolvedValue({ id: '1', username: 'ash', role: 'user' });
    mockGetFormats.mockResolvedValue([]);
    await listFormats();

    expireTournamentReads();
    await listFormats();

    expect(mockGetFormats).toHaveBeenCalledTimes(2);
  });
});
