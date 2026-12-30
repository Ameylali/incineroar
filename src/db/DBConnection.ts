import mongoose, { connect, Mongoose } from 'mongoose';

import { MissingConfigError, MissingDBConnectionError } from '../utils/errors';

mongoose.set('toObject', {
  virtuals: true,
  getters: true,
  transform: (_doc, ret) => {
    const { _id, __v, ...rest } = ret;
    return rest;
  },
});

mongoose.set('toJSON', {
  virtuals: true,
  getters: true,
  transform: (_doc, ret) => {
    const { _id, __v, ...rest } = ret;
    return rest;
  },
});

export default class DBConnection {
  protected static connection?: Mongoose;
  protected static connecting?: Promise<Mongoose>;

  static async connect() {
    const uri = process.env.MONGODB_URI;
    if (!uri) {
      throw new MissingConfigError('MONGODB_URI');
    }
    if (
      DBConnection.connection?.connection.readyState ===
      mongoose.STATES.connected
    ) {
      return DBConnection.connection;
    }
    // every serverless instance has its own pool, so keep each one small
    DBConnection.connecting ??= connect(uri, { maxPoolSize: 10 });
    try {
      return (DBConnection.connection = await DBConnection.connecting);
    } finally {
      DBConnection.connecting = undefined;
    }
  }

  static getConnection() {
    if (!DBConnection.connection) {
      throw new MissingDBConnectionError();
    }
    return DBConnection.connection;
  }

  static async close() {
    await DBConnection.connection?.connection.close();
  }
}
