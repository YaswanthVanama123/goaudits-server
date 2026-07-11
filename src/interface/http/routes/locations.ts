import { Router } from 'express';
import type { Container } from '../../../container';
import { NotFoundError } from '../../../lib/errors';
import { asyncHandler } from '../async-handler';

export function locationsRouter(c: Container): Router {
  const r = Router();

  r.get(
    '/',
    asyncHandler(async (req, res) => {
      const search = typeof req.query.search === 'string' ? req.query.search : '';
      const page = Number(req.query.page) || 1;
      const pageSize = Number(req.query.pageSize) || 15;
      const { items, total } = await c.directory.searchLocations(search, page, pageSize);
      res.json({ locations: items, total, page, pageSize });
    }),
  );

  r.get(
    '/:locationId',
    asyncHandler(async (req, res) => {
      const location = await c.directory.getLocation(req.params.locationId);
      if (!location) throw new NotFoundError('Location not found');
      res.json(location);
    }),
  );

  return r;
}
