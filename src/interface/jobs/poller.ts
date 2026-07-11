import cron from 'node-cron';
import { env } from '../../config/env';
import type { Container } from '../../container';

export function startPoller(c: Container): void {
  if (!env.AUTO_INGEST) {
    c.logger.info('AUTO_INGEST is off — background poller not started');
    return;
  }
  if (!cron.validate(env.INGEST_CRON)) {
    c.logger.warn({ cron: env.INGEST_CRON }, 'invalid INGEST_CRON — poller not started');
    return;
  }

  cron.schedule(env.INGEST_CRON, async () => {
    if (!c.runLock.tryAcquire('scheduled')) {
      c.logger.info('scheduled ingest skipped — a run is already in progress');
      return;
    }
    try {
      const result = await c.ingestReports.run();
      await c.runLog.record('scheduled', {
        fetched: result.fetched,
        created: result.created,
        synced: result.autoSynced,
        errorCount: result.errors.length,
      });
      if (result.fetched > 0 || result.autoSynced > 0) c.logger.info(result, 'scheduled ingest');
    } catch (err) {
      c.logger.error(
        { err: err instanceof Error ? err.message : String(err) },
        'scheduled ingest failed',
      );
    } finally {
      c.runLock.release();
    }
  });

  c.logger.info({ cron: env.INGEST_CRON }, 'background poller scheduled');
}
