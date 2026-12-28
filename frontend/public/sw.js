/* Bhandara.com service worker — nearby celebration Web Push only.
 * It does not cache app pages, read cookies, or track anything; it displays
 * push messages and opens the matching event page when a notification is tapped.
 */
const DEFAULT_TITLE = 'Bhandara nearby';
const FALLBACK_BODY = "You have a Bhandara nearby! Discover what's happening around you on Bhandara.com.";
const FALLBACK_TAG = 'bhandara-nearby';

/* API base URL is passed at registration time (?api=https://api.example.com/api)
 * so pushsubscriptionchange can re-register rotated subscriptions even when no tab is open. */
const API_BASE = (() => {
  try {
    const configured = new URL(self.location.href).searchParams.get('api');
    return (configured || '/api').replace(/\/+$/, '');
  } catch {
    return '/api';
  }
})();

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

function safeTargetUrl(rawUrl) {
  const home = new URL('/', self.location.origin).href;
  if (typeof rawUrl !== 'string' || !rawUrl || rawUrl.startsWith('//')) return home;
  try {
    // Accepts app-relative paths ("/events/abc") and same-origin absolute URLs
    // (the notification payload stores the resolved URL from the push handler).
    const url = new URL(rawUrl, self.location.origin);
    return url.origin === self.location.origin ? url.href : home;
  } catch {
    return home;
  }
}

function readPushData(event) {
  if (!event.data) return {};
  try {
    const parsed = event.data.json();
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

self.addEventListener('push', (event) => {
  const data = readPushData(event);

  const title = typeof data.title === 'string' && data.title.trim() ? data.title : DEFAULT_TITLE;
  const body = typeof data.body === 'string' && data.body.trim() ? data.body : FALLBACK_BODY;
  const tag = typeof data.tag === 'string' && data.tag ? data.tag : FALLBACK_TAG;
  const targetUrl = safeTargetUrl(data.url);

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/favicon.svg',
      badge: '/favicon.svg',
      tag,
      data: { url: targetUrl },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawUrl = event.notification.data && event.notification.data.url;
  const targetUrl = safeTargetUrl(typeof rawUrl === 'string' ? rawUrl : '/');

  event.waitUntil(
    (async () => {
      const openClients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of openClients) {
        if (client && 'focus' in client) {
          if ('navigate' in client) {
            try {
              const navigated = await client.navigate(targetUrl);
              if (navigated && 'focus' in navigated) {
                await navigated.focus();
                return undefined;
              }
            } catch {
              // Fall through and focus the existing tab.
            }
          }
          try {
            const focused = await client.focus();
            if (focused) return undefined;
          } catch {
            // Try the next client.
          }
        }
      }
      if (self.clients.openWindow) {
        try {
          const opened = await self.clients.openWindow(targetUrl);
          if (opened) return undefined;
        } catch {
          // Nothing else we can do; the notification was still dismissed.
        }
      }
      return undefined;
    })(),
  );
});

/* The browser rotated or invalidated the subscription. Re-subscribe and send the
 * new endpoint to the API. If this fails (e.g. the user is logged out), the app
 * re-registers the current subscription the next time it loads. */
self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(
    (async () => {
      try {
        let subscription = event.newSubscription || null;
        if (!subscription && event.oldSubscription) {
          const key = event.oldSubscription.options && event.oldSubscription.options.applicationServerKey;
          subscription = await self.registration.pushManager.subscribe(
            key ? { userVisibleOnly: true, applicationServerKey: key } : { userVisibleOnly: true },
          );
        }
        if (!subscription) return;
        const json = subscription.toJSON();
        if (!json.endpoint || !json.keys || !json.keys.p256dh || !json.keys.auth) return;
        await fetch(`${API_BASE}/notifications/subscriptions`, {
          method: 'POST',
          credentials: 'include',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
            'X-Requested-With': 'bhandara-web',
          },
          body: JSON.stringify({
            endpoint: json.endpoint,
            keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
          }),
        });
      } catch {
        // Re-registration on the next app load will recover.
      }
    })(),
  );
});
