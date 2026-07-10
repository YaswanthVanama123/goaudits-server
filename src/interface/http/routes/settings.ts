import type { AppSettings } from '@shared';
import { Router } from 'express';
import { env, imapConfigured } from '../../../config/env';
import type { Container } from '../../../container';
import { isMongoConnected } from '../../../infrastructure/db/mongoose';
import { asyncHandler } from '../async-handler';

export function settingsRouter(c: Container): Router {
  const r = Router();

  r.get(
    '/',
    asyncHandler(async (_req, res) => {
      const bigin = await c.crm.status();
      const settings: AppSettings = {
        autoIngest: env.AUTO_INGEST,
        autoSync: env.AUTO_SYNC,
        ingestCron: env.INGEST_CRON,
        imap: {
          host: env.IMAP_HOST,
          user: env.IMAP_USER,
          mailbox: env.IMAP_MAILBOX,
          fromFilter: env.GOAUDITS_FROM_FILTER || undefined,
          subjectFilter: env.GOAUDITS_SUBJECT_FILTER || undefined,
          configured: imapConfigured,
        },
        bigin,
        routestar: { configured: c.customerSource.configured },
        db: { connected: isMongoConnected() },
      };
      res.json(settings);
    }),
  );

  r.post(
    '/test',
    asyncHandler(async (_req, res) => {
      const [imap, bigin] = await Promise.all([c.mailSource.verifyConnection(), c.crm.status()]);
      res.json({ imap, bigin });
    }),
  );

  return r;
}
