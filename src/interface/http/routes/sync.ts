import { Router } from 'express';
import type { Container } from '../../../container';
import { asyncHandler } from '../async-handler';

export function syncRouter(c: Container): Router {
  const r = Router();

  r.post(
    '/',
    asyncHandler(async (_req, res) => {
      const result = await c.syncPending.run({ includeSkipped: true });
      c.runLog.record('sync', {
        synced: result.synced,
        unmatched: result.unmatched,
        skipped: result.skipped,
        failed: result.failed,
        errorCount: result.errors.length,
      });
      res.json(result);
    }),
  );

  return r;
}
