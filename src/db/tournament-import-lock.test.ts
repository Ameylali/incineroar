import mongoose from 'mongoose';

import DBConnection from './DBConnection';
import {
  acquireTournamentImportLock,
  TournamentImportInProgressError,
} from './tournament-import-lock';

jest.mock('mongoose', () => {
  class MongoServerError extends Error {
    code = 11000;
  }
  return { __esModule: true, default: { mongo: { MongoServerError } } };
});
jest.mock('./DBConnection', () => ({
  __esModule: true,
  default: { connect: jest.fn() },
}));

describe('tournament import lock', () => {
  const updateOne = jest.fn();
  const deleteOne = jest.fn();

  beforeEach(() => {
    jest.spyOn(DBConnection, 'connect').mockResolvedValue({
      connection: {
        db: { collection: () => ({ updateOne, deleteOne }) },
      },
    } as never);
    updateOne.mockResolvedValue({});
    deleteOne.mockResolvedValue({ deletedCount: 1 });
  });

  it('claims an expired or absent lock and releases only its own lock', async () => {
    const release = await acquireTournamentImportLock();
    const [filter, update, options] = updateOne.mock.calls[0] as [
      { _id: string; expiresAt: { $lte: Date } },
      { $set: { owner: string; startedAt: Date; expiresAt: Date } },
      { upsert: boolean },
    ];
    expect(filter._id).toBe('tournament-import');
    expect(filter.expiresAt.$lte).toEqual(update.$set.startedAt);
    expect(
      update.$set.expiresAt.getTime() - update.$set.startedAt.getTime(),
    ).toBe(15 * 60 * 1000);
    expect(options.upsert).toBe(true);

    await release();
    expect(deleteOne).toHaveBeenCalledWith({
      _id: 'tournament-import',
      owner: update.$set.owner,
    });
  });

  it('reports an active lock and a lost lock', async () => {
    updateOne.mockRejectedValueOnce(new mongoose.mongo.MongoServerError({}));
    await expect(acquireTournamentImportLock()).rejects.toBeInstanceOf(
      TournamentImportInProgressError,
    );

    const release = await acquireTournamentImportLock();
    deleteOne.mockResolvedValueOnce({ deletedCount: 0 });
    await expect(release()).rejects.toThrow('Tournament import lock was lost');
  });
});
