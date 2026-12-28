import { vi } from 'vitest';
import type {
  NotificationConfig,
  NotificationLocation,
  NotificationLocationSource,
  NotificationPreferences,
  PushSubscriptionPayload,
} from '@/types/api';

export const TEST_SUBSCRIPTION: PushSubscriptionPayload = {
  endpoint: 'https://push.example.test/send/device-1',
  keys: {
    p256dh: 'test-p256dh-key-material',
    auth: 'test-auth-secret',
  },
};

export const SAVED_LOCATION: NotificationLocation = {
  lat: 26.8467,
  lng: 80.9462,
  label: 'Hazratganj, Lucknow',
  source: 'MANUAL',
  updatedAt: '2026-12-20T09:30:00.000Z',
};

export function makeNotificationPreferences(
  overrides: Partial<NotificationPreferences> = {},
): NotificationPreferences {
  return {
    pushEnabled: false,
    pushConfigured: true,
    radiusKm: 10,
    location: null,
    ...overrides,
  };
}

export interface NotificationWrite {
  method: string;
  path: string;
  body: Record<string, unknown>;
  csrf: string | null;
  credentials: RequestCredentials | undefined;
}

export interface NotificationServerState {
  config: NotificationConfig;
  preferences: NotificationPreferences;
  configError: boolean;
  preferencesError: boolean;
  writes: NotificationWrite[];
}

export interface NotificationServerOptions {
  config?: Partial<NotificationConfig>;
  preferences?: Partial<NotificationPreferences>;
  configError?: boolean;
  preferencesError?: boolean;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function errorResponse(code: string, message: string, status: number): Response {
  return jsonResponse({ success: false, error: { code, message } }, status);
}

/**
 * In-memory stand-in for the notifications API. It records every write so tests
 * can assert payloads, ordering, CSRF headers and credentials.
 */
export function installNotificationServer(options: NotificationServerOptions = {}) {
  const state: NotificationServerState = {
    config: { enabled: true, publicKey: 'test-vapid-public-key', radiusKm: 10, ...options.config },
    preferences: makeNotificationPreferences(options.preferences),
    configError: Boolean(options.configError),
    preferencesError: Boolean(options.preferencesError),
    writes: [],
  };

  const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = new URL(String(input));
    const method = (init?.method ?? 'GET').toUpperCase();
    const headers = new Headers(init?.headers);

    const recordWrite = (body: unknown) => {
      state.writes.push({
        method,
        path: url.pathname,
        body: (body ?? {}) as Record<string, unknown>,
        csrf: headers.get('X-Requested-With'),
        credentials: init?.credentials,
      });
    };

    if (method === 'GET' && url.pathname.endsWith('/notifications/config')) {
      if (state.configError) return errorResponse('SERVER_ERROR', 'Config unavailable', 500);
      return jsonResponse({ success: true, data: state.config });
    }

    if (method === 'GET' && url.pathname.endsWith('/notifications/preferences')) {
      if (state.preferencesError) return errorResponse('SERVER_ERROR', 'Preferences unavailable', 500);
      return jsonResponse({ success: true, data: state.preferences });
    }

    if (method === 'PUT' && url.pathname.endsWith('/notifications/preferences')) {
      const body = JSON.parse(String(init?.body ?? '{}')) as {
        pushEnabled?: boolean;
        location?: { lat: number; lng: number; source: NotificationLocationSource; label?: string } | null;
      };
      recordWrite(body);

      if (body.pushEnabled === true) {
        if (!state.config.enabled) {
          return errorResponse(
            'PUSH_NOT_CONFIGURED',
            'Nearby alerts are not available right now because push notifications are not configured on the server.',
            503,
          );
        }
        if (!state.preferences.location && body.location === undefined) {
          return errorResponse('LOCATION_REQUIRED', 'Add a notification location before turning on nearby alerts.', 400);
        }
        state.preferences = { ...state.preferences, pushEnabled: true };
      } else if (body.pushEnabled === false) {
        state.preferences = { ...state.preferences, pushEnabled: false };
      }

      if (body.location === null) {
        state.preferences = { ...state.preferences, pushEnabled: false, location: null };
      } else if (body.location) {
        const { lat, lng, source, label } = body.location;
        state.preferences = {
          ...state.preferences,
          location: {
            lat,
            lng,
            source,
            label: label?.trim() || (source === 'DEVICE' ? 'My current location' : 'Selected map location'),
            updatedAt: '2026-12-26T12:00:00.000Z',
          },
        };
      }
      return jsonResponse({ success: true, data: state.preferences });
    }

    if (method === 'POST' && url.pathname.endsWith('/notifications/subscriptions')) {
      const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      recordWrite(body);
      return jsonResponse({ success: true, data: { subscribed: true } });
    }

    if (method === 'DELETE' && url.pathname.endsWith('/notifications/subscriptions')) {
      const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      recordWrite(body);
      return jsonResponse({ success: true, data: { subscribed: false } });
    }

    return errorResponse('ROUTE_NOT_FOUND', 'Route not found.', 404);
  });

  return { fetchSpy, state };
}
