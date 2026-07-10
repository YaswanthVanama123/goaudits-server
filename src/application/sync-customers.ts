import type { CustomerSource, CustomerStore } from '../domain/ports';
import { ConfigError } from '../lib/errors';
import type { Logger } from '../lib/logger';

export interface CustomerSyncStatus {
  isRunning: boolean;
  progress: number;
  message: string;
  lastSyncAt?: string;
  lastResult?: 'success' | 'failed' | 'partial';
  created?: number;
  updated?: number;
  total?: number;
}

export class SyncCustomers {
  private status: CustomerSyncStatus = { isRunning: false, progress: 0, message: 'Idle' };

  constructor(
    private readonly source: CustomerSource,
    private readonly store: CustomerStore,
    private readonly logger: Logger,
  ) {}

  getStatus(): CustomerSyncStatus {
    return this.status;
  }

  start(): { started: boolean; status: CustomerSyncStatus } {
    if (this.status.isRunning) return { started: false, status: this.status };
    if (!this.source.configured) {
      throw new ConfigError('RouteStar is not configured — set ROUTESTAR_USERNAME/PASSWORD');
    }
    this.status = {
      isRunning: true,
      progress: 0,
      message: 'Starting…',
      lastSyncAt: this.status.lastSyncAt,
    };
    void this.run();
    return { started: true, status: this.status };
  }

  private async run(): Promise<void> {
    try {
      let created = 0;
      let updated = 0;
      let errors = 0;

      const total = await this.source.fetchCustomers(
        async (pageCustomers) => {
          const res = await this.store.upsertMany(pageCustomers);
          created += res.created;
          updated += res.updated;
          errors += res.errors;
          this.status.message = `Saved ${created + updated} customers so far…`;
        },
        (percent, message) => {
          this.status.progress = Math.min(percent, 95);
          this.status.message = message;
        },
      );

      this.status = {
        isRunning: false,
        progress: 100,
        message: `Synced ${total} customers — ${created} new, ${updated} updated${
          errors ? `, ${errors} errors` : ''
        }`,
        lastSyncAt: new Date().toISOString(),
        lastResult: errors > 0 ? 'partial' : 'success',
        created,
        updated,
        total,
      };
      this.logger.info({ created, updated, errors, total }, 'customer sync complete');
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.status = {
        isRunning: false,
        progress: 0,
        message,
        lastSyncAt: new Date().toISOString(),
        lastResult: 'failed',
      };
      this.logger.error({ err: message }, 'customer sync failed');
    }
  }
}
