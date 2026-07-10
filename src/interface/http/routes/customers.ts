import { Router } from 'express';
import type { Container } from '../../../container';
import { NotFoundError } from '../../../lib/errors';
import { asyncHandler } from '../async-handler';

export function customersRouter(c: Container): Router {
  const r = Router();

  r.get(
    '/',
    asyncHandler(async (req, res) => {
      const search = typeof req.query.search === 'string' ? req.query.search : '';
      const page = Number(req.query.page) || 1;
      const pageSize = Number(req.query.pageSize) || 25;
      const [{ items, total }, lastSyncedAt] = await Promise.all([
        c.customers.search(search, page, pageSize),
        c.customers.lastSyncedAt(),
      ]);
      res.json({ customers: items, total, page, pageSize, lastSyncedAt });
    }),
  );

  r.post(
    '/sync',
    asyncHandler(async (_req, res) => {
      res.json(c.syncCustomers.start());
    }),
  );

  r.get(
    '/sync/status',
    asyncHandler(async (_req, res) => {
      res.json(c.syncCustomers.getStatus());
    }),
  );

  r.get(
    '/:routeStarId',
    asyncHandler(async (req, res) => {
      const customer = await c.customers.get(req.params.routeStarId);
      if (!customer) throw new NotFoundError('Customer not found');
      res.json(customer);
    }),
  );

  return r;
}
