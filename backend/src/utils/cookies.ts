import { env } from '../config/env.js';

export const AUTH_COOKIE_NAME = 'bhandara_token';
export const AUTH_COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

/**
 * Cookie settings for the JWT.
 * - Local development: SameSite=Lax over HTTP (localhost:5173 -> localhost:5000 is same-site).
 * - Production (cross-site frontend/API): SameSite=None + Secure, unless COOKIE_SAME_SITE is overridden.
 */
export function authCookieOptions() {
  const sameSite = env.COOKIE_SAME_SITE ?? (env.isProduction ? 'none' : 'lax');
  return {
    httpOnly: true,
    secure: sameSite === 'none' ? true : env.isProduction,
    sameSite,
    path: '/',
    maxAge: AUTH_COOKIE_MAX_AGE_MS,
  } as const;
}

export function clearAuthCookieOptions() {
  const { httpOnly, secure, sameSite, path } = authCookieOptions();
  return { httpOnly, secure, sameSite, path };
}
