import { Router } from 'express';
import { parse } from '../../lib/errors.js';
import { idParams } from '../../lib/pagination.js';
import { catchUp } from '../../lib/sweep.js';
import { serializeResource } from './model.js';
import { availabilityQuery, listQuery } from './schema.js';
import * as resources from './service.js';

/** Public, so that a link can be shared in the old WhatsApp group. */
export const resourceRoutes = Router();

resourceRoutes.get('/', async (req, res) => {
  res.json(await resources.listResources(parse(listQuery, req.query)));
});

resourceRoutes.get('/:id', async (req, res) => {
  const { id } = parse(idParams, req.params);
  res.json({ resource: serializeResource(await resources.getResource(id)) });
});

resourceRoutes.get('/:id/availability', catchUp, async (req, res) => {
  const { id } = parse(idParams, req.params);
  const { date } = parse(availabilityQuery, req.query);
  res.json(await resources.getAvailability(id, date, req.user?._id, new Date()));
});
