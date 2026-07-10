import cron from 'node-cron';
import { env } from '../../config/env';
import type { Container } from '../../container';

export function startCustomerSync(c: Container): void {
  if (!env.AUTO_CUSTOMER_SYNC) {
    c.logger.info('AUTO_CUSTOMER_SYNC is off — customer sync scheduler not started');
    return;
  }
  if (!env.ROUTESTAR_USERNAME || !env.ROUTESTAR_PASSWORD) {
    c.logger.warn('RouteStar not configured — customer sync scheduler not started');
    return;
  }
  if (!cron.validate(env.CUSTOMER_SYNC_CRON)) {
    c.logger.warn(
      { cron: env.CUSTOMER_SYNC_CRON },
      'invalid CUSTOMER_SYNC_CRON — customer sync scheduler not started',
    );
    return;
  }

  cron.schedule(env.CUSTOMER_SYNC_CRON, () => {
    const { started } = c.syncCustomers.start();
    c.logger.info({ started }, started ? 'scheduled customer sync started' : 'customer sync already running');
  });
  c.logger.info({ cron: env.CUSTOMER_SYNC_CRON }, 'customer sync scheduler started');
}
