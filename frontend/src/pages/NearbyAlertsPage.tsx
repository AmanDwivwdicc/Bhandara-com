import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import {
  AlertCircle,
  ArrowLeft,
  BellOff,
  BellRing,
  CheckCircle2,
  Info,
  Loader2,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { AlertLocationActions } from '@/components/notifications/AlertLocationActions';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  NOTIFICATION_PREFERENCES_KEY,
  useNotificationConfig,
  useNotificationPreferences,
} from '@/hooks/useNotifications';
import { api, errorMessage } from '@/lib/api';
import {
  getNotificationPermission,
  isPushSupported,
  subscribeDevice,
  unsubscribeCurrentDevice,
} from '@/lib/notifications';
import type { NotificationPreferences } from '@/types/api';

function formatUpdatedAt(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
  } catch {
    return date.toLocaleString();
  }
}

function pushFailureMessage(reason: 'unsupported' | 'denied' | 'permission-needed' | 'dismissed' | 'error'): string {
  switch (reason) {
    case 'unsupported':
      return 'This browser does not support nearby alerts. On iPhone or iPad, add Bhandara.com to your Home Screen first (iOS 16.4+).';
    case 'denied':
      return 'Notifications are blocked in your browser. Open your browser’s site settings (usually behind the lock or site icon in the address bar), allow notifications for Bhandara.com, then try again.';
    case 'permission-needed':
      return 'Allow notifications to turn on nearby alerts for this browser.';
    case 'dismissed':
      return 'Notifications were not allowed. You can try again whenever you’re ready.';
    default:
      return 'Could not turn on notifications on this device. Please try again.';
  }
}

function LoadingSkeleton() {
  return (
    <div className="space-y-5" aria-hidden="true">
      <div className="rounded-3xl border border-maroon-900/10 bg-cream-50 p-6 shadow-card">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="mt-3 h-4 w-full max-w-lg" />
        <Skeleton className="mt-2 h-4 w-3/4" />
        <Skeleton className="mt-5 h-10 w-48 rounded-full" />
      </div>
      <div className="rounded-3xl border border-maroon-900/10 bg-cream-50 p-6 shadow-card">
        <Skeleton className="h-5 w-36" />
        <Skeleton className="mt-3 h-4 w-2/3" />
        <Skeleton className="mt-5 h-10 w-64 rounded-full" />
      </div>
    </div>
  );
}

export function NearbyAlertsPage() {
  const queryClient = useQueryClient();
  const configQuery = useNotificationConfig();
  const preferencesQuery = useNotificationPreferences();

  const [enabling, setEnabling] = useState(false);
  const [disabling, setDisabling] = useState(false);
  const [registeringDevice, setRegisteringDevice] = useState(false);
  const [removingLocation, setRemovingLocation] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const preferences = preferencesQuery.data ?? null;
  const config = configQuery.data ?? null;
  const usablePublicKey =
    configQuery.isSuccess && config?.enabled && config.publicKey ? config.publicKey : null;
  const supported = isPushSupported();
  const permission = getNotificationPermission();
  const radiusKm = preferences?.radiusKm ?? config?.radiusKm ?? 10;
  const location = preferences?.location ?? null;
  const pushEnabled = Boolean(preferences?.pushEnabled);

  function applyPreferences(next: NotificationPreferences) {
    queryClient.setQueryData(NOTIFICATION_PREFERENCES_KEY, next);
  }

  async function handleEnable() {
    setActionError(null);
    if (!usablePublicKey) {
      setActionError('Nearby alerts are not available right now.');
      return;
    }
    const publicKey = usablePublicKey;
    if (!location) {
      setActionError('Add your alert area first, then turn on nearby alerts.');
      return;
    }
    setEnabling(true);
    const result = await subscribeDevice(publicKey, { requestPermission: true });
    if (!result.ok) {
      setActionError(pushFailureMessage(result.reason));
      setEnabling(false);
      return;
    }
    try {
      await api.post('/notifications/subscriptions', result.payload);
      const response = await api.put<NotificationPreferences>('/notifications/preferences', {
        pushEnabled: true,
      });
      applyPreferences(response.data);
      toast.success('Nearby alerts are now on for this device.');
    } catch (caught) {
      // Do not leave a device subscription behind if opting in failed.
      void api.delete('/notifications/subscriptions', { endpoint: result.payload.endpoint }).catch(() => undefined);
      setActionError(errorMessage(caught, 'Could not turn on nearby alerts. Please try again.'));
    } finally {
      setEnabling(false);
    }
  }

  async function handleRegisterThisDevice() {
    setActionError(null);
    if (!usablePublicKey) {
      setActionError('Nearby alerts are not available right now.');
      return;
    }
    const publicKey = usablePublicKey;
    setRegisteringDevice(true);
    const result = await subscribeDevice(publicKey, { requestPermission: true });
    if (!result.ok) {
      setActionError(pushFailureMessage(result.reason));
      setRegisteringDevice(false);
      return;
    }
    try {
      await api.post('/notifications/subscriptions', result.payload);
      toast.success('This browser will now receive nearby alerts.');
    } catch (caught) {
      void unsubscribeCurrentDevice();
      setActionError(errorMessage(caught, 'Could not register this browser. Please try again.'));
    } finally {
      setRegisteringDevice(false);
    }
  }

  async function handleDisable() {
    setActionError(null);
    setDisabling(true);
    try {
      const response = await api.put<NotificationPreferences>('/notifications/preferences', {
        pushEnabled: false,
      });
      applyPreferences(response.data);
      // The API removed every stored subscription for this account; also release this browser's.
      await unsubscribeCurrentDevice();
      toast.success('Nearby alerts are off.');
    } catch (caught) {
      setActionError(errorMessage(caught, 'Could not turn off nearby alerts. Please try again.'));
    } finally {
      setDisabling(false);
    }
  }

  async function handleRemoveLocation() {
    setActionError(null);
    setRemovingLocation(true);
    try {
      const response = await api.put<NotificationPreferences>('/notifications/preferences', {
        location: null,
      });
      applyPreferences(response.data);
      await unsubscribeCurrentDevice();
      toast.success('Alert area removed and nearby alerts turned off.');
    } catch (caught) {
      setActionError(errorMessage(caught, 'Could not remove your alert area. Please try again.'));
    } finally {
      setRemovingLocation(false);
    }
  }

  const configUsable = Boolean(usablePublicKey);
  const configPending = configQuery.isPending;
  const configFailed = configQuery.isError;

  function renderStatusContent() {
    if (configPending) {
      return (
        <div className="flex items-center gap-3 text-sm text-ink-soft" role="status">
          <Loader2 className="size-5 animate-spin text-maroon-600" aria-hidden="true" />
          Checking whether nearby alerts are available…
        </div>
      );
    }

    if (configFailed) {
      return (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5 text-sm text-red-900">
            <AlertCircle className="mt-0.5 size-5 shrink-0 text-red-700" aria-hidden="true" />
            <div>
              <p className="font-bold">Could not check alert availability</p>
              <p className="mt-0.5 text-xs leading-relaxed text-red-800/85">
                {errorMessage(configQuery.error, 'Please check your connection and try again.')}
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="w-fit shrink-0 border-red-300 bg-cream-50 text-red-900 hover:bg-red-100"
            onClick={() => void configQuery.refetch()}
          >
            <RefreshCw className="size-3.5" aria-hidden="true" /> Try again
          </Button>
        </div>
      );
    }

    if (!config?.enabled) {
      return (
        <div className="space-y-3">
          <div className="flex items-start gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-amber-100 text-amber-800">
              <Info className="size-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-xl font-semibold text-maroon-900">
                Nearby alerts are unavailable right now
              </h2>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-ink-soft">
                Push notifications are not configured on this server, so new-event alerts cannot be sent. You can
                still save an alert area below and turn alerts on later once the service is available.
              </p>
            </div>
          </div>
          {pushEnabled ? (
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-xs font-semibold text-amber-800">
                Your account is opted in, but alerts are paused until push notifications are configured.
              </p>
              <Button type="button" variant="outline" onClick={() => void handleDisable()} loading={disabling}>
                <BellOff className="size-4" aria-hidden="true" /> Turn off alerts
              </Button>
            </div>
          ) : null}
        </div>
      );
    }

    if (!supported) {
      return (
        <div className="space-y-3">
          <div className="flex items-start gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-amber-100 text-amber-800">
              <BellOff className="size-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-xl font-semibold text-maroon-900">
                This browser cannot show nearby alerts
              </h2>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-ink-soft">
                Nearby alerts need a browser with Web Push support. On iPhone or iPad, open Bhandara.com in Safari,
                tap Share → Add to Home Screen (iOS 16.4+), then turn on alerts from the installed app. In-app
                browsers such as Instagram or Facebook usually cannot receive notifications.
              </p>
            </div>
          </div>
          {pushEnabled ? (
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-xs font-semibold text-maroon-800">
                Alerts are on for your account on other devices.
              </p>
              <Button type="button" variant="outline" onClick={() => void handleDisable()} loading={disabling}>
                <BellOff className="size-4" aria-hidden="true" /> Turn off alerts
              </Button>
            </div>
          ) : null}
        </div>
      );
    }

    if (permission === 'denied') {
      return (
        <div className="space-y-3">
          <div className="flex items-start gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-amber-100 text-amber-800">
              <BellOff className="size-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-xl font-semibold text-maroon-900">
                Notifications are blocked in this browser
              </h2>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-ink-soft">
                Bhandara.com cannot ask for notification permission again while it is blocked. Open this site’s
                settings in your browser (usually behind the lock or site icon in the address bar), change
                Notifications to Allow, then reload this page. You can still manage your alert area below.
              </p>
            </div>
          </div>
          {pushEnabled ? (
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-xs font-semibold text-maroon-800">
                Alerts are on for your account on other allowed devices.
              </p>
              <Button type="button" variant="outline" onClick={() => void handleDisable()} loading={disabling}>
                <BellOff className="size-4" aria-hidden="true" /> Turn off alerts
              </Button>
            </div>
          ) : null}
        </div>
      );
    }

    if (pushEnabled) {
      return (
        <div className="space-y-4">
          <div className="flex items-start gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-emerald-100 text-emerald-800">
              <BellRing className="size-5" aria-hidden="true" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-xl font-semibold text-maroon-900">Nearby alerts are on</h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                  <CheckCircle2 className="size-3.5" aria-hidden="true" /> Active
                </span>
              </div>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-ink-soft">
                We’ll notify you when a new public or organizer-approved event is posted within {radiusKm} km of
                your alert area. Each event triggers at most one alert per account, delivered to every registered
                device.
              </p>
            </div>
          </div>

          {permission === 'granted' ? (
            <p className="flex items-start gap-2 rounded-xl bg-emerald-50 px-3.5 py-2.5 text-[13px] font-medium text-emerald-900">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              This browser is allowed to show notifications. Alerts are delivered even when Bhandara.com is not
              open.
            </p>
          ) : (
            <div className="flex flex-col gap-3 rounded-xl border border-saffron-200 bg-saffron-50/70 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[13px] leading-relaxed text-maroon-900">
                Alerts are on for your account, but this browser hasn’t allowed notifications yet. Allow them to get
                nearby alerts on this device too.
              </p>
              <Button
                type="button"
                size="sm"
                className="w-fit shrink-0"
                onClick={() => void handleRegisterThisDevice()}
                loading={registeringDevice}
              >
                <BellRing className="size-4" aria-hidden="true" /> Allow on this browser
              </Button>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" variant="outline" onClick={() => void handleDisable()} loading={disabling}>
              <BellOff className="size-4" aria-hidden="true" /> Turn off alerts
            </Button>
            <span className="text-xs text-ink-muted">Turning alerts off removes all registered devices.</span>
          </div>
        </div>
      );
    }

    return (
      <div className="space-y-4">
        <div className="flex items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-saffron-100 text-saffron-800">
            <BellRing className="size-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-display text-xl font-semibold text-maroon-900">Turn on nearby alerts</h2>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-ink-soft">
              Discover celebrations happening near you! Allow location access so Bhandara.com can notify you when a
              new event is posted within {radiusKm} km of your alert area.
            </p>
          </div>
        </div>

        {!location ? (
          <p className="rounded-xl bg-cream-100/80 px-3.5 py-2.5 text-[13px] text-ink-soft">
            Save an alert area first (use your current location once or choose on the map), then turn on nearby
            alerts.
          </p>
        ) : null}

        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            onClick={() => void handleEnable()}
            loading={enabling}
            disabled={!configUsable || !location}
          >
            <BellRing className="size-4" aria-hidden="true" /> Turn on nearby alerts
          </Button>
          <span className="text-xs text-ink-muted">
            Your browser will ask for notification permission. Nothing is sent without your click.
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="pb-10">
      <div className="landing-pattern border-b border-maroon-900/8">
        <div className="mx-auto max-w-4xl px-4 pb-8 pt-8 sm:px-6 sm:pb-10 sm:pt-10">
          <Link
            to="/explore"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-maroon-700 underline-offset-4 hover:underline"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" /> Back to explore
          </Link>
          <span className="mt-4 block text-xs font-bold uppercase tracking-[0.18em] text-saffron-700">
            Location-based alerts
          </span>
          <h1 className="mt-2 flex items-center gap-2.5 font-display text-3xl font-bold leading-tight text-maroon-950 sm:text-4xl">
            <BellRing className="size-8 shrink-0 text-maroon-600" aria-hidden="true" /> Nearby alerts
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-soft sm:text-base">
            Get a web notification when someone posts a new celebration within {radiusKm} km of your saved alert
            area. You control your area and can turn alerts on or off anytime.
          </p>
        </div>
      </div>

      <div className="mx-auto max-w-4xl space-y-5 px-4 pt-8 sm:px-6 sm:pt-10">
        {preferencesQuery.isPending ? (
          <LoadingSkeleton />
        ) : preferencesQuery.isError || !preferences ? (
          <div className="rounded-3xl border border-red-200 bg-red-50/70 p-5 sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5 text-sm text-red-900">
                <AlertCircle className="mt-0.5 size-5 shrink-0 text-red-700" aria-hidden="true" />
                <div>
                  <p className="font-bold">Could not load your alert settings</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-red-800/85">
                    {errorMessage(preferencesQuery.error, 'Please check your connection and try again.')}
                  </p>
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                className="w-fit shrink-0 border-red-300 bg-cream-50 text-red-900 hover:bg-red-100"
                onClick={() => void preferencesQuery.refetch()}
              >
                <RefreshCw className="size-3.5" aria-hidden="true" /> Try again
              </Button>
            </div>
          </div>
        ) : (
          <>
            <section
              aria-labelledby="alert-status-heading"
              className="rounded-3xl border border-maroon-900/10 bg-cream-50 p-5 shadow-card sm:p-6"
            >
              <h2 id="alert-status-heading" className="sr-only">
                Alert status
              </h2>
              {renderStatusContent()}
              {actionError ? (
                <p
                  role="alert"
                  className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-800"
                >
                  <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> {actionError}
                </p>
              ) : null}
            </section>

            <section
              aria-labelledby="alert-location-heading"
              className="rounded-3xl border border-maroon-900/10 bg-cream-50 p-5 shadow-card sm:p-6"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-maroon-100 text-maroon-700">
                    <MapPin className="size-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h2 id="alert-location-heading" className="font-display text-xl font-semibold text-maroon-900">
                      Your alert area
                    </h2>
                    <p className="mt-1 max-w-xl text-sm leading-relaxed text-ink-soft">
                      Only new events within {radiusKm} km of this point trigger an alert. You can update it or
                      remove it at any time.
                    </p>
                  </div>
                </div>
                {location ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-red-700 hover:bg-red-50 hover:text-red-800"
                    onClick={() => void handleRemoveLocation()}
                    loading={removingLocation}
                  >
                    <Trash2 className="size-4" aria-hidden="true" /> Remove location
                  </Button>
                ) : null}
              </div>

              {location ? (
                <div className="mt-5 space-y-4">
                  <div className="rounded-2xl border border-maroon-900/10 bg-cream-100/70 px-4 py-3.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-maroon-950">{location.label || 'Saved alert area'}</p>
                      <span className="inline-flex items-center rounded-full bg-maroon-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-maroon-800">
                        {location.source === 'DEVICE' ? 'Current location' : 'Chosen on map'}
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-medium text-ink-muted">
                      {location.lat.toFixed(3)}°, {location.lng.toFixed(3)}°
                      {formatUpdatedAt(location.updatedAt) ? ` · Updated ${formatUpdatedAt(location.updatedAt)}` : ''}
                    </p>
                    {pushEnabled ? (
                      <p className="mt-2 text-xs leading-relaxed text-ink-soft">
                        Changing your alert area updates where future alerts are matched. Nearby alerts stay on.
                      </p>
                    ) : null}
                  </div>

                  <AlertLocationActions
                    deviceLabel="Use my current location"
                    mapLabel="Change on map"
                    initialLocation={location}
                    onSaved={() => toast.success('Alert area updated.')}
                  />

                  <p className="text-xs leading-relaxed text-ink-muted">
                    Removing your alert area also turns nearby alerts off and removes all registered devices.
                  </p>
                </div>
              ) : (
                <div className="mt-5 space-y-4">
                  <p className="rounded-2xl border border-dashed border-maroon-900/15 bg-cream-100/50 px-4 py-3 text-sm text-ink-soft">
                    No alert area saved yet. Use your current location once or pick an area on the map. You can also
                    pick a different area — for example, the neighbourhood you’ll be visiting this weekend.
                  </p>
                  <AlertLocationActions
                    deviceLabel="Use my location"
                    mapLabel="Choose on map"
                    onSaved={() => toast.success('Alert area saved.')}
                  />
                </div>
              )}
            </section>

            <section
              aria-labelledby="alert-privacy-heading"
              className="rounded-3xl border border-maroon-900/10 bg-cream-50 p-5 shadow-card sm:p-6"
            >
              <div className="flex items-start gap-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-saffron-100 text-saffron-700">
                  <ShieldCheck className="size-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2 id="alert-privacy-heading" className="font-display text-xl font-semibold text-maroon-900">
                    Your privacy
                  </h2>
                  <ul className="mt-3 space-y-2.5 text-sm leading-relaxed text-ink-soft">
                    <li className="flex gap-2.5">
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-maroon-600" aria-hidden="true" />
                      Your alert area is private to your account. It is never shown on event pages, your profile,
                      the leaderboard or inside notifications.
                    </li>
                    <li className="flex gap-2.5">
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-maroon-600" aria-hidden="true" />
                      We read your device location once, only when you tap “Use my location” or choose it in the map
                      picker. There is no background tracking.
                    </li>
                    <li className="flex gap-2.5">
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-maroon-600" aria-hidden="true" />
                      Alerts are only sent for newly published events — never for edits, rejected or removed events,
                      and never more than once per event per account.
                    </li>
                    <li className="flex gap-2.5">
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-maroon-600" aria-hidden="true" />
                      You can update or delete your alert area and turn alerts off at any time. Logging out of this
                      browser unregisters its alerts for your account.
                    </li>
                  </ul>
                  <p className="mt-4 rounded-xl bg-cream-100/80 px-3.5 py-2.5 text-xs leading-relaxed text-ink-soft">
                    <strong className="font-bold text-maroon-900">iPhone or iPad:</strong> Web Push works in Safari
                    16.4+ after adding Bhandara.com to your Home Screen (Share → Add to Home Screen). Turn alerts on
                    from that Home Screen app. In-app browsers (such as Instagram or Facebook) may not support push
                    notifications.
                  </p>
                </div>
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
