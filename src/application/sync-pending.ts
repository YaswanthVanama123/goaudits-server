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
    { includeSkipped = false }: { includeSkipped?: boolean } = {},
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
    const ids = await this.repo.listSyncableIds(statuses);
    for (const id of ids) {
      result.processed++;
      try {
        const sync = await this.syncReport.run(id);
        if (sync.ok) result.synced++;
        else if (sync.report.status === 'unmatched') result.unmatched++;
        else if (sync.report.status === 'skipped') result.skipped++;
        else {
          result.failed++;
          if (sync.message) result.errors.push(`${id}: ${sync.message}`);
        }
      } catch (err) {
        result.failed++;
        result.errors.push(`${id}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    if (result.processed) this.logger.info(result, 'sync-pending run complete');
    return result;
  }
}
