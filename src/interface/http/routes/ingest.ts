import { Router } from 'express';
import { z } from 'zod';
import type { Container } from '../../../container';
import { asyncHandler } from '../async-handler';

const IngestBody = z.object({
  limit: z.number().int().positive().max(500).optional(),
  full: z.boolean().optional(),
});

export function ingestRouter(c: Container): Router {
  const r = Router();

  r.post(
    '/',
    asyncHandler(async (req, res) => {
      const { limit, full } = IngestBody.parse(req.body ?? {});
      const result = await c.ingestReports.run({ limit, full });
      c.runLog.record('fetch', {
        fetched: result.fetched,
        created: result.created,
        synced: result.autoSynced,
        errorCount: result.errors.length,
      });
      res.json(result);
    }),
  );

  return r;
}
