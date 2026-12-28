import { afterEach, describe, expect, it, vi } from 'vitest';
import { API_BASE_URL } from '@/lib/api';
import {
  consumeShowPushOnboardingAfterRegister,
  dismissPushOnboarding,
  getExistingPushSubscription,
  getNotificationPermission,
  isPushOnboardingDismissed,
  isPushSupported,
  markShowPushOnboardingAfterRegister,
  peekShowPushOnboardingAfterRegister,
  releaseDevicePushOnLogout,
  requestDeviceLocation,
  resetPushOnboardingDismissal,
  serviceWorkerUrl,
  subscribeDevice,
  unsubscribeCurrentDevice,
  urlBase64ToUint8Array,
} from '@/lib/notifications';

const DEVICE_ENDPOINT = 'https://push.example.test/send/device-a';

function fakeSubscription(endpoint = DEVICE_ENDPOINT) {
  return {
    endpoint,
    unsubscribe: vi.fn().mockResolvedValue(true),
    toJSON: () => ({
      endpoint,
      keys: { p256dh: 'test-p256dh-key', auth: 'test-auth-secret' },
    }),
  };
}

function installPushEnvironment(permission: NotificationPermission = 'default') {
  const notification = {
    permission,
    requestPermission: vi.fn().mockResolvedValue('granted' as NotificationPermission),
  };
  Object.defineProperty(window, 'Notification', { configurable: true, value: notification });
  Object.defineProperty(window, 'PushManager', { configurable: true, value: function PushManager() {} });

  const subscription = fakeSubscription();
  const getSubscription = vi.fn().mockResolvedValue(null);
  const subscribe = vi.fn().mockResolvedValue(subscription);
  const registration = { pushManager: { getSubscription, subscribe } };
  const register = vi.fn().mockResolvedValue(registration);
  const getRegistration = vi.fn().mockResolvedValue(undefined);

  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: {
      register,
      getRegistration,
      ready: Promise.resolve(registration),
    },
  });

  return {
    notification,
    subscription,
    registration,
    getSubscription,
    subscribe,
    register,
    getRegistration,
  };
}

function deleteWindowProperty(name: string): void {
  Reflect.deleteProperty(window, name);
}

function deleteNavigatorProperty(name: string): void {
  Reflect.deleteProperty(navigator, name);
}

function removePushEnvironment(): void {
  deleteWindowProperty('Notification');
  deleteWindowProperty('PushManager');
  deleteNavigatorProperty('serviceWorker');
}

afterEach(() => {
  removePushEnvironment();
  deleteNavigatorProperty('geolocation');
  vi.unstubAllGlobals();
  window.localStorage.clear();
  window.sessionStorage.clear();
});

describe('push support detection', () => {
  it('reports unsupported browsers and refuses to subscribe', async () => {
    removePushEnvironment();
    deleteWindowProperty('Notification');

    expect(isPushSupported()).toBe(false);
    expect(getNotificationPermission()).toBe('unsupported');
    await expect(subscribeDevice('AQID')).resolves.toEqual({ ok: false, reason: 'unsupported' });
  });

  it('builds the service worker URL with the API base for subscription refresh', () => {
    expect(serviceWorkerUrl()).toBe(`/sw.js?api=${encodeURIComponent(API_BASE_URL)}`);
    expect(serviceWorkerUrl()).toContain('sw.js?api=');
  });
});

describe('urlBase64ToUint8Array', () => {
  it('decodes URL-safe Base64 VAPID public keys into bytes for PushManager', () => {
    expect(Array.from(urlBase64ToUint8Array('AQID'))).toEqual([1, 2, 3]);
    expect(Array.from(urlBase64ToUint8Array('-_8'))).toEqual([251, 255]);
  });
});

describe('subscribeDevice', () => {
  it('never prompts for notification permission unless explicitly requested', async () => {
    const env = installPushEnvironment('default');

    await expect(subscribeDevice('AQID')).resolves.toEqual({ ok: false, reason: 'permission-needed' });
    expect(env.notification.requestPermission).not.toHaveBeenCalled();
    expect(env.register).not.toHaveBeenCalled();
    expect(env.subscribe).not.toHaveBeenCalled();
  });

  it('returns denied without prompting again when notifications are already blocked', async () => {
    const env = installPushEnvironment('denied');

    await expect(subscribeDevice('AQID', { requestPermission: true })).resolves.toEqual({
      ok: false,
      reason: 'denied',
    });
    expect(env.notification.requestPermission).not.toHaveBeenCalled();
    expect(env.register).not.toHaveBeenCalled();
  });

  it('handles a dismissed permission prompt and a refused permission without subscribing', async () => {
    const env = installPushEnvironment('default');
    env.notification.requestPermission.mockResolvedValueOnce('default');

    await expect(subscribeDevice('AQID', { requestPermission: true })).resolves.toEqual({
      ok: false,
      reason: 'dismissed',
    });
    expect(env.subscribe).not.toHaveBeenCalled();

    env.notification.requestPermission.mockResolvedValueOnce('denied');
    await expect(subscribeDevice('AQID', { requestPermission: true })).resolves.toEqual({
      ok: false,
      reason: 'denied',
    });
    expect(env.subscribe).not.toHaveBeenCalled();
    expect(env.register).not.toHaveBeenCalled();
  });

  it('registers the service worker, subscribes with the VAPID key and returns only endpoint/keys', async () => {
    const env = installPushEnvironment('default');
    env.notification.requestPermission.mockResolvedValueOnce('granted');

    const result = await subscribeDevice('AQID', { requestPermission: true });

    expect(env.notification.requestPermission).toHaveBeenCalledTimes(1);
    expect(env.getRegistration).toHaveBeenCalledWith('/');
    expect(env.register).toHaveBeenCalledWith(serviceWorkerUrl(), { scope: '/' });
    expect(env.subscribe).toHaveBeenCalledTimes(1);
    const subscribeOptions = env.subscribe.mock.calls[0]?.[0] as {
      userVisibleOnly: boolean;
      applicationServerKey: Uint8Array;
    };
    expect(subscribeOptions.userVisibleOnly).toBe(true);
    expect(Array.from(subscribeOptions.applicationServerKey)).toEqual([1, 2, 3]);

    expect(result).toEqual({
      ok: true,
      created: true,
      payload: {
        endpoint: DEVICE_ENDPOINT,
        keys: { p256dh: 'test-p256dh-key', auth: 'test-auth-secret' },
      },
    });
  });

  it('reuses an existing subscription and service worker registration without prompting', async () => {
    const env = installPushEnvironment('granted');
    const existing = fakeSubscription('https://push.example.test/send/existing');
    env.getRegistration.mockResolvedValue(env.registration);
    env.getSubscription.mockResolvedValue(existing);

    const result = await subscribeDevice('AQID');

    expect(env.notification.requestPermission).not.toHaveBeenCalled();
    expect(env.register).not.toHaveBeenCalled();
    expect(env.subscribe).not.toHaveBeenCalled();
    expect(result).toEqual({
      ok: true,
      created: false,
      payload: {
        endpoint: 'https://push.example.test/send/existing',
        keys: { p256dh: 'test-p256dh-key', auth: 'test-auth-secret' },
      },
    });
  });

  it('re-registers the service worker when an existing registration uses a different API base', async () => {
    const env = installPushEnvironment('granted');
    const currentScript = new URL(serviceWorkerUrl(), window.location.origin).href;
    const staleWorker = {
      active: { scriptURL: 'https://app.example.test/sw.js?api=https%3A%2F%2Fold-api.example.test%2Fapi' },
    } as unknown as ServiceWorkerRegistration;
    env.getRegistration.mockResolvedValue(staleWorker);
    env.getSubscription.mockResolvedValue(fakeSubscription());
    env.register.mockResolvedValue({ ...staleWorker, active: { scriptURL: currentScript } } as unknown as ServiceWorkerRegistration);

    const result = await subscribeDevice('AQID');

    expect(result.ok).toBe(true);
    expect(env.register).toHaveBeenCalledTimes(1);
    expect(env.register).toHaveBeenCalledWith(serviceWorkerUrl(), { scope: '/' });
    expect(env.subscribe).not.toHaveBeenCalled();
  });

  it('normalises browser subscription failures into a safe error result', async () => {
    const env = installPushEnvironment('granted');
    env.subscribe.mockRejectedValueOnce(new Error('Push service unavailable'));
    await expect(subscribeDevice('AQID')).resolves.toEqual({ ok: false, reason: 'error' });
  });
});

describe('device cleanup', () => {
  it('unregisters this browser on logout: deletes the endpoint first, then unsubscribes locally', async () => {
    const env = installPushEnvironment('granted');
    env.getRegistration.mockResolvedValue(env.registration);
    env.getSubscription.mockResolvedValue(env.subscription);
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ success: true, data: { subscribed: false } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    await releaseDevicePushOnLogout();

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${API_BASE_URL}/notifications/subscriptions`);
    expect(init.method).toBe('DELETE');
    expect(init.credentials).toBe('include');
    expect(init.headers).toMatchObject({ 'X-Requested-With': 'bhandara-web' });
    expect(JSON.parse(String(init.body))).toEqual({ endpoint: DEVICE_ENDPOINT });

    const headers = new Headers(init.headers);
    expect(headers.get('X-Requested-With')).toBe('bhandara-web');
    expect(env.subscription.unsubscribe).toHaveBeenCalledTimes(1);
    expect(fetchSpy.mock.invocationCallOrder[0]).toBeLessThan(
      env.subscription.unsubscribe.mock.invocationCallOrder[0] as number,
    );
  });

  it('still unsubscribes locally and never throws when the server cleanup fails', async () => {
    const env = installPushEnvironment('granted');
    env.getRegistration.mockResolvedValue(env.registration);
    env.getSubscription.mockResolvedValue(env.subscription);
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('offline'));

    await expect(releaseDevicePushOnLogout()).resolves.toBeUndefined();

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(env.subscription.unsubscribe).toHaveBeenCalledTimes(1);
  });

  it('does nothing for a browser without a push subscription', async () => {
    installPushEnvironment('granted');
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    expect(await getExistingPushSubscription()).toBeNull();
    await expect(releaseDevicePushOnLogout()).resolves.toBeUndefined();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('unsubscribes the current device and reports its removed endpoint', async () => {
    const env = installPushEnvironment('granted');
    env.getRegistration.mockResolvedValue(env.registration);
    env.getSubscription.mockResolvedValue(env.subscription);
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ success: true, data: { subscribed: false } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    expect(await unsubscribeCurrentDevice()).toBe(DEVICE_ENDPOINT);
    expect(env.subscription.unsubscribe).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(await unsubscribeCurrentDevice()).toBe(DEVICE_ENDPOINT);
  });
});

describe('requestDeviceLocation', () => {
  it('reads the device position once, rounds it to ~11 m and never watches continuously', async () => {
    const getCurrentPosition = vi.fn(
      (
        success: (position: { coords: { latitude: number; longitude: number } }) => void,
        _error: (failure: { code: number }) => void,
        _options?: PositionOptions,
      ) => {
        success({ coords: { latitude: 26.84671234, longitude: 80.94625678 } });
      },
    );
    const watchPosition = vi.fn();
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition, watchPosition },
    });

    await expect(requestDeviceLocation()).resolves.toEqual({ ok: true, lat: 26.8467, lng: 80.9463 });
    expect(getCurrentPosition).toHaveBeenCalledTimes(1);
    expect(watchPosition).not.toHaveBeenCalled();
    expect(getCurrentPosition.mock.calls[0]?.[2]).toMatchObject({ enableHighAccuracy: false, timeout: 10_000 });
  });

  it('explains blocked location access and suggests the map alternative', async () => {
    const getCurrentPosition = vi.fn(
      (
        _success: (position: unknown) => void,
        error: (failure: { code: number }) => void,
      ) => {
        error({ code: 1 });
      },
    );
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition },
    });

    const result = await requestDeviceLocation();
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.message).toContain('blocked');
      expect(result.message).toContain('map');
    }
  });

  it('reports unavailable location services and unsupported browsers clearly', async () => {
    const getCurrentPosition = vi.fn(
      (_success: (position: unknown) => void, error: (failure: { code: number }) => void) => {
        error({ code: 2 });
      },
    );
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition },
    });
    const unavailable = await requestDeviceLocation();
    expect(unavailable.ok).toBe(false);
    if (!unavailable.ok) {
      expect(unavailable.message).toContain('Could not get your current location');
      expect(unavailable.message).toContain('map');
    }

    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: undefined });
    const unsupported = await requestDeviceLocation();
    expect(unsupported.ok).toBe(false);
    if (!unsupported.ok) {
      expect(unsupported.message).toContain('does not support location access');
    }
  });
});

describe('onboarding flags', () => {
  it('shows onboarding only once after registration until it is consumed', () => {
    expect(peekShowPushOnboardingAfterRegister()).toBe(false);
    expect(consumeShowPushOnboardingAfterRegister()).toBe(false);

    markShowPushOnboardingAfterRegister();
    expect(peekShowPushOnboardingAfterRegister()).toBe(true);
    expect(consumeShowPushOnboardingAfterRegister()).toBe(true);
    expect(peekShowPushOnboardingAfterRegister()).toBe(false);
    expect(consumeShowPushOnboardingAfterRegister()).toBe(false);
  });

  it('remembers a dismissal until it is explicitly reset', () => {
    expect(isPushOnboardingDismissed()).toBe(false);
    dismissPushOnboarding();
    expect(isPushOnboardingDismissed()).toBe(true);
    expect(window.localStorage.getItem('bhandara:push-onboarding-dismissed')).toBe('1');
    resetPushOnboardingDismissal();
    expect(isPushOnboardingDismissed()).toBe(false);
  });
});
