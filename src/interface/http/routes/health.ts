import { Router } from 'express';
import type { HealthResponse } from '@shared';

const startedAt = Date.now();

export function healthRouter(): Router {
  const router = Router();
  router.get('/', (_req, res) => {
    const body: HealthResponse = {
      status: 'ok',
      uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
      version: '0.1.0',
    };
    res.json(body);
  });
  return router;
}
