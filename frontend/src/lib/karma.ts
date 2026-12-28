import { API_BASE_URL } from '@/lib/api';
import type { KarmaBadge, KarmaTierKey } from '@/types/api';

export interface KarmaTierStyle {
  badgeClass: string;
  avatarRingClass: string;
}

/**
 * Visual styling per server-defined tier key. Thresholds and labels are never
 * duplicated here — they always come from the API.
 */
export const KARMA_TIER_STYLES: Record<KarmaTierKey, KarmaTierStyle> = {
  BACHELOR_I: {
    badgeClass: 'bg-stone-100 text-stone-700 ring-stone-300/70',
    avatarRingClass: 'ring-stone-300',
  },
  BACHELOR_II: {
    badgeClass: 'bg-amber-50 text-amber-800 ring-amber-300/70',
    avatarRingClass: 'ring-amber-300',
  },
  SADHU: {
    badgeClass: 'bg-saffron-100 text-saffron-800 ring-saffron-300/70',
    avatarRingClass: 'ring-saffron-400',
  },
  DEVTA: {
    badgeClass: 'bg-violet-100 text-violet-800 ring-violet-300/70',
    avatarRingClass: 'ring-violet-300',
  },
  BHOJ_RAJ: {
    badgeClass: 'bg-maroon-100 text-maroon-800 ring-maroon-300/70',
    avatarRingClass: 'ring-maroon-400',
  },
};

/**
 * Absolute origin that serves API-hosted files. Handles both absolute API URLs
 * (https://api.example.com/api) and a same-origin relative base (/api).
 */
function resolveApiOrigin(): string | null {
  try {
    const pageOrigin = typeof window !== 'undefined' ? window.location.origin : undefined;
    return new URL(API_BASE_URL, pageOrigin).origin;
  } catch {
    return null;
  }
}

/** Convert a stored profile image path into a browser-usable URL (relative uploads use the API origin). */
export function resolveProfileImageUrl(image: string | null | undefined): string | null {
  if (!image) return null;
  if (image.startsWith('/')) {
    const origin = resolveApiOrigin();
    return origin ? `${origin}${image}` : image;
  }
  return image;
}

export interface NextTierProgress {
  /** 0-100 progress from the current tier's floor to the next tier's floor. */
  percent: number;
  /** Karma points still needed for the next tier. */
  remaining: number;
  /** True when the next tier shares the same label (0-9 and 10-49 are both "Bachelor"). */
  sameLabel: boolean;
}

export function getNextTierProgress(
  karma: number,
  currentBadge: KarmaBadge,
  nextBadge: KarmaBadge | null,
): NextTierProgress | null {
  if (!nextBadge) return null;
  const span = nextBadge.minKarma - currentBadge.minKarma;
  const earned = karma - currentBadge.minKarma;
  const percent = span > 0 ? Math.min(100, Math.max(0, Math.round((earned / span) * 100))) : 100;
  return {
    percent,
    remaining: Math.max(0, nextBadge.minKarma - karma),
    sameLabel: nextBadge.label === currentBadge.label,
  };
}

/** Progress copy that stays sensible even when two tiers share a label. */
export function describeNextTier(karma: number, currentBadge: KarmaBadge, nextBadge: KarmaBadge | null): string {
  const progress = getNextTierProgress(karma, currentBadge, nextBadge);
  if (!progress || !nextBadge) return 'Top tier reached — Bhoj Raj!';
  if (progress.sameLabel) {
    return `${progress.remaining} more ${progress.remaining === 1 ? 'point' : 'points'} to unlock the next tier at ${nextBadge.minKarma} karma`;
  }
  return `${progress.remaining} more ${progress.remaining === 1 ? 'point' : 'points'} to reach ${nextBadge.label}`;
}
