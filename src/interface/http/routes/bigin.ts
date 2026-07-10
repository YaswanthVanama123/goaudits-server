import { Router } from 'express';
import type { Container } from '../../../container';
import { asyncHandler } from '../async-handler';

export function biginRouter(c: Container): Router {
  const r = Router();

  r.get(
    '/status',
    asyncHandler(async (_req, res) => {
      res.json(await c.crm.status());
    }),
  );

  return r;
}
