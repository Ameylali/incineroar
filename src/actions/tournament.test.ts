import DBConnection from '../db/DBConnection';
import { createTournamentWithAuth } from './tournament';

const mockCreate = jest.fn();
const mockParse = jest.fn();
jest.mock('../db/DBConnection', () => ({
  __esModule: true,
  default: { connect: jest.fn() },
}));
jest.mock('../db/models/tournament', () => ({
  __esModule: true,
  default: class {
    create = mockCreate;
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
