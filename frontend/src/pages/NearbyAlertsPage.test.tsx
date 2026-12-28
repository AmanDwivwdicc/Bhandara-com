import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { toast } from 'sonner';
import { NearbyAlertsPage } from '@/pages/NearbyAlertsPage';
import * as notificationsLib from '@/lib/notifications';
import { loggedInAuth, TestProviders } from '@/test/render';
import {
  installNotificationServer,
  SAVED_LOCATION,
  TEST_SUBSCRIPTION,
} from '@/test/notifications';

vi.mock('@/lib/notifications', () => ({
  getNotificationPermission: vi.fn(),
  isPushSupported: vi.fn(),
  requestDeviceLocation: vi.fn(),
  subscribeDevice: vi.fn(),
  unsubscribeCurrentDevice: vi.fn(),
}));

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
const toastMock = vi.mocked(toast);

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/nearby-alerts']}>
      <TestProviders auth={loggedInAuth()}>
        <Routes>
          <Route path="/nearby-alerts" element={<NearbyAlertsPage />} />
        </Routes>
      </TestProviders>
    </MemoryRouter>,
  );
}

function enableButton() {
  return screen.getByRole('button', { name: 'Turn on nearby alerts' });
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  window.sessionStorage.clear();
  notificationMocks.isPushSupported.mockReturnValue(true);
  notificationMocks.getNotificationPermission.mockReturnValue('default');
  notificationMocks.requestDeviceLocation.mockResolvedValue({ ok: true, lat: 28.6139, lng: 77.209 });
  notificationMocks.subscribeDevice.mockResolvedValue({
    ok: true,
    created: true,
    payload: TEST_SUBSCRIPTION,
  });
  notificationMocks.unsubscribeCurrentDevice.mockResolvedValue(null);
});

describe('NearbyAlertsPage', () => {
  it('turns alerts on only after an explicit click, registers the device and saves opt-in', async () => {
    const server = installNotificationServer({
      preferences: { pushEnabled: false, location: SAVED_LOCATION },
    });
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Turn on nearby alerts' })).toBeInTheDocument();
    expect(screen.getByText(SAVED_LOCATION.label)).toBeInTheDocument();
    expect(screen.getByText('Chosen on map')).toBeInTheDocument();
    // Nothing is requested or written until the user clicks.
    expect(notificationMocks.subscribeDevice).not.toHaveBeenCalled();
    expect(notificationMocks.requestDeviceLocation).not.toHaveBeenCalled();
    expect(server.state.writes).toHaveLength(0);

    notificationMocks.subscribeDevice.mockImplementationOnce(async () => {
      notificationMocks.getNotificationPermission.mockReturnValue('granted');
      return { ok: true, created: true, payload: TEST_SUBSCRIPTION };
    });

    fireEvent.click(enableButton());

    expect(
      await screen.findByRole('heading', { name: 'Nearby alerts are on' }),
    ).toBeInTheDocument();
    expect(notificationMocks.subscribeDevice).toHaveBeenCalledWith('test-vapid-public-key', {
      requestPermission: true,
    });
    expect(server.state.writes).toHaveLength(2);
    expect(server.state.writes[0]).toMatchObject({
      method: 'POST',
      body: TEST_SUBSCRIPTION,
      csrf: 'bhandara-web',
      credentials: 'include',
    });
    expect(server.state.writes[0]?.path).toMatch(/\/notifications\/subscriptions$/);
    expect(server.state.writes[1]).toMatchObject({
      method: 'PUT',
      body: { pushEnabled: true },
      csrf: 'bhandara-web',
      credentials: 'include',
    });
    expect(server.state.writes[1]?.path).toMatch(/\/notifications\/preferences$/);
    expect(server.state.preferences.pushEnabled).toBe(true);
    expect(screen.getByText(/This browser is allowed to show notifications/i)).toBeInTheDocument();
    expect(toastMock.success).toHaveBeenCalledWith('Nearby alerts are now on for this device.');
  });

  it('explains blocked notifications and never asks for permission when the browser has denied it', async () => {
    notificationMocks.getNotificationPermission.mockReturnValue('denied');
    const server = installNotificationServer({
      preferences: { pushEnabled: false, location: SAVED_LOCATION },
    });
    renderPage();

    expect(
      await screen.findByRole('heading', { name: 'Notifications are blocked in this browser' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/change\s+Notifications to Allow/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Turn on nearby alerts' })).not.toBeInTheDocument();
    expect(notificationMocks.subscribeDevice).not.toHaveBeenCalled();
    expect(server.state.writes).toHaveLength(0);
  });

  it('lets an opted-in user turn alerts off from a blocked browser (account-wide opt-out)', async () => {
    notificationMocks.getNotificationPermission.mockReturnValue('denied');
    const server = installNotificationServer({
      preferences: { pushEnabled: true, pushConfigured: true, location: SAVED_LOCATION },
    });
    renderPage();

    expect(
      await screen.findByRole('heading', { name: 'Notifications are blocked in this browser' }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Turn off alerts' }));

    await waitFor(() => expect(server.state.writes).toHaveLength(1));
    expect(server.state.writes[0]).toMatchObject({
      method: 'PUT',
      body: { pushEnabled: false },
      csrf: 'bhandara-web',
    });
    expect(notificationMocks.unsubscribeCurrentDevice).toHaveBeenCalledTimes(1);
    expect(server.state.preferences.pushEnabled).toBe(false);
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Turn off alerts' })).not.toBeInTheDocument(),
    );
    expect(toastMock.success).toHaveBeenCalledWith('Nearby alerts are off.');
  });

  it('lets the user pick an alert area manually on the map, then opt in', async () => {
    notificationMocks.getNotificationPermission.mockReturnValue('granted');
    const server = installNotificationServer({ preferences: { pushEnabled: false, location: null } });
    renderPage();

    expect(await screen.findByText(/No alert area saved yet/i)).toBeInTheDocument();
    expect(enableButton()).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Choose on map' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Use test location' }));

    await waitFor(() => expect(screen.getByText('Hazratganj')).toBeInTheDocument());
    expect(screen.getByText('Chosen on map')).toBeInTheDocument();
    expect(notificationMocks.requestDeviceLocation).not.toHaveBeenCalled();
    expect(notificationMocks.subscribeDevice).not.toHaveBeenCalled();
    expect(server.state.writes).toHaveLength(1);
    expect(server.state.writes[0]).toMatchObject({
      method: 'PUT',
      body: {
        location: { lat: 26.8467, lng: 80.9462, source: 'MANUAL', label: 'Hazratganj' },
      },
      csrf: 'bhandara-web',
    });
    expect(enableButton()).toBeEnabled();

    fireEvent.click(enableButton());

    expect(
      await screen.findByRole('heading', { name: 'Nearby alerts are on' }),
    ).toBeInTheDocument();
    expect(server.state.writes).toHaveLength(3);
    expect(server.state.writes[1]).toMatchObject({ method: 'POST', body: TEST_SUBSCRIPTION });
    expect(server.state.writes[2]).toMatchObject({ method: 'PUT', body: { pushEnabled: true } });
  });

  it('updates the saved alert area from a one-off device location while alerts stay on', async () => {
    notificationMocks.getNotificationPermission.mockReturnValue('granted');
    const server = installNotificationServer({
      preferences: { pushEnabled: true, location: SAVED_LOCATION },
    });
    renderPage();

    expect(
      await screen.findByRole('heading', { name: 'Nearby alerts are on' }),
    ).toBeInTheDocument();
    expect(notificationMocks.requestDeviceLocation).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Use my current location' }));

    await waitFor(() => expect(screen.getByText('My current location')).toBeInTheDocument());
    expect(notificationMocks.requestDeviceLocation).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Current location')).toBeInTheDocument();
    expect(screen.getByText(/28\.614°,\s*77\.209°/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Nearby alerts are on' })).toBeInTheDocument();
    expect(notificationMocks.subscribeDevice).not.toHaveBeenCalled();
    expect(server.state.writes).toHaveLength(1);
    expect(server.state.writes[0]).toMatchObject({
      method: 'PUT',
      body: { location: { lat: 28.6139, lng: 77.209, source: 'DEVICE' } },
    });
    expect(server.state.preferences.pushEnabled).toBe(true);
    expect(server.state.preferences.location).toMatchObject({
      lat: 28.6139,
      lng: 77.209,
      source: 'DEVICE',
      label: 'My current location',
    });
    expect(toastMock.success).toHaveBeenCalledWith('Alert area updated.');
  });

  it('removes the alert area, turns alerts off and unsubscribes this device', async () => {
    notificationMocks.getNotificationPermission.mockReturnValue('granted');
    const server = installNotificationServer({
      preferences: { pushEnabled: true, location: SAVED_LOCATION },
    });
    renderPage();

    expect(
      await screen.findByRole('heading', { name: 'Nearby alerts are on' }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove location' }));

    await waitFor(() => expect(screen.getByText(/No alert area saved yet/i)).toBeInTheDocument());
    expect(server.state.writes).toHaveLength(1);
    expect(server.state.writes[0]).toMatchObject({
      method: 'PUT',
      body: { location: null },
      csrf: 'bhandara-web',
    });
    expect(notificationMocks.unsubscribeCurrentDevice).toHaveBeenCalledTimes(1);
    expect(server.state.preferences).toMatchObject({ pushEnabled: false, location: null });
    expect(enableButton()).toBeDisabled();
    expect(screen.queryByRole('heading', { name: 'Nearby alerts are on' })).not.toBeInTheDocument();
    expect(toastMock.success).toHaveBeenCalledWith('Alert area removed and nearby alerts turned off.');
  });

  it('explains clearly when push is not configured, while still allowing an alert area to be saved', async () => {
    const server = installNotificationServer({
      config: { enabled: false, publicKey: null },
      preferences: { pushEnabled: false, location: null },
    });
    renderPage();

    expect(
      await screen.findByRole('heading', { name: 'Nearby alerts are unavailable right now' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Turn on nearby alerts' })).not.toBeInTheDocument();
    expect(notificationMocks.subscribeDevice).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Choose on map' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Use test location' }));

    await waitFor(() => expect(screen.getByText('Hazratganj')).toBeInTheDocument());
    expect(server.state.writes).toHaveLength(1);
    expect(server.state.writes[0]).toMatchObject({
      method: 'PUT',
      body: { location: { lat: 26.8467, lng: 80.9462, source: 'MANUAL', label: 'Hazratganj' } },
    });
  });

  it('explains unsupported browsers and the iPhone/iPad Home Screen requirement', async () => {
    notificationMocks.isPushSupported.mockReturnValue(false);
    notificationMocks.getNotificationPermission.mockReturnValue('unsupported');
    const server = installNotificationServer({ preferences: { pushEnabled: false, location: null } });
    renderPage();

    expect(
      await screen.findByRole('heading', { name: 'This browser cannot show nearby alerts' }),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/Add to Home Screen/i).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Turn on nearby alerts' })).not.toBeInTheDocument();
    expect(notificationMocks.subscribeDevice).not.toHaveBeenCalled();
    expect(server.state.writes).toHaveLength(0);
  });

  it('shows the failure reason without storing a subscription when browser permission is refused during opt-in', async () => {
    const server = installNotificationServer({
      preferences: { pushEnabled: false, location: SAVED_LOCATION },
    });
    notificationMocks.subscribeDevice.mockResolvedValueOnce({ ok: false, reason: 'denied' });
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Turn on nearby alerts' })).toBeInTheDocument();
    fireEvent.click(enableButton());

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/Notifications are blocked in your browser/i);
    expect(server.state.writes).toHaveLength(0);
    expect(server.state.preferences.pushEnabled).toBe(false);
    expect(screen.getByRole('heading', { name: 'Turn on nearby alerts' })).toBeInTheDocument();
  });

  it('recovers from a settings load failure using the retry button', async () => {
    const server = installNotificationServer({
      preferences: { location: SAVED_LOCATION },
      preferencesError: true,
    });
    renderPage();

    expect(await screen.findByText('Could not load your alert settings')).toBeInTheDocument();
    server.state.preferencesError = false;
    fireEvent.click(screen.getByRole('button', { name: /Try again/i }));

    expect(await screen.findByRole('heading', { name: 'Turn on nearby alerts' })).toBeInTheDocument();
    const preferenceLoads = server.fetchSpy.mock.calls.filter(
      ([input, init]) =>
        String(input).endsWith('/notifications/preferences') &&
        (init?.method ?? 'GET').toUpperCase() === 'GET',
    );
    expect(preferenceLoads).toHaveLength(2);
  });

  it('recovers from an availability check failure using the retry button', async () => {
    const server = installNotificationServer({
      preferences: { pushEnabled: false, location: SAVED_LOCATION },
      configError: true,
    });
    renderPage();

    expect(await screen.findByText('Could not check alert availability')).toBeInTheDocument();
    server.state.configError = false;
    fireEvent.click(screen.getByRole('button', { name: /Try again/i }));

    expect(await screen.findByRole('heading', { name: 'Turn on nearby alerts' })).toBeInTheDocument();
    expect(enableButton()).toBeEnabled();
  });
});
