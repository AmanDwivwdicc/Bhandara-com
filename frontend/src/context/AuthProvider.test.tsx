import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AuthProvider } from '@/context/AuthProvider';
import { useAuth } from '@/hooks/auth-context';
import {
  markShowPushOnboardingAfterRegister,
  peekShowPushOnboardingAfterRegister,
  releaseDevicePushOnLogout,
} from '@/lib/notifications';
import { makeUser } from '@/test/fixtures';
import { createTestQueryClient } from '@/test/render';

vi.mock('@/lib/notifications', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/notifications')>();
  return {
    ...actual,
    releaseDevicePushOnLogout: vi.fn().mockResolvedValue(undefined),
  };
});

const releaseDeviceMock = vi.mocked(releaseDevicePushOnLogout);
const REGISTERED_USER = makeUser({ id: 'u-new', name: 'New Member', email: 'new@example.test' });
const LOGIN_USER = makeUser({ id: 'u-login', name: 'Asha Verma', email: 'asha@example.test' });

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function AuthProbe() {
  const auth = useAuth();
  const [logoutFailed, setLogoutFailed] = useState(false);
  return (
    <div>
      <span data-testid="user">{auth.user ? auth.user.name : 'guest'}</span>
      <span data-testid="ready">{auth.isLoading ? 'loading' : 'ready'}</span>
      <span data-testid="logout-failed">{logoutFailed ? 'yes' : 'no'}</span>
      <button
        type="button"
        onClick={() =>
          void auth.register({
            name: 'New Member',
            email: 'new@example.test',
            password: 'Bhandara@123',
            confirmPassword: 'Bhandara@123',
          })
        }
      >
        register
      </button>
      <button
        type="button"
        onClick={() => void auth.login({ email: 'asha@example.test', password: 'Bhandara@123' })}
      >
        login
      </button>
      <button
        type="button"
        onClick={() => {
          setLogoutFailed(false);
          auth.logout().catch(() => setLogoutFailed(true));
        }}
      >
        logout
      </button>
    </div>
  );
}

interface MockAuthApiOptions {
  logoutStatus?: number;
}

function installAuthApi(options: MockAuthApiOptions = {}) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = new URL(String(input));
    const method = (init?.method ?? 'GET').toUpperCase();

    if (url.pathname.endsWith('/auth/me') && method === 'GET') {
      return jsonResponse({ success: false, error: { code: 'UNAUTHENTICATED', message: 'Not logged in' } }, 401);
    }
    if (url.pathname.endsWith('/auth/register') && method === 'POST') {
      return jsonResponse({ success: true, data: { user: REGISTERED_USER } });
    }
    if (url.pathname.endsWith('/auth/login') && method === 'POST') {
      return jsonResponse({ success: true, data: { user: LOGIN_USER } });
    }
    if (url.pathname.endsWith('/auth/logout') && method === 'POST') {
      const status = options.logoutStatus ?? 200;
      if (status !== 200) {
        return jsonResponse({ success: false, error: { code: 'SERVER_ERROR', message: 'Logout failed' } }, status);
      }
      return jsonResponse({ success: true, data: { message: 'You have been logged out.' } });
    }
    return jsonResponse({ success: false, error: { code: 'ROUTE_NOT_FOUND', message: 'Not found' } }, 404);
  });
}

function renderProvider() {
  const queryClient = createTestQueryClient();
  render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>
    </QueryClientProvider>,
  );
  return { queryClient };
}

async function waitForReady() {
  await waitFor(() => expect(screen.getByTestId('ready')).toHaveTextContent('ready'));
}

beforeEach(() => {
  vi.clearAllMocks();
  window.sessionStorage.clear();
  window.localStorage.clear();
  releaseDeviceMock.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('AuthProvider notification lifecycle', () => {
  it('registration marks the one-time onboarding and clears cached notification data', async () => {
    installAuthApi();
    const { queryClient } = renderProvider();
    await waitForReady();
    expect(screen.getByTestId('user')).toHaveTextContent('guest');

    queryClient.setQueryData(['notifications', 'preferences'], {
      pushEnabled: true,
      location: { lat: 26.8, lng: 80.9 },
    });
    queryClient.setQueryData(['notifications', 'config'], { enabled: true, publicKey: 'old-key' });

    fireEvent.click(screen.getByRole('button', { name: 'register' }));

    await waitFor(() => expect(screen.getByTestId('user')).toHaveTextContent('New Member'));
    expect(peekShowPushOnboardingAfterRegister()).toBe(true);
    expect(queryClient.getQueryData(['notifications', 'preferences'])).toBeUndefined();
    expect(queryClient.getQueryData(['notifications', 'config'])).toBeUndefined();
  });

  it('login does not arm onboarding and still clears previous notification caches', async () => {
    installAuthApi();
    const { queryClient } = renderProvider();
    await waitForReady();

    queryClient.setQueryData(['notifications', 'preferences'], { pushEnabled: true });
    fireEvent.click(screen.getByRole('button', { name: 'login' }));

    await waitFor(() => expect(screen.getByTestId('user')).toHaveTextContent('Asha Verma'));
    expect(peekShowPushOnboardingAfterRegister()).toBe(false);
    expect(queryClient.getQueryData(['notifications', 'preferences'])).toBeUndefined();
  });

  it('logout unregisters this browser while signed in, clears private caches, and ends the session', async () => {
    const fetchSpy = installAuthApi();
    const { queryClient } = renderProvider();
    await waitForReady();

    fireEvent.click(screen.getByRole('button', { name: 'login' }));
    await waitFor(() => expect(screen.getByTestId('user')).toHaveTextContent('Asha Verma'));

    queryClient.setQueryData(['notifications', 'preferences'], {
      pushEnabled: true,
      location: { lat: 26.8, lng: 80.9 },
    });
    queryClient.setQueryData(['leaderboard', 'me'], { karma: 12 });
    queryClient.setQueryData(['events', 'my-events'], []);

    fireEvent.click(screen.getByRole('button', { name: 'logout' }));

    await waitFor(() => expect(screen.getByTestId('user')).toHaveTextContent('guest'));
    expect(releaseDeviceMock).toHaveBeenCalledTimes(1);
    expect(queryClient.getQueryData(['auth', 'me'])).toBeNull();
    expect(queryClient.getQueryData(['notifications', 'preferences'])).toBeUndefined();
    expect(queryClient.getQueryData(['leaderboard', 'me'])).toBeUndefined();
    expect(queryClient.getQueryData(['events', 'my-events'])).toBeUndefined();

    const logoutCallIndex = fetchSpy.mock.calls.findIndex(([input]) =>
      String(input).endsWith('/auth/logout'),
    );
    expect(logoutCallIndex).toBeGreaterThanOrEqual(0);
    const logoutCallOrder = fetchSpy.mock.invocationCallOrder[logoutCallIndex] as number;
    expect(releaseDeviceMock.mock.invocationCallOrder[0]).toBeLessThan(logoutCallOrder);
    expect(screen.getByTestId('logout-failed')).toHaveTextContent('no');
  });

  it('clears local auth state even when the logout request fails, after unregistering the device', async () => {
    installAuthApi({ logoutStatus: 500 });
    const { queryClient } = renderProvider();
    await waitForReady();

    fireEvent.click(screen.getByRole('button', { name: 'login' }));
    await waitFor(() => expect(screen.getByTestId('user')).toHaveTextContent('Asha Verma'));
    queryClient.setQueryData(['notifications', 'preferences'], { pushEnabled: true });

    fireEvent.click(screen.getByRole('button', { name: 'logout' }));

    await waitFor(() => expect(screen.getByTestId('user')).toHaveTextContent('guest'));
    expect(releaseDeviceMock).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('logout-failed')).toHaveTextContent('yes');
    expect(queryClient.getQueryData(['notifications', 'preferences'])).toBeUndefined();
  });

  it('keeps the real registration flag helper compatible with session storage', () => {
    // Guard: the mocked module keeps the real flag functions for AuthProvider + onboarding.
    markShowPushOnboardingAfterRegister();
    expect(peekShowPushOnboardingAfterRegister()).toBe(true);
  });
});
