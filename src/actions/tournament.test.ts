import DBConnection from '../db/DBConnection';
import { createTournamentWithAuth, getCachedFormatUsage } from './tournament';

const mockCreate = jest.fn();
const mockGetTeamsOfFormat = jest.fn();
const mockParse = jest.fn();
// Next's cache keeps a result per arguments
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
jest.mock('../db/DBConnection', () => ({
  __esModule: true,
  default: { connect: jest.fn() },
}));
jest.mock('../db/models/tournament', () => ({
  __esModule: true,
  default: class {
    create = mockCreate;
    getTeamsOfFormat = mockGetTeamsOfFormat;
  },
}));
jest.mock('../services/pokemon/tournament', () => ({
  __esModule: true,
  default: { getParser: () => ({ parse: mockParse }) },
}));
jest.mock('../utils/fetch', () => ({ fetchRawData: jest.fn() }));

describe('tournament creation cancellation', () => {
  it('does not persist a tournament cancelled during team parsing', async () => {
    const controller = new AbortController();
    const reason = new Error('Cancelled');
    const connectMock = jest.spyOn(DBConnection, 'connect');
    mockParse.mockImplementationOnce(() => {
      controller.abort(reason);
      return Promise.resolve({ teams: [] });
    });

    await expect(
      createTournamentWithAuth(
        {
          name: 'Example tournament',
          season: 2026,
          format: 'reg h',
          source: 'pokedata',
          data: '[]',
        },
        { strict: true, signal: controller.signal },
      ),
    ).rejects.toBe(reason);
    expect(connectMock).toHaveBeenCalledTimes(1);
    expect(mockParse).toHaveBeenCalledTimes(1);
    expect(mockCreate).not.toHaveBeenCalled();
  });
});

describe('getCachedFormatUsage', () => {
  it('ranks a format once, however it is typed', async () => {
    mockGetTeamsOfFormat.mockResolvedValue({
      tournaments: 1,
      teams: ['Garchomp @ Choice Scarf\nAbility: Rough Skin\n- Protect', ''],
    });
    const usage = {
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

    await expect(getCachedFormatUsage('Reg M-D')).resolves.toEqual(usage);
    await expect(getCachedFormatUsage('regulation set m-d')).resolves.toEqual(
      usage,
    );
    expect(mockGetTeamsOfFormat).toHaveBeenCalledTimes(1);
  });
});
