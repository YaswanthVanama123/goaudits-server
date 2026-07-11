import type { SyncStatus } from '@shared';
import { Router } from 'express';
import type { Container } from '../../../container';
import { asyncHandler } from '../async-handler';

export function syncRouter(c: Container): Router {
  const r = Router();

  r.get(
    '/status',
    asyncHandler(async (_req, res) => {
      const state = c.runLock.get();
      const body: SyncStatus = state
        ? { running: true, kind: state.kind, startedAt: state.startedAt, by: state.by }
        : { running: false };
      res.json(body);
    }),
  );

  r.post(
    '/',
    asyncHandler(async (req, res) => {
      if (!c.runLock.tryAcquire('sync', req.user?.username)) {
        res.status(409).json({ error: 'A fetch or sync is already running' });
        return;
      }
      try {
        const result = await c.syncPending.run({ includeSkipped: true });
        await c.runLog.record('sync', {
          by: req.user?.username,
          synced: result.synced,
          unmatched: result.unmatched,
          skipped: result.skipped,
          failed: result.failed,
          errorCount: result.errors.length,
        });
        res.json(result);
      } finally {
        c.runLock.release();
      }
    }),
  );

  return r;
}
