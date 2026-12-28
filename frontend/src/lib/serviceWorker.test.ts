import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

type SwListener = (event: Record<string, unknown>) => void;

interface FakeClient {
  url?: string;
  focus: ReturnType<typeof vi.fn>;
  navigate?: ReturnType<typeof vi.fn>;
}

interface LoadOptions {
  apiBase?: string;
  matchAll?: FakeClient[];
  subscribeResult?: unknown;
}

function loadServiceWorker(options: LoadOptions = {}) {
  const source = readFileSync(resolve(process.cwd(), 'public/sw.js'), 'utf8');
  const listeners = new Map<string, SwListener>();
  const showNotification = vi.fn().mockResolvedValue(undefined);
  const subscribe = vi.fn().mockResolvedValue(options.subscribeResult);
  const openWindow = vi.fn().mockResolvedValue({});
  const matchAll = vi.fn().mockResolvedValue(options.matchAll ?? []);
  const claim = vi.fn().mockResolvedValue(undefined);
  const skipWaiting = vi.fn().mockResolvedValue(undefined);
  const apiBase = options.apiBase ?? 'https://api.bhandara.example/api';

  const registration = { showNotification, pushManager: { subscribe } };
  const clients = { matchAll, openWindow, claim };
  const scope = {
    location: {
      href: `https://bhandara.example/sw.js?api=${encodeURIComponent(apiBase)}`,
      origin: 'https://bhandara.example',
    },
    registration,
    clients,
    skipWaiting,
    addEventListener: (type: string, listener: SwListener) => {
      listeners.set(type, listener);
    },
  };

  const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));

  const run = new Function('self', 'URL', 'fetch', source) as (
    selfValue: typeof scope,
    url: typeof URL,
    fetchImpl: typeof fetch,
  ) => void;
  run(scope, URL, fetchMock as unknown as typeof fetch);

  async function fire(type: string, event: Record<string, unknown> = {}) {
    const listener = listeners.get(type);
    if (!listener) throw new Error(`Service worker did not register a ${type} listener`);
    const waits: Promise<unknown>[] = [];
    listener({
      ...event,
      waitUntil: (promise: Promise<unknown>) => {
        waits.push(promise);
      },
    });
    await Promise.all(waits);
  }

  return {
    listeners,
    showNotification,
    subscribe,
    openWindow,
    matchAll,
    claim,
    skipWaiting,
    registration,
    clients,
    fetchMock,
    fire,
    apiBase,
  };
}

const EVENT_PAYLOAD = {
  title: 'Bhandara nearby',
  body: "You have a Bhandara nearby! Discover what's happening around you on Bhandara.com.",
  url: '/events/64b7f0c2a1b2c3d4e5f60718',
  eventId: '64b7f0c2a1b2c3d4e5f60718',
  tag: 'bhandara-event-64b7f0c2a1b2c3d4e5f60718',
};

describe('push service worker', () => {
  it('activates immediately and claims clients', async () => {
    const sw = loadServiceWorker();
    await sw.fire('install');
    await sw.fire('activate');
    expect(sw.skipWaiting).toHaveBeenCalledTimes(1);
    expect(sw.claim).toHaveBeenCalledTimes(1);
  });

  it('shows a nearby-event notification with the event URL stored as a same-origin URL', async () => {
    const sw = loadServiceWorker();

    await sw.fire('push', {
      data: { json: () => EVENT_PAYLOAD },
    });

    expect(sw.showNotification).toHaveBeenCalledTimes(1);
    expect(sw.showNotification).toHaveBeenCalledWith('Bhandara nearby', {
      body: EVENT_PAYLOAD.body,
      icon: '/favicon.svg',
      badge: '/favicon.svg',
      tag: EVENT_PAYLOAD.tag,
      data: { url: 'https://bhandara.example/events/64b7f0c2a1b2c3d4e5f60718' },
    });
  });

  it('falls back to safe defaults for malformed or missing push data', async () => {
    const sw = loadServiceWorker();
    await sw.fire('push', {
      data: {
        json: () => {
          throw new Error('not json');
        },
      },
    });
    const [title, options] = sw.showNotification.mock.calls[0] as [string, Record<string, unknown>];
    expect(title).toBe('Bhandara nearby');
    expect(options.body).toBe(
      "You have a Bhandara nearby! Discover what's happening around you on Bhandara.com.",
    );
    expect(options.tag).toBe('bhandara-nearby');
    expect(options.data).toEqual({ url: 'https://bhandara.example/' });

    await sw.fire('push', { data: null });
    expect(sw.showNotification).toHaveBeenCalledTimes(2);
  });

  it('opens the event details page when a notification is clicked', async () => {
    const sw = loadServiceWorker();
    const close = vi.fn();

    await sw.fire('notificationclick', {
      notification: {
        close,
        data: { url: 'https://bhandara.example/events/64b7f0c2a1b2c3d4e5f60718' },
      },
    });

    expect(close).toHaveBeenCalledTimes(1);
    expect(sw.openWindow).toHaveBeenCalledWith(
      'https://bhandara.example/events/64b7f0c2a1b2c3d4e5f60718',
    );
  });

  it('reuses an open app tab: navigates it to the event and focuses it', async () => {
    const navigatedFocus = vi.fn().mockResolvedValue(undefined);
    const existing: FakeClient = {
      url: 'https://bhandara.example/explore',
      focus: vi.fn().mockResolvedValue(undefined),
      navigate: vi.fn().mockResolvedValue({ focus: navigatedFocus }),
    };
    const sw = loadServiceWorker({ matchAll: [existing] });

    await sw.fire('notificationclick', {
      notification: {
        close: vi.fn(),
        data: { url: 'https://bhandara.example/events/abc' },
      },
    });

    expect(sw.matchAll).toHaveBeenCalledWith({ type: 'window', includeUncontrolled: true });
    expect(existing.navigate).toHaveBeenCalledWith('https://bhandara.example/events/abc');
    expect(navigatedFocus).toHaveBeenCalledTimes(1);
    expect(sw.openWindow).not.toHaveBeenCalled();
  });

  it('focuses an existing tab when navigation is rejected', async () => {
    const existing: FakeClient = {
      url: 'https://bhandara.example/explore',
      focus: vi.fn().mockResolvedValue({}),
      navigate: vi.fn().mockRejectedValue(new Error('Navigation blocked')),
    };
    const sw = loadServiceWorker({ matchAll: [existing] });

    await sw.fire('notificationclick', {
      notification: {
        close: vi.fn(),
        data: { url: 'https://bhandara.example/events/abc' },
      },
    });

    expect(existing.navigate).toHaveBeenCalledTimes(1);
    expect(existing.focus).toHaveBeenCalledTimes(1);
    expect(sw.openWindow).not.toHaveBeenCalled();
  });

  it('never opens external or malformed URLs from a notification, falling back to the home page', async () => {
    for (const unsafeUrl of [
      'https://evil.example/phish',
      '//evil.example/phish',
      'javascript:alert(1)',
      42,
    ]) {
      const sw = loadServiceWorker();
      await sw.fire('notificationclick', {
        notification: { close: vi.fn(), data: { url: unsafeUrl } },
      });
      expect(sw.openWindow).toHaveBeenCalledWith('https://bhandara.example/');
    }

    const missingData = loadServiceWorker();
    await missingData.fire('notificationclick', {
      notification: { close: vi.fn(), data: undefined },
    });
    expect(missingData.openWindow).toHaveBeenCalledWith('https://bhandara.example/');
  });

  it('re-registers a rotated subscription with the API and CSRF header', async () => {
    const sw = loadServiceWorker({ apiBase: 'https://api.bhandara.example/api/' });
    const newSubscription = {
      toJSON: () => ({
        endpoint: 'https://push.example.test/send/rotated',
        keys: { p256dh: 'rotated-p256dh-key', auth: 'rotated-auth-secret' },
      }),
    };

    await sw.fire('pushsubscriptionchange', { newSubscription });

    expect(sw.fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = sw.fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.bhandara.example/api/notifications/subscriptions');
    expect(init.method).toBe('POST');
    expect(init.credentials).toBe('include');
    expect(new Headers(init.headers).get('X-Requested-With')).toBe('bhandara-web');
    expect(JSON.parse(String(init.body))).toEqual({
      endpoint: 'https://push.example.test/send/rotated',
      keys: { p256dh: 'rotated-p256dh-key', auth: 'rotated-auth-secret' },
    });
    expect(sw.subscribe).not.toHaveBeenCalled();
  });

  it('resubscribes with the old application server key when no new subscription is supplied', async () => {
    const newSubscription = {
      toJSON: () => ({
        endpoint: 'https://push.example.test/send/resubscribed',
        keys: { p256dh: 'resubscribed-p256dh', auth: 'resubscribed-auth' },
      }),
    };
    const sw = loadServiceWorker({ subscribeResult: newSubscription });

    await sw.fire('pushsubscriptionchange', {
      oldSubscription: { options: { applicationServerKey: new Uint8Array([1, 2, 3]) } },
    });

    expect(sw.subscribe).toHaveBeenCalledTimes(1);
    const options = sw.subscribe.mock.calls[0]?.[0] as {
      userVisibleOnly: boolean;
      applicationServerKey: Uint8Array;
    };
    expect(options.userVisibleOnly).toBe(true);
    expect(Array.from(options.applicationServerKey)).toEqual([1, 2, 3]);
    expect(sw.fetchMock).toHaveBeenCalledTimes(1);
  });

  it('swallows re-registration failures so the service worker keeps running', async () => {
    const sw = loadServiceWorker();
    sw.fetchMock.mockRejectedValueOnce(new Error('offline'));

    await expect(
      sw.fire('pushsubscriptionchange', {
        newSubscription: {
          toJSON: () => ({
            endpoint: 'https://push.example.test/send/offline',
            keys: { p256dh: 'offline-p256dh', auth: 'offline-auth' },
          }),
        },
      }),
    ).resolves.toBeUndefined();

    await expect(
      sw.fire('pushsubscriptionchange', {
        newSubscription: { toJSON: () => ({ endpoint: 'https://push.example.test/incomplete' }) },
      }),
    ).resolves.toBeUndefined();
    expect(sw.fetchMock).toHaveBeenCalledTimes(1);
  });
});
