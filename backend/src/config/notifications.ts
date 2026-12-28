/** Nearby alert delivery rules shared by the notification service and API responses. */
export const NEARBY_NOTIFICATION_RADIUS_KM = 10;
export const NEARBY_NOTIFICATION_RADIUS_METERS = NEARBY_NOTIFICATION_RADIUS_KM * 1000;

/** How long the push service may hold an undelivered alert before dropping it. */
export const PUSH_TTL_SECONDS = 24 * 60 * 60;

/** Transient failures (network / 5xx) tolerated for one device before its subscription is removed. */
export const MAX_SUBSCRIPTION_FAILURES = 10;

export const NEARBY_NOTIFICATION_TITLE = 'Bhandara nearby';
export const NEARBY_NOTIFICATION_BODY =
  "You have a Bhandara nearby! Discover what's happening around you on Bhandara.com.";

export interface NearbyPushPayload {
  title: string;
  body: string;
  /** App-relative path opened when the notification is tapped. */
  url: string;
  eventId: string;
  /** Collapses repeated alerts for the same event on a device. */
  tag: string;
}

export function buildNearbyEventPayload(eventId: string): NearbyPushPayload {
  return {
    title: NEARBY_NOTIFICATION_TITLE,
    body: NEARBY_NOTIFICATION_BODY,
    url: `/events/${eventId}`,
    eventId,
    tag: `bhandara-event-${eventId}`,
  };
}
