import { randomUUID } from 'crypto';
import mongoose from 'mongoose';

import DBConnection from './DBConnection';

interface ImportLock {
  _id: string;
  owner: string;
  startedAt: Date;
  expiresAt: Date;
}

const lockId = 'tournament-import';
const leaseMs = 15 * 60 * 1000;

export class TournamentImportInProgressError extends Error {
  constructor() {
    super('Another tournament import is already running');
  }
}

export const acquireTournamentImportLock = async () => {
  const connection = await DBConnection.connect();
  const db = connection.connection.db;
  if (!db) throw new Error('Database connection is unavailable');

  const locks = db.collection<ImportLock>('job_locks');
  const owner = randomUUID();
  const startedAt = new Date();
  try {
    await locks.updateOne(
      { _id: lockId, expiresAt: { $lte: startedAt } },
      {
        $set: {
          owner,
          startedAt,
          expiresAt: new Date(startedAt.getTime() + leaseMs),
        },
      },
      { upsert: true },
    );
  } catch (error) {
    if (
      error instanceof mongoose.mongo.MongoServerError &&
      error.code === 11000
    ) {
      throw new TournamentImportInProgressError();
    }
    throw error;
  }

  return async () => {
    const result = await locks.deleteOne({ _id: lockId, owner });
    if (result.deletedCount !== 1) {
      throw new Error('Tournament import lock was lost');
    }
  };
};
