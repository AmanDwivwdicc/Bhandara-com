import type { Request, Response } from 'express';
import { currentUser } from '../middleware/auth.js';
import { validatedBody } from '../middleware/validate.js';
import {
  getNotificationConfig,
  getNotificationPreferences,
  removePushSubscription,
  savePushSubscription,
  updateNotificationPreferences,
} from '../services/notification.service.js';
import type {
  DeletePushSubscriptionInput,
  PushSubscriptionInput,
  UpdateNotificationPreferencesInput,
} from '../validators/notification.validators.js';

export function config(_req: Request, res: Response): void {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ success: true, data: getNotificationConfig() });
}

export async function getPreferences(req: Request, res: Response): Promise<void> {
  const data = await getNotificationPreferences(currentUser(req).id);
  res.setHeader('Cache-Control', 'no-store');
  res.json({ success: true, data });
}

export async function updatePreferences(req: Request, res: Response): Promise<void> {
  const input = validatedBody<UpdateNotificationPreferencesInput>(res);
  const data = await updateNotificationPreferences(currentUser(req).id, input);
  res.setHeader('Cache-Control', 'no-store');
  res.json({ success: true, data });
}

export async function addSubscription(req: Request, res: Response): Promise<void> {
  const input = validatedBody<PushSubscriptionInput>(res);
  const data = await savePushSubscription(currentUser(req).id, input);
  res.setHeader('Cache-Control', 'no-store');
  res.json({ success: true, data });
}

export async function removeSubscription(req: Request, res: Response): Promise<void> {
  const input = validatedBody<DeletePushSubscriptionInput>(res);
  const data = await removePushSubscription(currentUser(req).id, input.endpoint);
  res.setHeader('Cache-Control', 'no-store');
  res.json({ success: true, data });
}
