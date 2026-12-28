import { API_BASE_URL, api } from '@/lib/api';
import type { PushSubscriptionPayload } from '@/types/api';

/** Local flag: the user declined/dismissed nearby-alert onboarding, so we never auto-show it again. */
export const PUSH_ONBOARDING_DISMISSED_KEY = 'bhandara:push-onboarding-dismissed';
/** Session flag: a fresh registration just succeeded and the onboarding should open once. */
const PUSH_ONBOARDING_PENDING_KEY = 'bhandara:push-onboarding-pending';

export type PushSubscribeFailureReason =
  | 'unsupported'
  | 'denied'
  | 'permission-needed'
  | 'dismissed'
  | 'error';

export type PushSubscribeResult =
  | { ok: true; payload: PushSubscriptionPayload; created: boolean }
  | { ok: false; reason: PushSubscribeFailureReason };

export type DeviceLocationResult =
  | { ok: true; lat: number; lng: number }
  | { ok: false; message: string };

/** Web Push needs a service worker, the Push API and the Notification API. */
export function isPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    typeof Notification !== 'undefined'
  );
}

/** Current browser notification permission, or 'unsupported' when Web Push is unavailable. */
export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (!isPushSupported()) return 'unsupported';
  return Notification.permission;
}

/** Decodes the URL-safe Base64 VAPID public key into the bytes PushManager expects. */
export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(base64);
  const output = new Uint8Array(new ArrayBuffer(raw.length));
  for (let index = 0; index < raw.length; index += 1) {
    output[index] = raw.charCodeAt(index);
  }
  return output;
}

function safeStorage(kind: 'local' | 'session'): Storage | null {
  try {
    return kind === 'local' ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

export function isPushOnboardingDismissed(): boolean {
  try {
    return safeStorage('local')?.getItem(PUSH_ONBOARDING_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

export function dismissPushOnboarding(): void {
  try {
    safeStorage('local')?.setItem(PUSH_ONBOARDING_DISMISSED_KEY, '1');
  } catch {
    // Storage may be unavailable (private mode); the dialog simply may appear again next visit.
  }
}

export function resetPushOnboardingDismissal(): void {
  try {
    safeStorage('local')?.removeItem(PUSH_ONBOARDING_DISMISSED_KEY);
  } catch {
    // Ignore storage errors.
  }
}

/** Called right after a successful registration so the layout can show onboarding once. */
export function markShowPushOnboardingAfterRegister(): void {
  try {
    safeStorage('session')?.setItem(PUSH_ONBOARDING_PENDING_KEY, '1');
  } catch {
    // Ignore storage errors.
  }
}

export function peekShowPushOnboardingAfterRegister(): boolean {
  try {
    return safeStorage('session')?.getItem(PUSH_ONBOARDING_PENDING_KEY) === '1';
  } catch {
    return false;
  }
}

export function consumeShowPushOnboardingAfterRegister(): boolean {
  try {
    const storage = safeStorage('session');
    const pending = storage?.getItem(PUSH_ONBOARDING_PENDING_KEY) === '1';
    if (pending) storage?.removeItem(PUSH_ONBOARDING_PENDING_KEY);
    return pending;
  } catch {
    return false;
  }
}

/**
 * Reads the device position ONCE (no watchPosition, no background tracking) and
 * rounds it to ~11 m precision. The browser only asks for geolocation permission
 * when this is called from an explicit user action.
 */
export function requestDeviceLocation(): Promise<DeviceLocationResult> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator) || !navigator.geolocation) {
      resolve({
        ok: false,
        message: 'Your browser does not support location access. Choose your area on the map instead.',
      });
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          ok: true,
          lat: Number(position.coords.latitude.toFixed(4)),
          lng: Number(position.coords.longitude.toFixed(4)),
        });
      },
      (error) => {
        if (error && error.code === 1) {
          resolve({
            ok: false,
            message:
              'Location access is blocked in your browser. Allow location for Bhandara.com in your browser settings, or choose your area on the map instead.',
          });
        } else {
          resolve({
            ok: false,
            message:
              'Could not get your current location. Check that location services are on, or choose your area on the map instead.',
          });
        }
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 60_000 },
    );
  });
}

/** Service worker URL: served from the site root; the API base lets it re-register rotated subscriptions. */
export function serviceWorkerUrl(): string {
  return `/sw.js?api=${encodeURIComponent(API_BASE_URL)}`;
}

function isSameWorkerScript(actualUrl: string, expectedUrl: string): boolean {
  try {
    const actual = new URL(actualUrl);
    const expected = new URL(expectedUrl);
    if (actual.origin !== expected.origin || actual.pathname !== expected.pathname) return false;
    // sw.js falls back to "/api" when the query parameter is absent.
    return (actual.searchParams.get('api') ?? '/api') === (expected.searchParams.get('api') ?? '/api');
  } catch {
    return false;
  }
}

async function getServiceWorkerRegistration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration('/');
  const existingScriptUrl =
    existing?.active?.scriptURL ?? existing?.waiting?.scriptURL ?? existing?.installing?.scriptURL ?? null;
  const expectedScriptUrl = new URL(serviceWorkerUrl(), window.location.origin).href;
  // Re-register when the worker was installed for a different API base (for example
  // after switching from a cross-origin API to a same-origin /api proxy).
  const reusable =
    existing && (!existingScriptUrl || isSameWorkerScript(existingScriptUrl, expectedScriptUrl));
  const registered = reusable
    ? existing
    : await navigator.serviceWorker.register(serviceWorkerUrl(), { scope: '/' });
  try {
    const ready = await navigator.serviceWorker.ready;
    return ready ?? registered;
  } catch {
    return registered;
  }
}

function subscriptionToPayload(subscription: PushSubscription): PushSubscriptionPayload | null {
  try {
    const json = subscription.toJSON();
    const endpoint = json.endpoint ?? subscription.endpoint;
    const p256dh = json.keys?.p256dh;
    const auth = json.keys?.auth;
    if (!endpoint || !p256dh || !auth) return null;
    return { endpoint, keys: { p256dh, auth } };
  } catch {
    return null;
  }
}

/**
 * Creates or reuses this browser's push subscription and returns the payload for
 * the API. Browser notification permission is requested ONLY when
 * `requestPermission: true` (i.e. from an explicit "Enable nearby alerts" click).
 */
export async function subscribeDevice(
  publicKey: string,
  options: { requestPermission?: boolean } = {},
): Promise<PushSubscribeResult> {
  if (!isPushSupported()) return { ok: false, reason: 'unsupported' };
  if (Notification.permission === 'denied') return { ok: false, reason: 'denied' };

  if (Notification.permission === 'default') {
    if (!options.requestPermission) return { ok: false, reason: 'permission-needed' };
    let permission: NotificationPermission;
    try {
      permission = await Notification.requestPermission();
    } catch {
      return { ok: false, reason: 'error' };
    }
    if (permission === 'denied') return { ok: false, reason: 'denied' };
    if (permission !== 'granted') return { ok: false, reason: 'dismissed' };
  }

  if (!publicKey) return { ok: false, reason: 'error' };

  try {
    const registration = await getServiceWorkerRegistration();
    let subscription = await registration.pushManager.getSubscription();
    let created = false;
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
      created = true;
    }
    const payload = subscriptionToPayload(subscription);
    if (!payload) return { ok: false, reason: 'error' };
    return { ok: true, payload, created };
  } catch {
    return { ok: false, reason: 'error' };
  }
}

/** Existing browser subscription, if this browser is already subscribed. */
export async function getExistingPushSubscription(): Promise<PushSubscription | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
  try {
    const registration = await navigator.serviceWorker.getRegistration('/');
    if (!registration) return null;
    return await registration.pushManager.getSubscription();
  } catch {
    return null;
  }
}

/**
 * Removes this browser's push subscription locally and tells the API to delete
 * it. Safe to call when unsupported or not subscribed.
 */
export async function unsubscribeCurrentDevice(): Promise<string | null> {
  const subscription = await getExistingPushSubscription();
  if (!subscription) return null;
  const endpoint = subscription.endpoint;
  try {
    await subscription.unsubscribe();
  } catch {
    // Even if the browser call fails, the server-side cleanup still runs below.
  }
  try {
    await api.delete('/notifications/subscriptions', { endpoint });
  } catch {
    // Best effort: the push service will report 404/410 on the next send and it gets cleaned up.
  }
  return endpoint;
}

/**
 * Logout cleanup: this browser must stop receiving the previous account's
 * alerts. Deletes the device subscription server-side while the session cookie
 * is still valid, then unsubscribes locally. Never throws.
 */
export async function releaseDevicePushOnLogout(): Promise<void> {
  const subscription = await getExistingPushSubscription();
  if (!subscription) return;
  const endpoint = subscription.endpoint;
  try {
    await api.delete('/notifications/subscriptions', { endpoint });
  } catch {
    // Best effort; the local unsubscribe below still stops delivery to this browser.
  }
  try {
    await subscription.unsubscribe();
  } catch {
    // Ignore.
  }
}
