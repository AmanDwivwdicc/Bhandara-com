import { Router } from 'express';
import * as notificationsController from '../controllers/notifications.controller.js';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  deletePushSubscriptionBodySchema,
  pushSubscriptionBodySchema,
  updateNotificationPreferencesSchema,
} from '../validators/notification.validators.js';

export const notificationRouter = Router();

// Public: tells the browser whether nearby push alerts are available and the VAPID public key.
notificationRouter.get('/config', notificationsController.config);

// Authenticated, owner-only preferences and device subscriptions.
notificationRouter.get('/preferences', authenticate, notificationsController.getPreferences);
notificationRouter.put(
  '/preferences',
  authenticate,
  validate({ body: updateNotificationPreferencesSchema }),
  notificationsController.updatePreferences,
);
notificationRouter.post(
  '/subscriptions',
  authenticate,
  validate({ body: pushSubscriptionBodySchema }),
  notificationsController.addSubscription,
);
notificationRouter.delete(
  '/subscriptions',
  authenticate,
  validate({ body: deletePushSubscriptionBodySchema }),
  notificationsController.removeSubscription,
);
