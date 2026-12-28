import { Types } from 'mongoose';
import { env } from '../config/env.js';
import {
  buildNearbyEventPayload,
  MAX_SUBSCRIPTION_FAILURES,
  NEARBY_NOTIFICATION_RADIUS_KM,
  NEARBY_NOTIFICATION_RADIUS_METERS,
} from '../config/notifications.js';
import { DISCOVERABLE_ACCESS_TYPES, type AccessType, type EventStatus } from '../models/Event.js';
import { PushDeliveryModel } from '../models/PushDelivery.js';
import { PushSubscriptionModel } from '../models/PushSubscription.js';
import {
  NOTIFICATION_LOCATION_SOURCES,
  UserModel,
  type NotificationLocationSource,
} from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { isDuplicateKeyError } from '../utils/mongo.js';
import { getVapidConfig, isPushConfigured, sendWebPush } from './push/channel.js';
import type {
  PushSubscriptionInput,
  UpdateNotificationPreferencesInput,
} from '../validators/notification.validators.js';

export interface NotificationLocationView {
  lat: number;
  lng: number;
  label: string;
  source: NotificationLocationSource;
  updatedAt: string;
}

export interface NotificationPreferencesView {
  pushEnabled: boolean;
  /** False when the server has no valid VAPID configuration (alerts cannot be delivered). */
  pushConfigured: boolean;
  radiusKm: number;
  /** Returned only to the signed-in owner; never part of public shapes. */
  location: NotificationLocationView | null;
}

export interface NotificationConfigView {
  enabled: boolean;
  publicKey: string | null;
  radiusKm: number;
}

export interface NewEventForNotifications {
  _id: Types.ObjectId | string;
  createdBy: Types.ObjectId | string;
  accessType: AccessType;
  status: EventStatus;
  eventDateTime: Date;
  location: { type: 'Point'; coordinates: number[] };
}

function toObjectId(value: string): Types.ObjectId {
  return new Types.ObjectId(value);
}

/** Coordinates are stored to ~11 m precision, which is plenty for a 10 km radius. */
function roundCoord(value: number): number {
  return Math.round(value * 1e4) / 1e4;
}

function defaultLocationLabel(source: NotificationLocationSource): string {
  return source === 'DEVICE' ? 'My current location' : 'Selected map location';
}

export function getNotificationConfig(): NotificationConfigView {
  const vapid = getVapidConfig();
  return {
    enabled: vapid !== null,
    publicKey: vapid ? vapid.publicKey : null,
    radiusKm: NEARBY_NOTIFICATION_RADIUS_KM,
  };
}

export async function getNotificationPreferences(userId: string): Promise<NotificationPreferencesView> {
  const user = await UserModel.findById(userId)
    .select('pushEnabled notificationLocation')
    .lean();

  if (!user) {
    throw AppError.notFound('Your account could not be found.', 'USER_NOT_FOUND');
  }

  const location = user.notificationLocation;
  return {
    pushEnabled: Boolean(user.pushEnabled),
    pushConfigured: isPushConfigured(),
    radiusKm: NEARBY_NOTIFICATION_RADIUS_KM,
    location:
      location && Array.isArray(location.coordinates) && location.coordinates.length === 2
        ? {
            lat: location.coordinates[1] as number,
            lng: location.coordinates[0] as number,
            label: location.label ?? '',
            source: location.source,
            updatedAt: new Date(location.updatedAt).toISOString(),
          }
        : null,
  };
}

export async function updateNotificationPreferences(
  userId: string,
  input: UpdateNotificationPreferencesInput,
): Promise<NotificationPreferencesView> {
  const user = await UserModel.findById(userId).select('pushEnabled notificationLocation').lean();
  if (!user) {
    throw AppError.notFound('Your account could not be found.', 'USER_NOT_FOUND');
  }

  const setFields: Record<string, unknown> = {};
  const unsetFields: Record<string, 1> = {};

  if (input.location === null) {
    unsetFields.notificationLocation = 1;
  } else if (input.location !== undefined) {
    const { lat, lng, source } = input.location;
    const label = input.location.label?.trim() || defaultLocationLabel(source);
    setFields.notificationLocation = {
      type: 'Point',
      coordinates: [roundCoord(lng), roundCoord(lat)],
      source,
      label: label.slice(0, 160),
      updatedAt: new Date(),
    };
  }

  const removesLocation = input.location === null;
  const hasLocationAfterUpdate = removesLocation
    ? false
    : input.location !== undefined || Boolean(user.notificationLocation);

  let turnOff = false;

  if (input.pushEnabled === true) {
    if (!isPushConfigured()) {
      throw new AppError(
        503,
        'PUSH_NOT_CONFIGURED',
        'Nearby alerts are not available right now because push notifications are not configured on the server.',
      );
    }
    if (!hasLocationAfterUpdate) {
      throw AppError.badRequest(
        'Add a notification location before turning on nearby alerts.',
        'LOCATION_REQUIRED',
      );
    }
    setFields.pushEnabled = true;
  } else if (input.pushEnabled === false) {
    setFields.pushEnabled = false;
    // Opting out stops alerts and removes stored device subscriptions.
    turnOff = true;
  } else if (removesLocation) {
    // Without a location nothing can be matched, so alerts are disabled too.
    setFields.pushEnabled = false;
    turnOff = true;
  }

  const update: Record<string, unknown> = {};
  if (Object.keys(setFields).length > 0) update.$set = setFields;
  if (Object.keys(unsetFields).length > 0) update.$unset = unsetFields;
  if (Object.keys(update).length > 0) {
    await UserModel.updateOne({ _id: toObjectId(userId) }, update);
  }

  if (turnOff) {
    await PushSubscriptionModel.deleteMany({ userId: toObjectId(userId) });
  }

  return getNotificationPreferences(userId);
}

/** Registers (or refreshes) one browser/device push subscription for the signed-in user. */
export async function savePushSubscription(
  userId: string,
  input: PushSubscriptionInput,
): Promise<{ subscribed: true }> {
  const ownerId = toObjectId(userId);
  const update = {
    $set: {
      userId: ownerId,
      endpoint: input.endpoint,
      keys: { p256dh: input.keys.p256dh, auth: input.keys.auth },
      failureCount: 0,
      lastFailureAt: null,
    },
  };

  try {
    // Upsert on the unique endpoint: a device that switches accounts is reassigned
    // to the current user and old keys/failure counters are replaced.
    await PushSubscriptionModel.findOneAndUpdate({ endpoint: input.endpoint }, update, {
      upsert: true,
      new: true,
      setDefaultsOnInsert: true,
    });
  } catch (error) {
    if (!isDuplicateKeyError(error)) throw error;
    await PushSubscriptionModel.updateOne({ endpoint: input.endpoint }, update);
  }

  return { subscribed: true };
}

/** Removes this device's subscription for the signed-in user. Idempotent. */
export async function removePushSubscription(
  userId: string,
  endpoint: string,
): Promise<{ subscribed: false }> {
  await PushSubscriptionModel.deleteOne({ userId: toObjectId(userId), endpoint });
  return { subscribed: false };
}

export interface NearbyDispatchSummary {
  eligibleUsers: number;
  sent: number;
  failed: number;
  expiredRemoved: number;
  skipped: number;
}

/**
 * Sends the "Bhandara nearby" alert to opted-in users whose saved notification
 * location is within 10 km of a newly published discoverable event.
 *
 * Guarantees:
 * - Only called for newly created events, and re-checks status/access/date.
 * - Excludes the event creator.
 * - One `push_deliveries` row per (event, user) via a unique index; if dispatch
 *   runs twice, the second run claims nothing and sends no duplicate alert.
 * - One alert fan-out per user across all their devices, with counts recorded.
 * - 404/410 subscriptions are deleted immediately; persistently failing ones are
 *   removed after MAX_SUBSCRIPTION_FAILURES consecutive failures.
 * - Logs never include endpoints, keys, coordinates or emails.
 */
export async function notifyNearbyUsersForNewEvent(
  event: NewEventForNotifications,
): Promise<NearbyDispatchSummary> {
  const summary: NearbyDispatchSummary = {
    eligibleUsers: 0,
    sent: 0,
    failed: 0,
    expiredRemoved: 0,
    skipped: 0,
  };

  if (!isPushConfigured()) return summary;
  if (event.status !== 'ACTIVE') return summary;
  if (!DISCOVERABLE_ACCESS_TYPES.includes(event.accessType)) return summary;
  if (new Date(event.eventDateTime).getTime() <= Date.now()) return summary;

  const coordinates = event.location?.coordinates;
  const lng = coordinates?.[0];
  const lat = coordinates?.[1];
  if (
    typeof lng !== 'number' ||
    typeof lat !== 'number' ||
    !Number.isFinite(lng) ||
    !Number.isFinite(lat) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return summary;
  }

  const eventId = String(event._id);
  if (!Types.ObjectId.isValid(eventId)) return summary;
  const eventObjectId = toObjectId(eventId);
  const creatorId = toObjectId(String(event.createdBy));

  const nearbyUsers = await UserModel.find({
    pushEnabled: true,
    notificationLocation: {
      $nearSphere: {
        $geometry: { type: 'Point', coordinates: [lng, lat] },
        $maxDistance: NEARBY_NOTIFICATION_RADIUS_METERS,
      },
    },
    _id: { $ne: creatorId },
  })
    .select('_id')
    .lean();

  if (nearbyUsers.length === 0) return summary;

  const payload = JSON.stringify(buildNearbyEventPayload(eventId));

  for (const nearby of nearbyUsers) {
    const userId = nearby._id as Types.ObjectId;

    // Claim the single delivery slot for this (event, user). The unique index makes
    // this atomic, so concurrent/duplicate dispatches cannot notify the user twice.
    let deliveryId: Types.ObjectId;
    try {
      const claimed = await PushDeliveryModel.create({
        eventId: eventObjectId,
        userId,
        status: 'PENDING',
      });
      deliveryId = claimed._id as Types.ObjectId;
    } catch (error) {
      if (isDuplicateKeyError(error)) continue;
      throw error;
    }

    summary.eligibleUsers += 1;

    try {
      const subscriptions = await PushSubscriptionModel.find({ userId }).select('endpoint keys').lean();

      if (subscriptions.length === 0) {
        await PushDeliveryModel.updateOne(
          { _id: deliveryId },
          { $set: { status: 'SKIPPED', deviceCount: 0, errorCode: 'NO_SUBSCRIPTIONS' } },
        );
        summary.skipped += 1;
        continue;
      }

      const outcomes = await Promise.all(
        subscriptions.map(async (subscription) => ({
          subscriptionId: subscription._id as Types.ObjectId,
          result: await sendWebPush(
            {
              endpoint: subscription.endpoint,
              keys: {
                p256dh: subscription.keys.p256dh,
                auth: subscription.keys.auth,
              },
            },
            payload,
          ),
        })),
      );

      const now = new Date();
      const successIds: Types.ObjectId[] = [];
      const expiredIds: Types.ObjectId[] = [];
      const transientFailureIds: Types.ObjectId[] = [];
      let firstError: string | null = null;

      for (const outcome of outcomes) {
        if (outcome.result.ok) {
          successIds.push(outcome.subscriptionId);
          continue;
        }
        if (!firstError) firstError = outcome.result.errorCode ?? 'PUSH_FAILED';
        if (outcome.result.expired) expiredIds.push(outcome.subscriptionId);
        else transientFailureIds.push(outcome.subscriptionId);
      }

      if (successIds.length > 0) {
        await PushSubscriptionModel.updateMany(
          { _id: { $in: successIds } },
          { $set: { failureCount: 0, lastSuccessAt: now } },
        );
      }

      if (expiredIds.length > 0) {
        await PushSubscriptionModel.deleteMany({ _id: { $in: expiredIds } });
      }

      if (transientFailureIds.length > 0) {
        await PushSubscriptionModel.updateMany(
          { _id: { $in: transientFailureIds } },
          { $inc: { failureCount: 1 }, $set: { lastFailureAt: now } },
        );
        await PushSubscriptionModel.deleteMany({
          _id: { $in: transientFailureIds },
          failureCount: { $gte: MAX_SUBSCRIPTION_FAILURES },
        });
      }

      const sentCount = successIds.length;
      const failedCount = outcomes.length - sentCount;
      const status = sentCount > 0 ? 'SENT' : 'FAILED';

      await PushDeliveryModel.updateOne(
        { _id: deliveryId },
        {
          $set: {
            status,
            deviceCount: subscriptions.length,
            sentCount,
            failedCount,
            expiredCount: expiredIds.length,
            errorCode: status === 'SENT' ? null : firstError,
          },
        },
      );

      summary.sent += sentCount;
      summary.failed += failedCount;
      summary.expiredRemoved += expiredIds.length;
    } catch {
      // One user's failure must never stop alerts to other nearby users.
      await PushDeliveryModel.updateOne(
        { _id: deliveryId },
        { $set: { status: 'FAILED', errorCode: 'DISPATCH_ERROR' } },
      ).catch(() => undefined);
      if (!env.isTest) {
        console.error(`[push] Nearby alert dispatch failed for event ${eventId}`);
      }
    }
  }

  if (summary.eligibleUsers > 0 && !env.isTest) {
    console.log(
      `[push] Nearby alert for event ${eventId}: eligibleUsers=${summary.eligibleUsers} sent=${summary.sent} failed=${summary.failed} expiredRemoved=${summary.expiredRemoved} skipped=${summary.skipped}`,
    );
  }

  return summary;
}

/** Exposed for validators/tests that need the full list of location sources. */
export { NOTIFICATION_LOCATION_SOURCES };
