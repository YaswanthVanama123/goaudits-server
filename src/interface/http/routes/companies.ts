import { Router } from 'express';
import type { Container } from '../../../container';
import { asyncHandler } from '../async-handler';

export function companiesRouter(c: Container): Router {
  const r = Router();

  r.get(
    '/',
    asyncHandler(async (req, res) => {
      const search = typeof req.query.search === 'string' ? req.query.search : '';
      const page = Number(req.query.page) || 1;
      const pageSize = Number(req.query.pageSize) || 15;
      const [{ items, total }, lastSyncedAt] = await Promise.all([
        c.companies.search(search, page, pageSize),
        c.companies.lastSyncedAt(),
      ]);
      res.json({ companies: items, total, page, pageSize, lastSyncedAt });
    }),
  );

  r.post(
    '/fetch',
    asyncHandler(async (_req, res) => {
      res.json(await c.syncCompanies.run());
    }),
  );

  return r;
}
