import { useEffect, useRef } from 'react';
import { useAuth } from '@/hooks/auth-context';
import { useNotificationConfig, useNotificationPreferences } from '@/hooks/useNotifications';
import { api } from '@/lib/api';
import { getNotificationPermission, subscribeDevice } from '@/lib/notifications';

/**
 * Keeps this browser's push subscription in sync with the signed-in account.
 * On every app load (and whenever prefs change) for an opted-in user with a
 * saved location and granted permission, it re-registers the current browser
 * subscription with the API. It never prompts for permission and never
 * registers subscriptions while the user is opted out.
 */
export function NotificationSync() {
  const { user } = useAuth();
  const configQuery = useNotificationConfig();
  const preferencesQuery = useNotificationPreferences();
  const syncedKeyRef = useRef<string | null>(null);

  const userId = user?.id ?? null;
  const publicKey = configQuery.data?.enabled ? configQuery.data.publicKey : null;
  const pushEnabled = Boolean(preferencesQuery.data?.pushEnabled);
  const hasLocation = Boolean(preferencesQuery.data?.location);
  const locationUpdatedAt = preferencesQuery.data?.location?.updatedAt ?? '';

  useEffect(() => {
    if (!userId) {
      syncedKeyRef.current = null;
      return;
    }
    if (!publicKey || !pushEnabled || !hasLocation) return;
    if (getNotificationPermission() !== 'granted') return;

    const key = `${userId}|${publicKey}|${pushEnabled}|${locationUpdatedAt}`;
    if (syncedKeyRef.current === key) return;
    syncedKeyRef.current = key;

    void (async () => {
      const result = await subscribeDevice(publicKey, { requestPermission: false });
      if (!result.ok) {
        if (syncedKeyRef.current === key) syncedKeyRef.current = null;
        return;
      }
      try {
        await api.post('/notifications/subscriptions', result.payload);
      } catch {
        if (syncedKeyRef.current === key) syncedKeyRef.current = null;
      }
    })();
  }, [userId, publicKey, pushEnabled, hasLocation, locationUpdatedAt]);

  return null;
}
