import { Router } from 'express';
import type { Container } from '../../../container';
import { asyncHandler } from '../async-handler';

export function sitesRouter(c: Container): Router {
  const r = Router();

  r.get(
    '/',
    asyncHandler(async (req, res) => {
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      const page = req.query.page ? Number(req.query.page) : undefined;
      const pageSize = req.query.pageSize ? Number(req.query.pageSize) : undefined;
      res.json(await c.siteService.list({ search, page, pageSize }));
    }),
  );

  r.get(
    '/:cnr',
    asyncHandler(async (req, res) => {
      res.json(await c.siteService.detail(req.params.cnr));
    }),
  );

  return r;
}
