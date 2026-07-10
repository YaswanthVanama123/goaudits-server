import { Router } from 'express';
import { z } from 'zod';
import type { Container } from '../../../container';
import { asyncHandler } from '../async-handler';
import { authMiddleware } from '../auth-middleware';

const LoginBody = z.object({ username: z.string().min(1), password: z.string().min(1) });

export function authRouter(c: Container): Router {
  const r = Router();

  r.post(
    '/login',
    asyncHandler(async (req, res) => {
      const { username, password } = LoginBody.parse(req.body ?? {});
      res.json(await c.authService.login(username, password));
    }),
  );

  r.get(
    '/me',
    authMiddleware(c),
    asyncHandler(async (req, res) => {
      res.json(c.authService.toPublic(req.user as NonNullable<typeof req.user>));
    }),
  );

  return r;
}
