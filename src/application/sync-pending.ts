import type { ReportStatus, SyncPendingResult } from '@shared';
import type { ReportRepository } from '../domain/ports';
import type { Logger } from '../lib/logger';
import type { SyncReport } from './sync-report';

export class SyncPending {
  constructor(
    private readonly repo: ReportRepository,
    private readonly syncReport: SyncReport,
    private readonly logger: Logger,
  ) {}

  async run(
    { limit = 200, includeSkipped = false }: { limit?: number; includeSkipped?: boolean } = {},
  ): Promise<SyncPendingResult> {
    const result: SyncPendingResult = {
      processed: 0,
      synced: 0,
      unmatched: 0,
      skipped: 0,
      failed: 0,
      errors: [],
    };

    const statuses: ReportStatus[] = includeSkipped
      ? ['queued', 'unmatched', 'skipped']
      : ['queued', 'unmatched'];
    const backlog = await this.repo.listByStatus(statuses, limit);
    for (const r of backlog) {
      result.processed++;
      try {
        const sync = await this.syncReport.run(r.id);
        if (sync.ok) result.synced++;
        else if (sync.report.status === 'unmatched') result.unmatched++;
        else if (sync.report.status === 'skipped') result.skipped++;
        else {
          result.failed++;
          if (sync.message) result.errors.push(`${r.id}: ${sync.message}`);
        }
      } catch (err) {
        result.failed++;
        result.errors.push(`${r.id}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    if (result.processed) this.logger.info(result, 'sync-pending run complete');
    return result;
  }
}
