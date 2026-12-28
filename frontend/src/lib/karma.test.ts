import { describe, expect, it, vi } from 'vitest';
import { API_BASE_URL } from '@/lib/api';
import {
  KARMA_TIER_STYLES,
  describeNextTier,
  getNextTierProgress,
  resolveProfileImageUrl,
} from '@/lib/karma';
import type { KarmaBadge } from '@/types/api';

const BACHELOR_I: KarmaBadge = { key: 'BACHELOR_I', label: 'Bachelor', minKarma: 0 };
const BACHELOR_II: KarmaBadge = { key: 'BACHELOR_II', label: 'Bachelor', minKarma: 10 };
const SADHU: KarmaBadge = { key: 'SADHU', label: 'Sadhu', minKarma: 50 };
const DEVTA: KarmaBadge = { key: 'DEVTA', label: 'Devta', minKarma: 150 };
const BHOJ_RAJ: KarmaBadge = { key: 'BHOJ_RAJ', label: 'Bhoj Raj', minKarma: 500 };

describe('karma presentation helpers', () => {
  it('computes progress between server-provided tiers', () => {
    expect(getNextTierProgress(3, BACHELOR_I, BACHELOR_II)).toEqual({
      percent: 30,
      remaining: 7,
      sameLabel: true,
    });
    expect(getNextTierProgress(10, BACHELOR_II, SADHU)).toEqual({
      percent: 0,
      remaining: 40,
      sameLabel: false,
    });
    expect(getNextTierProgress(30, BACHELOR_II, SADHU)).toEqual({
      percent: 50,
      remaining: 20,
      sameLabel: false,
    });
    expect(getNextTierProgress(149, SADHU, DEVTA)).toEqual({
      percent: 99,
      remaining: 1,
      sameLabel: false,
    });
    expect(getNextTierProgress(500, BHOJ_RAJ, null)).toBeNull();
    // Out-of-range values are clamped, never negative or above 100%.
    expect(getNextTierProgress(-4, BACHELOR_I, BACHELOR_II)?.percent).toBe(0);
    expect(getNextTierProgress(20, BACHELOR_I, BACHELOR_II)?.percent).toBe(100);
  });

  it('describes the next tier, including the shared Bachelor label and the top tier', () => {
    expect(describeNextTier(3, BACHELOR_I, BACHELOR_II)).toBe(
      '7 more points to unlock the next tier at 10 karma',
    );
    expect(describeNextTier(9, BACHELOR_I, BACHELOR_II)).toBe(
      '1 more point to unlock the next tier at 10 karma',
    );
    expect(describeNextTier(10, BACHELOR_II, SADHU)).toBe('40 more points to reach Sadhu');
    expect(describeNextTier(149, SADHU, DEVTA)).toBe('1 more point to reach Devta');
    expect(describeNextTier(500, BHOJ_RAJ, null)).toBe('Top tier reached — Bhoj Raj!');
  });

  it('has a style entry for every server tier key', () => {
    expect(Object.keys(KARMA_TIER_STYLES).sort()).toEqual(
      ['BACHELOR_I', 'BACHELOR_II', 'BHOJ_RAJ', 'DEVTA', 'SADHU'].sort(),
    );
    for (const style of Object.values(KARMA_TIER_STYLES)) {
      expect(style.badgeClass.length).toBeGreaterThan(0);
      expect(style.avatarRingClass.length).toBeGreaterThan(0);
    }
  });

  it('resolves relative upload paths against the API origin and passes other URLs through', () => {
    const origin = new URL(API_BASE_URL).origin;
    expect(resolveProfileImageUrl('/uploads/avatars/a.png')).toBe(`${origin}/uploads/avatars/a.png`);
    expect(resolveProfileImageUrl('https://cdn.example.com/a.jpg')).toBe('https://cdn.example.com/a.jpg');
    expect(resolveProfileImageUrl(null)).toBeNull();
    expect(resolveProfileImageUrl(undefined)).toBeNull();
    expect(resolveProfileImageUrl('')).toBeNull();
  });

  it('resolves relative upload paths against the page origin for a same-origin API base', async () => {
    vi.resetModules();
    vi.stubEnv('VITE_API_URL', '/api');
    try {
      const freshKarma = await import('@/lib/karma');
      expect(freshKarma.resolveProfileImageUrl('/uploads/avatars/a.png')).toBe(
        `${window.location.origin}/uploads/avatars/a.png`,
      );
    } finally {
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  });
});
