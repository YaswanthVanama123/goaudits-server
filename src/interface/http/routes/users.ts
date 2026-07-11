import { Router } from 'express';
import { z } from 'zod';
import { USER_ROLES } from '@shared';
import type { UserRole } from '@shared';
import type { Container } from '../../../container';
import { asyncHandler } from '../async-handler';

const CreateBody = z.object({
  username: z.string().min(1).max(60),
  password: z.string().min(8).max(200),
  role: z.enum(USER_ROLES as [UserRole, ...UserRole[]]).optional(),
});
const ResetBody = z.object({ password: z.string().min(8).max(200) });
const ActiveBody = z.object({ active: z.boolean() });

export function usersRouter(c: Container): Router {
  const r = Router();

  r.get(
    '/',
    asyncHandler(async (req, res) => {
      const page = Number(req.query.page) || 1;
      const pageSize = Number(req.query.pageSize) || 15;
      res.json(await c.authService.list(page, pageSize));
    }),
  );

  r.post(
    '/',
    asyncHandler(async (req, res) => {
      const b = CreateBody.parse(req.body ?? {});
      res.status(201).json(await c.authService.create(b.username, b.password, b.role ?? 'member'));
    }),
  );

  r.post(
    '/:id/reset-password',
    asyncHandler(async (req, res) => {
      const b = ResetBody.parse(req.body ?? {});
      res.json(await c.authService.resetPassword(req.params.id, b.password));
    }),
  );

  r.post(
    '/:id/active',
    asyncHandler(async (req, res) => {
      const b = ActiveBody.parse(req.body ?? {});
      res.json(await c.authService.setActive(req.params.id, b.active));
    }),
  );

  return r;
}
