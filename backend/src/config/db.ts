import mongoose from 'mongoose';
import { env } from './env.js';

let connectionPromise: Promise<typeof mongoose> | null = null;

export const connectDatabase = async (): Promise<void> => {
  if (mongoose.connection.readyState === 1) {
    return;
  }

  if (!connectionPromise) {
    connectionPromise = mongoose
      .connect(env.mongodbUri)
      .then((conn) => {
        console.log(`[DB] Conectado a MongoDB: ${conn.connection.name}`);
        return conn;
      })
      .catch((error) => {
        connectionPromise = null;
        console.error('[DB] Error al conectar a MongoDB:', error);
        throw error;
      });
  }

  await connectionPromise;
};

export const disconnectDatabase = async (): Promise<void> => {
  connectionPromise = null;
  await mongoose.disconnect();
};
