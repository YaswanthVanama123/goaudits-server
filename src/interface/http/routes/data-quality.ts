import { Router } from 'express';
import type { Container } from '../../../container';
import { asyncHandler } from '../async-handler';

export function dataQualityRouter(c: Container): Router {
  const r = Router();

  r.get(
    '/',
    asyncHandler(async (_req, res) => {
      res.json(await c.dataQuality.run());
    }),
  );

  return r;
}
