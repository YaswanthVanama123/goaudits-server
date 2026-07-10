import mongoose from 'mongoose';
import { env } from '../../config/env';
import { logger } from '../../lib/logger';

mongoose.set('strictQuery', true);

export async function connectMongo(): Promise<void> {
  mongoose.connection.on('error', (err) => logger.error({ err }, 'mongodb connection error'));
  await mongoose.connect(env.MONGODB_URI);
  logger.info('mongodb connected');
}

export async function disconnectMongo(): Promise<void> {
  await mongoose.disconnect();
}

export function isMongoConnected(): boolean {
  return mongoose.connection.readyState === 1;
}
