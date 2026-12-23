import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { vi } from 'vitest';
import { AuthContext, type AuthContextValue } from '@/hooks/auth-context';
import type { PublicUser } from '@/types/api';
import { makeUser } from '@/test/fixtures';

export function makeAuthValue(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  const user = overrides.user ?? null;
  return {
    user,
    isLoading: false,
    isAuthenticated: Boolean(user),
    authDialog: { open: false, mode: 'login' },
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    requireAuth: vi.fn(),
    openAuthDialog: vi.fn(),
    closeAuthDialog: vi.fn(),
    switchAuthMode: vi.fn(),
    completeAuth: vi.fn(),
    ...overrides,
  };
}

export function createTestQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: Infinity, gcTime: Infinity },
      mutations: { retry: false },
    },
  });
}

export function TestProviders({
  children,
  auth,
  queryClient,
}: {
  children: ReactNode;
  auth?: AuthContextValue;
  queryClient?: QueryClient;
}) {
  return (
    <QueryClientProvider client={queryClient ?? createTestQueryClient()}>
      <AuthContext.Provider value={auth ?? makeAuthValue()}>{children}</AuthContext.Provider>
    </QueryClientProvider>
  );
}

export function loggedInAuth(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  const user: PublicUser = overrides.user ?? makeUser();
  return makeAuthValue({ ...overrides, user });
}
