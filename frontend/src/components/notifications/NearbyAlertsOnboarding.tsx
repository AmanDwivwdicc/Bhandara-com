import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { BellRing, CheckCircle2, ShieldCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { AlertLocationActions } from '@/components/notifications/AlertLocationActions';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useAuth } from '@/hooks/auth-context';
import { NOTIFICATION_PREFERENCES_KEY, useNotificationConfig } from '@/hooks/useNotifications';
import { api, errorMessage } from '@/lib/api';
import {
  consumeShowPushOnboardingAfterRegister,
  dismissPushOnboarding,
  getNotificationPermission,
  isPushOnboardingDismissed,
  isPushSupported,
  peekShowPushOnboardingAfterRegister,
  subscribeDevice,
} from '@/lib/notifications';
import type { NotificationPreferences } from '@/types/api';

type OnboardingStep = 'intro' | 'location' | 'permission' | 'done';

function NearbyAlertsOnboardingDialog({
  publicKey,
  onClosed,
}: {
  publicKey: string;
  onClosed: () => void;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(true);
  const [step, setStep] = useState<OnboardingStep>('intro');
  const [permissionIssue, setPermissionIssue] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function finishAndClose() {
    consumeShowPushOnboardingAfterRegister();
    setOpen(false);
    onClosed();
  }

  function dismiss() {
    dismissPushOnboarding();
    finishAndClose();
  }

  function handleOpenChange(nextOpen: boolean) {
    if (nextOpen) {
      setOpen(true);
      return;
    }
    // Closing the dialog (X, Escape, backdrop) before finishing counts as "Not now".
    if (step === 'done') {
      finishAndClose();
      return;
    }
    dismiss();
  }

  async function handleEnableNotifications() {
    setBusy(true);
    setPermissionIssue(null);
    const result = await subscribeDevice(publicKey, { requestPermission: true });

    if (!result.ok) {
      setBusy(false);
      if (result.reason === 'denied') {
        dismissPushOnboarding();
        setPermissionIssue(
          'Notifications are blocked in your browser. To allow them, open your browser’s site settings (usually behind the lock or site icon in the address bar), enable notifications for Bhandara.com, then turn on alerts from the Nearby alerts page.',
        );
      } else if (result.reason === 'unsupported') {
        dismissPushOnboarding();
        setPermissionIssue(
          'This browser does not support nearby alerts. On iPhone or iPad, add Bhandara.com to your Home Screen first.',
        );
      } else if (result.reason === 'dismissed') {
        setPermissionIssue('Notifications were not allowed. You can turn them on anytime from Nearby alerts.');
      } else {
        setPermissionIssue('Could not turn on notifications on this device. Please try again.');
      }
      return;
    }

    try {
      await api.post('/notifications/subscriptions', result.payload);
      const response = await api.put<NotificationPreferences>('/notifications/preferences', {
        pushEnabled: true,
      });
      queryClient.setQueryData(NOTIFICATION_PREFERENCES_KEY, response.data);
      consumeShowPushOnboardingAfterRegister();
      setStep('done');
    } catch (caught) {
      // Do not leave a subscription on the server if opting in failed.
      void api
        .delete('/notifications/subscriptions', { endpoint: result.payload.endpoint })
        .catch(() => undefined);
      setPermissionIssue(errorMessage(caught, 'Could not turn on nearby alerts. Please try again.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-lg">
        {step === 'intro' ? (
          <>
            <DialogHeader>
              <span className="mb-1 inline-flex w-fit items-center gap-1.5 rounded-full bg-saffron-100 px-3 py-1 text-xs font-bold text-saffron-800">
                <BellRing className="size-3.5" aria-hidden="true" /> Nearby alerts
              </span>
              <DialogTitle>Get nearby celebration alerts</DialogTitle>
              <DialogDescription>
                Discover celebrations happening near you! Allow location access so Bhandara.com can notify you when
                a new event is posted within 10 km.
              </DialogDescription>
            </DialogHeader>
            <DialogBody className="space-y-3">
              <ul className="space-y-2.5 text-sm leading-relaxed text-ink-soft">
                <li className="flex gap-2.5">
                  <ShieldCheck className="mt-0.5 size-4 shrink-0 text-maroon-600" aria-hidden="true" />
                  We save one alert location on your account and only use it to match new events within 10 km. It is
                  never shown publicly.
                </li>
                <li className="flex gap-2.5">
                  <ShieldCheck className="mt-0.5 size-4 shrink-0 text-maroon-600" aria-hidden="true" />
                  No background tracking — your location is read only when you tap “Use my location”, or chosen by
                  you on the map.
                </li>
                <li className="flex gap-2.5">
                  <ShieldCheck className="mt-0.5 size-4 shrink-0 text-maroon-600" aria-hidden="true" />
                  You can update or remove your location and turn alerts off anytime from Nearby alerts in your
                  account menu.
                </li>
              </ul>
              <p className="rounded-xl bg-cream-100/80 px-3.5 py-2.5 text-xs leading-relaxed text-ink-soft">
                On iPhone or iPad, add Bhandara.com to your Home Screen first (iOS 16.4+). You can also set this up
                later — your account works without it.
              </p>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={dismiss}>
                Not now
              </Button>
              <Button type="button" onClick={() => setStep('location')}>
                Set up alerts
              </Button>
            </DialogFooter>
          </>
        ) : null}

        {step === 'location' ? (
          <>
            <DialogHeader>
              <span className="mb-1 inline-flex w-fit items-center gap-1.5 rounded-full bg-saffron-100 px-3 py-1 text-xs font-bold text-saffron-800">
                <BellRing className="size-3.5" aria-hidden="true" /> Step 1 of 2
              </span>
              <DialogTitle>Where should we look for celebrations?</DialogTitle>
              <DialogDescription>
                Use your current location once, or pick an area on the map. This point is saved privately to your
                account only to match new events within 10 km.
              </DialogDescription>
            </DialogHeader>
            <DialogBody className="space-y-3">
              <AlertLocationActions
                deviceLabel="Use my location"
                mapLabel="Pick on map"
                onSaved={() => setStep('permission')}
              />
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setStep('intro')}>
                Back
              </Button>
              <Button type="button" variant="outline" onClick={dismiss}>
                Not now
              </Button>
            </DialogFooter>
          </>
        ) : null}

        {step === 'permission' ? (
          <>
            <DialogHeader>
              <span className="mb-1 inline-flex w-fit items-center gap-1.5 rounded-full bg-saffron-100 px-3 py-1 text-xs font-bold text-saffron-800">
                <BellRing className="size-3.5" aria-hidden="true" /> Step 2 of 2
              </span>
              <DialogTitle>Turn on nearby alerts</DialogTitle>
              <DialogDescription>
                Your alert area is saved. Allow browser notifications once and we’ll let you know when someone
                shares a new celebration within 10 km of it.
              </DialogDescription>
            </DialogHeader>
            <DialogBody className="space-y-3">
              {permissionIssue ? (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm font-medium text-red-800"
                >
                  <p>{permissionIssue}</p>
                </div>
              ) : (
                <p className="text-sm leading-relaxed text-ink-soft">
                  Your browser will ask for permission to show notifications. We only send short alerts when a new
                  public or organizer-approved event is posted within 10 km. You can turn them off anytime.
                </p>
              )}
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setStep('location')} disabled={busy}>
                Back
              </Button>
              <Button type="button" onClick={() => void handleEnableNotifications()} loading={busy}>
                Allow notifications
              </Button>
            </DialogFooter>
          </>
        ) : null}

        {step === 'done' ? (
          <>
            <DialogHeader>
              <span className="mb-1 inline-flex w-fit items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                <CheckCircle2 className="size-3.5" aria-hidden="true" /> Nearby alerts on
              </span>
              <DialogTitle>You’re all set!</DialogTitle>
              <DialogDescription>
                We’ll notify this device when a new event is posted within 10 km of your alert area. You can update
                your area or turn alerts off anytime.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={finishAndClose}>
                Done
              </Button>
              <Button
                type="button"
                onClick={() => {
                  finishAndClose();
                  navigate('/nearby-alerts');
                }}
              >
                View nearby alerts
              </Button>
            </DialogFooter>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

/**
 * One-time onboarding shown after signup. Every sensitive action needs an
 * explicit click: browser geolocation only on "Use my location" / map pick,
 * browser notification permission only on "Allow notifications".
 */
export function NearbyAlertsOnboarding() {
  const { user } = useAuth();
  const configQuery = useNotificationConfig();
  const [closed, setClosed] = useState(false);

  const pending = peekShowPushOnboardingAfterRegister();
  const configReady = configQuery.isSuccess;
  const eligible = Boolean(
    user &&
      !closed &&
      pending &&
      configReady &&
      configQuery.data?.enabled &&
      configQuery.data.publicKey &&
      isPushSupported() &&
      getNotificationPermission() !== 'denied' &&
      !isPushOnboardingDismissed(),
  );

  // If the flag cannot be used (signed out, push unavailable or permission
  // already denied), clear it without prompting the user.
  useEffect(() => {
    if (!pending) return;
    if (!user || (configReady && !eligible)) {
      consumeShowPushOnboardingAfterRegister();
    }
  }, [pending, user, configReady, eligible]);

  if (!eligible || !configQuery.data?.publicKey) return null;
  return (
    <NearbyAlertsOnboardingDialog
      publicKey={configQuery.data.publicKey}
      onClosed={() => setClosed(true)}
    />
  );
}
