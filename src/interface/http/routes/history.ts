import type { HistoryResponse } from '@shared';
import { Router } from 'express';
import type { Container } from '../../../container';
import { asyncHandler } from '../async-handler';

export function historyRouter(c: Container): Router {
  const r = Router();

  r.get(
    '/',
    asyncHandler(async (req, res) => {
      const page = Number(req.query.page) || 1;
      const pageSize = Number(req.query.pageSize) || 15;
      const { items, total } = await c.runLog.list(page, pageSize);
      const body: HistoryResponse = { items, total, page, pageSize };
      res.json(body);
    }),
  );

  return r;
}
