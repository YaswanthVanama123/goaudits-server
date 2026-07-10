import { Router } from 'express';
import type { AutomationResponse } from '@shared';
import { env } from '../../../config/env';
import type { Container } from '../../../container';
import { asyncHandler } from '../async-handler';

export function automationRouter(c: Container): Router {
  const r = Router();

  r.get(
    '/',
    asyncHandler(async (_req, res) => {
      const body: AutomationResponse = {
        ingestCron: env.INGEST_CRON,
        autoIngest: env.AUTO_INGEST,
        autoSync: env.AUTO_SYNC,
        runs: c.runLog.recent(30),
      };
      res.json(body);
    }),
  );

  return r;
}
