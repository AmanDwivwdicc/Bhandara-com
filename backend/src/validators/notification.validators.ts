import { z } from 'zod';
import { NOTIFICATION_LOCATION_SOURCES } from '../models/User.js';

const coordinate = (min: number, max: number, label: string) =>
  z.number({ error: `${label} must be a number` }).finite(`${label} must be a number`).min(min, `${label} is out of range`).max(max, `${label} is out of range`);

export const notificationLocationSchema = z
  .object({
    lat: coordinate(-90, 90, 'Latitude'),
    lng: coordinate(-180, 180, 'Longitude'),
    label: z.string().trim().max(160, 'Location label must be at most 160 characters').optional(),
    source: z.enum(NOTIFICATION_LOCATION_SOURCES, { error: 'Location source must be DEVICE or MANUAL' }),
  })
  .strict();

export const updateNotificationPreferencesSchema = z
  .object({
    pushEnabled: z.boolean({ error: 'pushEnabled must be true or false' }).optional(),
    location: notificationLocationSchema.nullable().optional(),
  })
  .strict()
  .refine((value) => value.pushEnabled !== undefined || value.location !== undefined, {
    message: 'Provide pushEnabled and/or location.',
  });

export type UpdateNotificationPreferencesInput = z.infer<typeof updateNotificationPreferencesSchema>;

/** Push service endpoints are HTTPS URLs (FCM, Mozilla autopush, Windows WNS). */
export function isHttpsEndpoint(value: string): boolean {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

const keyMaterial = (label: string, min: number, max: number) =>
  z
    .string({ error: `${label} is required` })
    .min(min, `${label} is invalid`)
    .max(max, `${label} is invalid`)
    .regex(/^[A-Za-z0-9_\-+/=]+$/, `${label} is invalid`);

export const pushSubscriptionBodySchema = z
  .object({
    endpoint: z
      .string({ error: 'Endpoint is required' })
      .trim()
      .min(1, 'Endpoint is required')
      .max(2048, 'Endpoint is too long')
      .refine(isHttpsEndpoint, 'Endpoint must be a valid HTTPS URL'),
    keys: z
      .object({
        p256dh: keyMaterial('p256dh key', 20, 200),
        auth: keyMaterial('auth secret', 8, 100),
      })
      .strict(),
  })
  .strict();

export type PushSubscriptionInput = z.infer<typeof pushSubscriptionBodySchema>;

export const deletePushSubscriptionBodySchema = z
  .object({
    endpoint: z
      .string({ error: 'Endpoint is required' })
      .trim()
      .min(1, 'Endpoint is required')
      .max(2048, 'Endpoint is too long'),
  })
  .strict();

export type DeletePushSubscriptionInput = z.infer<typeof deletePushSubscriptionBodySchema>;
