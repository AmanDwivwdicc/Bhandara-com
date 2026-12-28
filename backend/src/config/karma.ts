/**
 * Central karma rank ladder. Every threshold and label lives here so the
 * leaderboard, account summary and event cards stay in sync.
 *
 * Note: the 0-9 and 10-49 tiers intentionally share the "Bachelor" label,
 * matching the product's published rank table. Their keys stay distinct so
 * the UI and API can still tell the two tiers apart.
 */
export const KARMA_TIERS = [
  { key: 'BACHELOR_I', label: 'Bachelor', minKarma: 0 },
  { key: 'BACHELOR_II', label: 'Bachelor', minKarma: 10 },
  { key: 'SADHU', label: 'Sadhu', minKarma: 50 },
  { key: 'DEVTA', label: 'Devta', minKarma: 150 },
  { key: 'BHOJ_RAJ', label: 'Bhoj Raj', minKarma: 500 },
] as const;

export type KarmaTierKey = (typeof KARMA_TIERS)[number]['key'];

export interface KarmaBadge {
  key: KarmaTierKey;
  label: string;
  minKarma: number;
}

function normalizeKarma(karma: number): number {
  return Number.isFinite(karma) ? Math.max(0, Math.floor(karma)) : 0;
}

function toBadge(tier: (typeof KARMA_TIERS)[number]): KarmaBadge {
  return { key: tier.key, label: tier.label, minKarma: tier.minKarma };
}

/** Badge for a karma total. Negative or non-numeric values are treated as 0. */
export function getKarmaBadge(karma: number): KarmaBadge {
  const total = normalizeKarma(karma);
  let current: (typeof KARMA_TIERS)[number] = KARMA_TIERS[0];
  for (const tier of KARMA_TIERS) {
    if (total >= tier.minKarma) current = tier;
  }
  return toBadge(current);
}

/** The next tier a user can reach, or null once they are at the top tier. */
export function getNextKarmaBadge(karma: number): KarmaBadge | null {
  const total = normalizeKarma(karma);
  const next = KARMA_TIERS.find((tier) => tier.minKarma > total);
  return next ? toBadge(next) : null;
}
