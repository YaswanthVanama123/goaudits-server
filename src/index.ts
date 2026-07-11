import { biginConfigured, env, imapConfigured } from './config/env';
import { buildContainer } from './container';
import { connectMongo, disconnectMongo } from './infrastructure/db/mongoose';
import { ReportModel } from './infrastructure/db/models';
import { startCompanySync } from './interface/jobs/company-sync';
import { startCustomerSync } from './interface/jobs/customer-sync';
import { startPoller } from './interface/jobs/poller';
import { logger } from './lib/logger';
import { createServer } from './server';

async function main(): Promise<void> {
  await connectMongo();
  await ReportModel.collection.updateMany(
    { status: { $in: ['pending_review', 'approved'] } },
    { $set: { status: 'queued' } },
  );
  const container = buildContainer();
  await container.authService.seedAdmin(env.ADMIN_USERNAME, env.ADMIN_PASSWORD);

  const app = createServer(container);
  const server = app.listen(env.PORT, () => {
    logger.info(
      { port: env.PORT, imapConfigured, biginConfigured, autoSync: env.AUTO_SYNC },
      'API listening',
    );
    if (!imapConfigured) logger.warn('IMAP not configured — ingestion will be unavailable');
    if (!biginConfigured) logger.warn('Bigin not configured — sync will fail until BIGIN_* is set');
  });

  startPoller(container);
  startCompanySync(container);
  startCustomerSync(container);

  const shutdown = async (signal: string): Promise<void> => {
    logger.info({ signal }, 'shutting down');
    server.close();
    await disconnectMongo();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((err) => {
  logger.error({ err }, 'fatal startup error');
  process.exit(1);
});
