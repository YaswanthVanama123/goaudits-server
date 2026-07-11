import { Router } from 'express';
import type { Container } from '../../../container';
import { asyncHandler } from '../async-handler';

export function dataQualityRouter(c: Container): Router {
  const r = Router();

  r.get(
    '/',
    asyncHandler(async (_req, res) => {
      res.json(await c.dataQuality.summary());
    }),
  );

  r.get(
    '/missing',
    asyncHandler(async (req, res) => {
      const page = Number(req.query.page) || 1;
      const pageSize = Number(req.query.pageSize) || 15;
      res.json(await c.dataQuality.missing(page, pageSize));
    }),
  );

  r.get(
    '/unmatched',
    asyncHandler(async (req, res) => {
      const page = Number(req.query.page) || 1;
      const pageSize = Number(req.query.pageSize) || 15;
      res.json(await c.dataQuality.unmatched(page, pageSize));
    }),
  );

  return r;
}
