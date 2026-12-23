/**
 * Only allow same-site relative redirects after login/registration.
 * Rejects absolute URLs, protocol-relative URLs and auth pages themselves.
 */
export function safeNextPath(raw: string | null | undefined, fallback = '/explore'): string {
  if (!raw) return fallback;
  let decoded: string;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return fallback;
  }
  if (!decoded.startsWith('/') || decoded.startsWith('//') || decoded.startsWith('/\\')) return fallback;
  if (decoded.includes('\n') || decoded.includes('\r')) return fallback;
  if (decoded === '/login' || decoded === '/register') return fallback;
  if (decoded.startsWith('/login?') || decoded.startsWith('/register?')) return fallback;
  return decoded;
}
