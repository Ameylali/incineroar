/**
 * @jest-environment node
 */
import { NextRequest } from 'next/server';

import { UnauthenticatedError, verifyUserAuth } from '@/src/actions/auth';
import { clearCache } from '@/src/test-utils/next-cache';
import { expireTournamentReads } from '@/src/utils/tournament-cache';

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
jest.mock('next/cache', () =>
  jest.requireActual<typeof import('../../../../src/test-utils/next-cache')>(
    '../../../../src/test-utils/next-cache',
  ),
);

const commonSetsOf = async (format: string) => {
  const response = await GET(
    new NextRequest(
      `http://localhost/api/tournament/common-sets?format=${encodeURIComponent(format)}`,
    ),
  );
  return { status: response.status, body: (await response.json()) as unknown };
};

describe('GET /api/tournament/common-sets', () => {
  const authMock = jest.mocked(verifyUserAuth);

  beforeEach(clearCache);

  it('reads a format once, however it is typed', async () => {
    authMock.mockResolvedValue({ id: '1', username: 'ash', role: 'user' });
    mockGetTeamsOfFormat.mockResolvedValue({
      tournaments: 1,
      teams: [
        'Garchomp @ Choice Scarf\nAbility: Rough Skin\nTera Type: Steel\n- Earthquake',
        '',
      ],
    });
    const sets = {
      tournaments: 1,
      teams: 2,
      sets: [
        {
          species: 'garchomp',
          teams: 1,
          items: [{ value: 'Choice Scarf', share: 1 }],
          abilities: [{ value: 'Rough Skin', share: 1 }],
          teraTypes: [{ value: 'Steel', share: 1 }],
          moves: [{ value: 'Earthquake', share: 1 }],
        },
      ],
    };

    expect(await commonSetsOf('Reg M-D')).toEqual({ status: 200, body: sets });
    expect(await commonSetsOf('regulation set m-d')).toEqual({
      status: 200,
      body: sets,
    });
    expect(mockGetTeamsOfFormat).toHaveBeenCalledTimes(1);
  });

  it('reads a format again once tournaments change', async () => {
    authMock.mockResolvedValue({ id: '1', username: 'ash', role: 'user' });
    mockGetTeamsOfFormat.mockResolvedValue({ tournaments: 0, teams: [] });
    await commonSetsOf('Reg M-D');

    expireTournamentReads();
    await commonSetsOf('Reg M-D');

    expect(mockGetTeamsOfFormat).toHaveBeenCalledTimes(2);
  });

  it('reads nothing for a request without a session', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    authMock.mockRejectedValue(new UnauthenticatedError());

    expect(await commonSetsOf('Reg M-C')).toEqual({
      status: 401,
      body: { message: 'User not authenticaded' },
    });
    expect(mockGetTeamsOfFormat).not.toHaveBeenCalled();
  });
});
