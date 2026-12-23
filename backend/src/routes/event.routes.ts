import { Router } from 'express';
import * as eventsController from '../controllers/events.controller.js';
import * as reportsController from '../controllers/reports.controller.js';
import * as upvotesController from '../controllers/upvotes.controller.js';
import { authenticate, optionalAuth } from '../middleware/auth.js';
import { eventCreateLimiter, reportLimiter } from '../middleware/rateLimit.js';
import { eventUpload } from '../middleware/upload.js';
import { validate } from '../middleware/validate.js';
import {
  createEventSchema,
  eventIdParamsSchema,
  myEventsQuerySchema,
  nearbyQuerySchema,
  reportBodySchema,
  updateEventSchema,
} from '../validators/event.validators.js';

export const eventRouter = Router();

// Static paths MUST come before /:id so "nearby" and "my-events" are not treated as ids.
eventRouter.get('/nearby', optionalAuth, validate({ query: nearbyQuerySchema }), eventsController.nearby);
eventRouter.get(
  '/my-events',
  authenticate,
  validate({ query: myEventsQuerySchema }),
  eventsController.myEvents,
);

eventRouter.post(
  '/',
  authenticate,
  eventCreateLimiter,
  eventUpload,
  validate({ body: createEventSchema }),
  eventsController.create,
);

eventRouter.get('/:id', optionalAuth, validate({ params: eventIdParamsSchema }), eventsController.getOne);
eventRouter.patch(
  '/:id',
  authenticate,
  eventUpload,
  validate({ params: eventIdParamsSchema, body: updateEventSchema }),
  eventsController.update,
);
eventRouter.delete(
  '/:id',
  authenticate,
  validate({ params: eventIdParamsSchema }),
  eventsController.remove,
);

eventRouter.post(
  '/:id/upvote',
  authenticate,
  validate({ params: eventIdParamsSchema }),
  upvotesController.add,
);
eventRouter.delete(
  '/:id/upvote',
  authenticate,
  validate({ params: eventIdParamsSchema }),
  upvotesController.remove,
);
eventRouter.get(
  '/:id/upvotes',
  optionalAuth,
  validate({ params: eventIdParamsSchema }),
  upvotesController.getState,
);

eventRouter.post(
  '/:id/report',
  authenticate,
  reportLimiter,
  validate({ params: eventIdParamsSchema, body: reportBodySchema }),
  reportsController.create,
);
