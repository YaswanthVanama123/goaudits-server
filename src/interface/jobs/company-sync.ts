import cron from 'node-cron';
import { biginConfigured, env } from '../../config/env';
import type { Container } from '../../container';

export function startCompanySync(c: Container): void {
  if (!env.AUTO_COMPANY_SYNC) {
    c.logger.info('AUTO_COMPANY_SYNC is off — company refresh scheduler not started');
    return;
  }
  if (!biginConfigured) {
    c.logger.warn('Bigin not configured — company refresh scheduler not started');
    return;
  }
  if (!cron.validate(env.COMPANY_SYNC_CRON)) {
    c.logger.warn(
      { cron: env.COMPANY_SYNC_CRON },
      'invalid COMPANY_SYNC_CRON — company refresh scheduler not started',
    );
    return;
  }

  let running = false;
  cron.schedule(env.COMPANY_SYNC_CRON, async () => {
    if (running) {
      c.logger.info('company refresh skipped — previous run still in progress');
      return;
    }
    running = true;
    try {
      const result = await c.syncCompanies.run();
      await c.runLog.record('companies', {
        fetched: result.fetched,
        created: result.created,
        updated: result.updated,
        errorCount: result.errors,
      });
      c.logger.info(result, 'scheduled company refresh');
    } catch (err) {
      c.logger.error(
        { err: err instanceof Error ? err.message : String(err) },
        'scheduled company refresh failed',
      );
    } finally {
      running = false;
    }
  });

  c.logger.info({ cron: env.COMPANY_SYNC_CRON }, 'company refresh scheduler started');
}
