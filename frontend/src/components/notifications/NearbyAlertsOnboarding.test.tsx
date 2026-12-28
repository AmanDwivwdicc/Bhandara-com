import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NearbyAlertsOnboarding } from '@/components/notifications/NearbyAlertsOnboarding';
import * as notificationsLib from '@/lib/notifications';
import {
  dismissPushOnboarding,
  markShowPushOnboardingAfterRegister,
  PUSH_ONBOARDING_DISMISSED_KEY,
  peekShowPushOnboardingAfterRegister,
} from '@/lib/notifications';
import { loggedInAuth, TestProviders } from '@/test/render';
import { installNotificationServer, TEST_SUBSCRIPTION } from '@/test/notifications';

vi.mock('@/lib/notifications', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/notifications')>();
  return {
    ...actual,
    getNotificationPermission: vi.fn(),
    isPushSupported: vi.fn(),
    requestDeviceLocation: vi.fn(),
    subscribeDevice: vi.fn(),
  };
});

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock('@/components/map/LocationPicker', () => ({
  LocationPicker: ({
    open,
    onOpenChange,
    onConfirm,
  }: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onConfirm: (picked: { lat: number; lng: number; label: string }) => void;
  }) =>
    open ? (
      <div>
        <p>Mock map picker</p>
        <button
          type="button"
          onClick={() => {
            onConfirm({ lat: 26.8467, lng: 80.9462, label: 'Hazratganj' });
            onOpenChange(false);
          }}
        >
          Use test location
        </button>
      </div>
    ) : null,
}));

const notificationMocks = vi.mocked(notificationsLib);

function renderOnboarding() {
  return render(
    <MemoryRouter>
      <TestProviders auth={loggedInAuth()}>
        <NearbyAlertsOnboarding />
      </TestProviders>
    </MemoryRouter>,
  );
}

async function openSetupStep() {
  await screen.findByRole('dialog');
  fireEvent.click(screen.getByRole('button', { name: 'Set up alerts' }));
  await screen.findByRole('heading', { name: 'Where should we look for celebrations?' });
}

async function reachPermissionStepWithDeviceLocation() {
  await openSetupStep();
  fireEvent.click(screen.getByRole('button', { name: 'Use my location' }));
  await screen.findByRole('heading', { name: 'Turn on nearby alerts' });
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  window.sessionStorage.clear();
  notificationMocks.isPushSupported.mockReturnValue(true);
  notificationMocks.getNotificationPermission.mockReturnValue('default');
  notificationMocks.requestDeviceLocation.mockResolvedValue({ ok: true, lat: 26.8467, lng: 80.9462 });
  notificationMocks.subscribeDevice.mockResolvedValue({
    ok: true,
    created: true,
    payload: TEST_SUBSCRIPTION,
  });
});

describe('NearbyAlertsOnboarding', () => {
  it('does not appear for normal sessions without a fresh registration', async () => {
    const server = installNotificationServer();
    renderOnboarding();

    await waitFor(() =>
      expect(server.fetchSpy).toHaveBeenCalledWith(
        expect.stringMatching(/\/notifications\/config$/),
        expect.anything(),
      ),
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(notificationMocks.subscribeDevice).not.toHaveBeenCalled();
    expect(notificationMocks.requestDeviceLocation).not.toHaveBeenCalled();
    expect(server.state.writes).toHaveLength(0);
  });

  it('explains nearby alerts once after signup and waits for explicit clicks before reading location or asking permission', async () => {
    markShowPushOnboardingAfterRegister();
    const server = installNotificationServer();
    renderOnboarding();

    expect(await screen.findByText('Get nearby celebration alerts')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Discover celebrations happening near you! Allow location access so Bhandara.com can notify you when a new event is posted within 10 km.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Not now' })).toBeInTheDocument();
    // Opening the dialog must not trigger geolocation, notification permission or API writes.
    expect(notificationMocks.requestDeviceLocation).not.toHaveBeenCalled();
    expect(notificationMocks.subscribeDevice).not.toHaveBeenCalled();
    expect(server.state.writes).toHaveLength(0);

    fireEvent.click(screen.getByRole('button', { name: 'Set up alerts' }));
    expect(
      await screen.findByRole('heading', { name: 'Where should we look for celebrations?' }),
    ).toBeInTheDocument();
    expect(notificationMocks.requestDeviceLocation).not.toHaveBeenCalled();
    expect(notificationMocks.subscribeDevice).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Use my location' }));
    expect(
      await screen.findByRole('heading', { name: 'Turn on nearby alerts' }),
    ).toBeInTheDocument();
    expect(notificationMocks.requestDeviceLocation).toHaveBeenCalledTimes(1);
    expect(notificationMocks.subscribeDevice).not.toHaveBeenCalled();
    expect(server.state.writes).toHaveLength(1);
    expect(server.state.writes[0]).toMatchObject({
      method: 'PUT',
      body: { location: { lat: 26.8467, lng: 80.9462, source: 'DEVICE' } },
      csrf: 'bhandara-web',
    });

    fireEvent.click(screen.getByRole('button', { name: 'Allow notifications' }));

    expect(await screen.findByText('You’re all set!')).toBeInTheDocument();
    expect(notificationMocks.subscribeDevice).toHaveBeenCalledWith('test-vapid-public-key', {
      requestPermission: true,
    });
    expect(server.state.writes).toHaveLength(3);
    expect(server.state.writes[1]).toMatchObject({
      method: 'POST',
      body: TEST_SUBSCRIPTION,
      csrf: 'bhandara-web',
      credentials: 'include',
    });
    expect(server.state.writes[2]).toMatchObject({
      method: 'PUT',
      body: { pushEnabled: true },
      csrf: 'bhandara-web',
    });
    expect(server.state.preferences.pushEnabled).toBe(true);
    expect(server.state.preferences.location).toMatchObject({
      lat: 26.8467,
      lng: 80.9462,
      source: 'DEVICE',
    });

    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(peekShowPushOnboardingAfterRegister()).toBe(false);
  });

  it('supports choosing a location on the map (manual source) and persists dismissal when closed', async () => {
    markShowPushOnboardingAfterRegister();
    const server = installNotificationServer();
    renderOnboarding();

    await openSetupStep();
    fireEvent.click(screen.getByRole('button', { name: 'Pick on map' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Use test location' }));

    expect(
      await screen.findByRole('heading', { name: 'Turn on nearby alerts' }),
    ).toBeInTheDocument();
    expect(notificationMocks.requestDeviceLocation).not.toHaveBeenCalled();
    expect(notificationMocks.subscribeDevice).not.toHaveBeenCalled();
    expect(server.state.writes).toHaveLength(1);
    expect(server.state.writes[0]).toMatchObject({
      method: 'PUT',
      body: { location: { lat: 26.8467, lng: 80.9462, source: 'MANUAL', label: 'Hazratganj' } },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(window.localStorage.getItem(PUSH_ONBOARDING_DISMISSED_KEY)).toBe('1');
    expect(peekShowPushOnboardingAfterRegister()).toBe(false);
    expect(notificationMocks.subscribeDevice).not.toHaveBeenCalled();
  });

  it('persists dismissal and never auto-opens again when the user chooses Not now', async () => {
    markShowPushOnboardingAfterRegister();
    installNotificationServer();
    const first = renderOnboarding();

    fireEvent.click(await screen.findByRole('button', { name: 'Not now' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(window.localStorage.getItem(PUSH_ONBOARDING_DISMISSED_KEY)).toBe('1');
    expect(peekShowPushOnboardingAfterRegister()).toBe(false);
    first.unmount();

    // Even if a registration flag were set again on this browser, dismissal is respected.
    markShowPushOnboardingAfterRegister();
    renderOnboarding();
    await waitFor(() => expect(peekShowPushOnboardingAfterRegister()).toBe(false));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('does not show or request anything when push notifications are not configured', async () => {
    markShowPushOnboardingAfterRegister();
    installNotificationServer({ config: { enabled: false, publicKey: null } });
    renderOnboarding();

    await waitFor(() => expect(peekShowPushOnboardingAfterRegister()).toBe(false));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(notificationMocks.requestDeviceLocation).not.toHaveBeenCalled();
    expect(notificationMocks.subscribeDevice).not.toHaveBeenCalled();
  });

  it('does not show when this browser has already denied notifications or cannot support push', async () => {
    markShowPushOnboardingAfterRegister();
    notificationMocks.getNotificationPermission.mockReturnValue('denied');
    installNotificationServer();
    const first = renderOnboarding();

    await waitFor(() => expect(peekShowPushOnboardingAfterRegister()).toBe(false));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(notificationMocks.subscribeDevice).not.toHaveBeenCalled();
    first.unmount();

    markShowPushOnboardingAfterRegister();
    notificationMocks.isPushSupported.mockReturnValue(false);
    notificationMocks.getNotificationPermission.mockReturnValue('unsupported');
    renderOnboarding();

    await waitFor(() => expect(peekShowPushOnboardingAfterRegister()).toBe(false));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('does not show when onboarding was dismissed on a previous visit', async () => {
    dismissPushOnboarding();
    markShowPushOnboardingAfterRegister();
    installNotificationServer();
    renderOnboarding();

    await waitFor(() => expect(peekShowPushOnboardingAfterRegister()).toBe(false));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows clear blocked guidance when permission is refused and stores no subscription', async () => {
    markShowPushOnboardingAfterRegister();
    const server = installNotificationServer();
    notificationMocks.subscribeDevice.mockResolvedValueOnce({ ok: false, reason: 'denied' });
    renderOnboarding();

    await reachPermissionStepWithDeviceLocation();
    fireEvent.click(screen.getByRole('button', { name: 'Allow notifications' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /Notifications are blocked in your browser/i,
    );
    expect(window.localStorage.getItem(PUSH_ONBOARDING_DISMISSED_KEY)).toBe('1');
    // Only the location was saved: no subscription and no opt-in were stored.
    expect(server.state.writes).toHaveLength(1);
    expect(server.state.preferences.pushEnabled).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(peekShowPushOnboardingAfterRegister()).toBe(false);
  });

  it('removes the just-created subscription if opting in fails on the server', async () => {
    markShowPushOnboardingAfterRegister();
    const server = installNotificationServer();
    renderOnboarding();

    await reachPermissionStepWithDeviceLocation();
    // Simulate push being disabled server-side between saving the area and opting in.
    server.state.config.enabled = false;
    server.state.config.publicKey = null;
    fireEvent.click(screen.getByRole('button', { name: 'Allow notifications' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /push notifications are not configured on the server/i,
    );
    expect(server.state.writes.map((write) => write.method)).toEqual([
      'PUT',
      'POST',
      'PUT',
      'DELETE',
    ]);
    expect(server.state.writes[3]).toMatchObject({
      method: 'DELETE',
      body: { endpoint: TEST_SUBSCRIPTION.endpoint },
      csrf: 'bhandara-web',
    });
    expect(server.state.preferences.pushEnabled).toBe(false);
    expect(screen.getByRole('heading', { name: 'Turn on nearby alerts' })).toBeInTheDocument();
  });
});
