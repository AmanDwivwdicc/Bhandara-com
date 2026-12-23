import { createContext, useContext } from 'react';
import type { PublicUser } from '@/types/api';

export type AuthDialogMode = 'login' | 'register';

export interface AuthDialogState {
  open: boolean;
  mode: AuthDialogMode;
  message?: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
}

export interface AuthContextValue {
  user: PublicUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  authDialog: AuthDialogState;
  login: (input: LoginInput) => Promise<PublicUser>;
  register: (input: RegisterInput) => Promise<PublicUser>;
  logout: () => Promise<void>;
  /** Runs the action immediately when logged in; otherwise opens the login dialog and resumes it after login. */
  requireAuth: (action: () => void, message?: string) => void;
  openAuthDialog: (mode?: AuthDialogMode, message?: string) => void;
  closeAuthDialog: () => void;
  switchAuthMode: (mode: AuthDialogMode) => void;
  /** Called by the auth dialog after a successful login/register. */
  completeAuth: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside <AuthProvider>.');
  }
  return context;
}
