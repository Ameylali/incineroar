import { randomBytes } from 'node:crypto';

import mongoose from 'mongoose';

import DBConnection from '@/src/db/DBConnection';

const DATABASE_PREFIX = 'incineroar_test_';

/**
 * Gives the calling test file its own empty database and drops it afterwards.
 * Overrides MONGODB_URI so tests never touch the application's data.
 */
export const setupTestDatabase = () => {
  beforeAll(async () => {
    const url = new URL(
      process.env.MONGODB_TEST_URI || 'mongodb://127.0.0.1:27017',
    );
    url.pathname = `/${DATABASE_PREFIX}${randomBytes(8).toString('hex')}`;
    process.env.MONGODB_URI = url.toString();
    await DBConnection.connect();
  });

  afterAll(async () => {
    if (mongoose.connection.name?.startsWith(DATABASE_PREFIX)) {
      // dropping while indexes are still being built fails
      await Promise.all(
        Object.values(mongoose.models).map((model) => model.init()),
      );
      await mongoose.connection.dropDatabase();
    }
    await DBConnection.close();
  });
};
