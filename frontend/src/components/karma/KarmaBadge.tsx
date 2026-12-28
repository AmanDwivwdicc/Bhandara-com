import { Crown, Flame, GraduationCap, Sparkles, type LucideIcon } from 'lucide-react';
import { KARMA_TIER_STYLES } from '@/lib/karma';
import { cn, formatCount } from '@/lib/utils';
import type { KarmaBadge as KarmaBadgeData, KarmaTierKey } from '@/types/api';

const BADGE_ICONS: Record<KarmaTierKey, LucideIcon> = {
  BACHELOR_I: GraduationCap,
  BACHELOR_II: GraduationCap,
  SADHU: Flame,
  DEVTA: Sparkles,
  BHOJ_RAJ: Crown,
};

interface KarmaBadgeProps {
  badge: KarmaBadgeData;
  size?: 'xs' | 'sm';
  /** Optionally show the karma total next to the badge label (detail pages). */
  showKarma?: number;
  className?: string;
}

/** Compact community rank pill (Bachelor, Sadhu, Devta, Bhoj Raj). */
export function KarmaBadge({ badge, size = 'sm', showKarma, className }: KarmaBadgeProps) {
  const style = KARMA_TIER_STYLES[badge.key] ?? KARMA_TIER_STYLES.BACHELOR_I;
  const Icon = BADGE_ICONS[badge.key] ?? GraduationCap;

  return (
    <span
      title={`Karma badge: ${badge.label}`}
      className={cn(
        'inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full font-bold ring-1 ring-inset',
        size === 'xs' ? 'px-1.5 py-0.5 text-[10px]' : 'px-2.5 py-1 text-[11px]',
        style.badgeClass,
        className,
      )}
    >
      <Icon className={size === 'xs' ? 'size-3' : 'size-3.5'} aria-hidden="true" />
      <span>{badge.label}</span>
      {showKarma !== undefined ? (
        <span className="font-semibold tabular-nums opacity-80">· {formatCount(showKarma)} karma</span>
      ) : null}
    </span>
  );
}
