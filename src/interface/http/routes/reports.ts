import type { ReportStatus } from '@shared';
import { REPORT_STATUSES } from '@shared';
import { Router } from 'express';
import { z } from 'zod';
import type { Container } from '../../../container';
import { asyncHandler } from '../async-handler';

const statusSchema = z.enum([...REPORT_STATUSES] as [ReportStatus, ...ReportStatus[]]);

const UpdateBody = z.object({
  siteName: z.string().max(200).optional(),
  clientName: z.string().max(200).optional(),
  routeStarAccountNumber: z.string().max(60).optional(),
  auditType: z.string().max(200).optional(),
  auditDate: z.string().max(40).optional(),
  score: z.number().optional(),
  maxScore: z.number().optional(),
  scorePercent: z.number().min(0).max(100).optional(),
  auditor: z.string().max(200).optional(),
  summary: z.string().max(5000).optional(),
});

export function reportsRouter(c: Container): Router {
  const r = Router();

  r.get(
    '/',
    asyncHandler(async (req, res) => {
      const status = req.query.status ? statusSchema.parse(req.query.status) : undefined;
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      const page = Number(req.query.page) || 1;
      const pageSize = Number(req.query.pageSize) || 15;
      res.json(await c.reportService.list({ status, search, page, pageSize }));
    }),
  );

  r.get(
    '/stats',
    asyncHandler(async (_req, res) => {
      res.json(await c.reportService.stats());
    }),
  );

  r.get(
    '/activity',
    asyncHandler(async (req, res) => {
      const page = Number(req.query.page) || 1;
      const pageSize = Number(req.query.pageSize) || 15;
      res.json(await c.reportService.activity(page, pageSize));
    }),
  );

  r.get(
    '/:id',
    asyncHandler(async (req, res) => {
      res.json(await c.reportService.get(req.params.id));
    }),
  );

  r.get(
    '/:id/pdf',
    asyncHandler(async (req, res) => {
      const path = await c.reportService.getPdfPath(req.params.id);
      res.type('application/pdf').sendFile(path);
    }),
  );

  r.patch(
    '/:id',
    asyncHandler(async (req, res) => {
      const body = UpdateBody.parse(req.body ?? {});
      res.json(await c.reportService.updateFields(req.params.id, body));
    }),
  );

  r.post(
    '/:id/sync',
    asyncHandler(async (req, res) => {
      res.json(await c.syncReport.run(req.params.id));
    }),
  );

  return r;
}
