import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, api } from '@/lib/api';
import { markShowPushOnboardingAfterRegister, releaseDevicePushOnLogout } from '@/lib/notifications';
import type { AuthResponse, PublicUser } from '@/types/api';
import {
  AuthContext,
  type AuthContextValue,
  type AuthDialogMode,
  type AuthDialogState,
  type LoginInput,
  type RegisterInput,
} from '@/hooks/auth-context';

const AUTH_ME_KEY = ['auth', 'me'] as const;

async function fetchMe(): Promise<PublicUser | null> {
  try {
    const response = await api.get<AuthResponse>('/auth/me');
    return response.data.user;
  } catch (error) {
    // 401 simply means "not logged in"; public browsing must keep working.
    if (error instanceof ApiError && error.status === 401) return null;
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [authDialog, setAuthDialog] = useState<AuthDialogState>({ open: false, mode: 'login' });
  const pendingActionRef = useRef<(() => void) | null>(null);

  const { data: user = null, isPending } = useQuery({
    queryKey: AUTH_ME_KEY,
    queryFn: fetchMe,
    retry: false,
    staleTime: 60_000,
  });

  const login = useCallback(
    async (input: LoginInput): Promise<PublicUser> => {
      const response = await api.post<AuthResponse>('/auth/login', input);
      queryClient.setQueryData(AUTH_ME_KEY, response.data.user);
      queryClient.removeQueries({ queryKey: ['notifications'] });
      void queryClient.invalidateQueries({ queryKey: ['events'] });
      void queryClient.invalidateQueries({ queryKey: ['leaderboard'] });
      return response.data.user;
    },
    [queryClient],
  );

  const register = useCallback(
    async (input: RegisterInput): Promise<PublicUser> => {
      const response = await api.post<AuthResponse>('/auth/register', input);
      queryClient.setQueryData(AUTH_ME_KEY, response.data.user);
      queryClient.removeQueries({ queryKey: ['notifications'] });
      // Show the optional nearby-alerts explanation once right after signup.
      markShowPushOnboardingAfterRegister();
      void queryClient.invalidateQueries({ queryKey: ['events'] });
      void queryClient.invalidateQueries({ queryKey: ['leaderboard'] });
      return response.data.user;
    },
    [queryClient],
  );

  const logout = useCallback(async (): Promise<void> => {
    // Unregister this browser's push endpoint while the session is still valid,
    // then log out. Never blocks logout if push cleanup fails.
    await releaseDevicePushOnLogout();
    try {
      await api.post('/auth/logout');
    } finally {
      pendingActionRef.current = null;
      queryClient.setQueryData(AUTH_ME_KEY, null);
      queryClient.removeQueries({ queryKey: ['events', 'my-events'] });
      // Leaderboard data carries viewer-specific flags ("isViewer", "me"), so drop it on logout.
      queryClient.removeQueries({ queryKey: ['leaderboard'] });
      // Alert preferences and location are private to the signed-in account.
      queryClient.removeQueries({ queryKey: ['notifications'] });
      void queryClient.invalidateQueries({ queryKey: ['events'] });
    }
  }, [queryClient]);

  const openAuthDialog = useCallback((mode: AuthDialogMode = 'login', message?: string) => {
    setAuthDialog({ open: true, mode, message });
  }, []);

  const closeAuthDialog = useCallback(() => {
    pendingActionRef.current = null;
    setAuthDialog((previous) => ({ ...previous, open: false }));
  }, []);

  const switchAuthMode = useCallback((mode: AuthDialogMode) => {
    setAuthDialog((previous) => ({ ...previous, mode, message: previous.message }));
  }, []);

  const requireAuth = useCallback(
    (action: () => void, message?: string) => {
      if (user) {
        action();
        return;
      }
      pendingActionRef.current = action;
      setAuthDialog({ open: true, mode: 'login', message });
    },
    [user],
  );

  const completeAuth = useCallback(() => {
    setAuthDialog((previous) => ({ ...previous, open: false }));
    void queryClient.invalidateQueries({ queryKey: ['events'] });
    void queryClient.invalidateQueries({ queryKey: ['leaderboard'] });
    const action = pendingActionRef.current;
    pendingActionRef.current = null;
    if (action) {
      // Let React commit the authenticated state before resuming the pending action.
      window.setTimeout(action, 0);
    }
  }, [queryClient]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isLoading: isPending,
      isAuthenticated: Boolean(user),
      authDialog,
      login,
      register,
      logout,
      requireAuth,
      openAuthDialog,
      closeAuthDialog,
      switchAuthMode,
      completeAuth,
    }),
    [
      user,
      isPending,
      authDialog,
      login,
      register,
      logout,
      requireAuth,
      openAuthDialog,
      closeAuthDialog,
      switchAuthMode,
      completeAuth,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
