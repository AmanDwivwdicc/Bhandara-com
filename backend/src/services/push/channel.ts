import { sendNotification, setVapidDetails } from 'web-push';
import { env } from '../../config/env.js';
import { PUSH_TTL_SECONDS } from '../../config/notifications.js';

export interface VapidConfig {
  publicKey: string;
  privateKey: string;
  subject: string;
}

export interface PushTarget {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
}

export interface PushSendResult {
  ok: boolean;
  statusCode?: number;
  /** True for 404/410 responses: the subscription is permanently gone and should be deleted. */
  expired: boolean;
  /** Safe machine-readable code; never contains endpoints, keys or response bodies. */
  errorCode: string | null;
}

const VAPID_SUBJECT_PATTERN = /^(mailto:[^\s@]+@[^\s@]+|https:\/\/\S+)$/;

/**
 * VAPID settings are optional. When any value is missing or the subject is not a
 * valid `mailto:`/`https://` URL, Web Push is reported as disabled instead of
 * crashing the API at boot.
 */
export function getVapidConfig(): VapidConfig | null {
  const publicKey = env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = env.VAPID_PRIVATE_KEY?.trim();
  const subject = env.VAPID_SUBJECT?.trim();
  if (!publicKey || !privateKey || !subject) return null;
  if (!VAPID_SUBJECT_PATTERN.test(subject)) return null;
  return { publicKey, privateKey, subject };
}

export function isPushConfigured(): boolean {
  return getVapidConfig() !== null;
}

let appliedConfigKey: string | null = null;

function ensureVapidDetails(config: VapidConfig): void {
  const key = `${config.subject}|${config.publicKey}`;
  if (appliedConfigKey === key) return;
  setVapidDetails(config.subject, config.publicKey, config.privateKey);
  appliedConfigKey = key;
}

/**
 * Sends one Web Push message through the standard VAPID protocol. Never throws:
 * failures are normalised into a safe result so one bad device cannot stop
 * alerts to the other users/devices.
 */
export async function sendWebPush(target: PushTarget, payload: string): Promise<PushSendResult> {
  const config = getVapidConfig();
  if (!config) {
    return { ok: false, expired: false, errorCode: 'PUSH_NOT_CONFIGURED' };
  }

  try {
    ensureVapidDetails(config);
    const response = await sendNotification(
      { endpoint: target.endpoint, keys: target.keys },
      payload,
      { TTL: PUSH_TTL_SECONDS, urgency: 'normal' },
    );
    const statusCode =
      response && typeof response.statusCode === 'number' ? response.statusCode : undefined;
    return { ok: true, statusCode, expired: false, errorCode: null };
  } catch (error) {
    return classifySendError(error);
  }
}

export function classifySendError(error: unknown): PushSendResult {
  const statusCode =
    typeof error === 'object' && error !== null && 'statusCode' in error
      ? Number((error as { statusCode?: unknown }).statusCode)
      : undefined;
  const validStatus = typeof statusCode === 'number' && Number.isFinite(statusCode) ? statusCode : undefined;
  const expired = validStatus === 404 || validStatus === 410;

  // web-push rejects malformed VAPID config / keys with messages that may echo
  // key material, so never surface raw error messages in logs or storage.
  if (validStatus !== undefined) {
    return { ok: false, statusCode: validStatus, expired, errorCode: `HTTP_${validStatus}` };
  }
  return { ok: false, expired: false, errorCode: 'NETWORK_ERROR' };
}
