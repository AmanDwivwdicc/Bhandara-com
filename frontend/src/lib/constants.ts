import {
  CalendarDays,
  Flame,
  Heart,
  PartyPopper,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';
import type { AccessType, EventStatus, EventType, ReportReason } from '@/types/api';

export interface EventTypeMeta {
  value: EventType;
  label: string;
  plural: string;
  tagline: string;
  description: string;
  icon: LucideIcon;
  /** Tailwind classes for badges */
  badgeClass: string;
  /** Tailwind classes for the icon bubble on category cards */
  iconClass: string;
}

export const EVENT_TYPES: EventTypeMeta[] = [
  {
    value: 'BHANDARA',
    label: 'Bhandara',
    plural: 'Bhandaras',
    tagline: 'Langar, prasad & community bhoj',
    description: 'Community meals, bhandaras, langars and prasad distribution.',
    icon: Flame,
    badgeClass: 'bg-saffron-100 text-saffron-800 ring-saffron-300/70',
    iconClass: 'bg-saffron-100 text-saffron-700',
  },
  {
    value: 'WEDDING',
    label: 'Wedding',
    plural: 'Weddings',
    tagline: 'Shaadi ka ghar, khana pakka',
    description: 'Wedding functions and shaadi celebrations.',
    icon: Heart,
    badgeClass: 'bg-maroon-100 text-maroon-800 ring-maroon-200',
    iconClass: 'bg-maroon-100 text-maroon-700',
  },
  {
    value: 'RECEPTION',
    label: 'Reception',
    plural: 'Receptions',
    tagline: 'Dulha–dulhan ki shaam, badhiya menu',
    description: 'Wedding receptions and evening celebrations.',
    icon: PartyPopper,
    badgeClass: 'bg-rose-100 text-rose-800 ring-rose-200',
    iconClass: 'bg-rose-100 text-rose-700',
  },
  {
    value: 'SANGEET',
    label: 'Sangeet',
    plural: 'Sangeet nights',
    tagline: 'Nach-gaana aur meetha paani',
    description: 'Sangeet nights, mehndi and musical evenings.',
    icon: Sparkles,
    badgeClass: 'bg-violet-100 text-violet-800 ring-violet-200',
    iconClass: 'bg-violet-100 text-violet-700',
  },
  {
    value: 'OTHER',
    label: 'Other',
    plural: 'Other functions',
    tagline: 'Community functions & more',
    description: 'Bhandara-style community events, jagrans, langars and more.',
    icon: CalendarDays,
    badgeClass: 'bg-emerald-100 text-emerald-800 ring-emerald-200',
    iconClass: 'bg-emerald-100 text-emerald-700',
  },
];

export const EVENT_TYPE_MAP: Record<EventType, EventTypeMeta> = Object.fromEntries(
  EVENT_TYPES.map((meta) => [meta.value, meta]),
) as Record<EventType, EventTypeMeta>;

export interface AccessTypeMeta {
  value: AccessType;
  label: string;
  shortLabel: string;
  description: string;
  badgeClass: string;
  iconClass: string;
}

export const ACCESS_TYPES: AccessTypeMeta[] = [
  {
    value: 'PUBLIC',
    label: 'Open to all',
    shortLabel: 'Public',
    description: 'Anyone can attend. Just show up with respect and follow the organisers’ instructions.',
    badgeClass: 'bg-emerald-100 text-emerald-800 ring-emerald-300/70',
    iconClass: 'bg-emerald-100 text-emerald-700',
  },
  {
    value: 'ORGANIZER_APPROVED',
    label: 'Organizer approval needed',
    shortLabel: 'Approval needed',
    description: 'Ask the organizer first. Only attend once they approve your request.',
    badgeClass: 'bg-sky-100 text-sky-800 ring-sky-300/70',
    iconClass: 'bg-sky-100 text-sky-700',
  },
  {
    value: 'INVITATION_ONLY',
    label: 'Invitation only',
    shortLabel: 'Invite only',
    description: 'Not open to the public. Do not attend without a personal invitation from the family.',
    badgeClass: 'bg-maroon-100 text-maroon-800 ring-maroon-300/70',
    iconClass: 'bg-maroon-100 text-maroon-700',
  },
  {
    value: 'UNKNOWN',
    label: 'Access not confirmed',
    shortLabel: 'Unconfirmed',
    description: 'Access rules are not confirmed. Treat this as not open to the public unless the organizer says otherwise.',
    badgeClass: 'bg-stone-200 text-stone-700 ring-stone-300',
    iconClass: 'bg-stone-200 text-stone-700',
  },
];

export const ACCESS_TYPE_MAP: Record<AccessType, AccessTypeMeta> = Object.fromEntries(
  ACCESS_TYPES.map((meta) => [meta.value, meta]),
) as Record<AccessType, AccessTypeMeta>;

/** Access types shown in default discovery (matches backend DISCOVERABLE_ACCESS_TYPES). */
export const DISCOVERABLE_ACCESS_TYPES: AccessType[] = ['PUBLIC', 'ORGANIZER_APPROVED'];

export const EVENT_STATUS_META: Record<EventStatus, { label: string; badgeClass: string }> = {
  ACTIVE: { label: 'Active', badgeClass: 'bg-emerald-100 text-emerald-800 ring-emerald-300/70' },
  EXPIRED: { label: 'Expired', badgeClass: 'bg-stone-200 text-stone-700 ring-stone-300' },
  REMOVED: { label: 'Removed', badgeClass: 'bg-red-100 text-red-800 ring-red-300/70' },
};

export const RADIUS_OPTIONS = [1, 2, 3, 5, 10, 15, 20, 30, 40] as const;
export const DEFAULT_RADIUS_KM = 5;

export const REPORT_REASONS: Array<{ value: ReportReason; label: string; hint: string }> = [
  {
    value: 'FAKE_OR_SCAM',
    label: 'Looks fake, duplicated or like a scam',
    hint: 'The update seems invented or copied.',
  },
  {
    value: 'MISLEADING_ACCESS',
    label: 'Access information is misleading',
    hint: 'For example, it says public but is actually private.',
  },
  {
    value: 'WRONG_LOCATION',
    label: 'Venue or location is wrong',
    hint: 'The map pin or address does not match.',
  },
  {
    value: 'ALREADY_OVER_OR_CANCELLED',
    label: 'Event is already over or cancelled',
    hint: 'The celebration is no longer happening.',
  },
  {
    value: 'SAFETY_CONCERN',
    label: 'Safety concern or encourages trespassing',
    hint: 'Someone could get hurt or enter private property.',
  },
  {
    value: 'OTHER',
    label: 'Something else',
    hint: 'Tell us briefly what is wrong.',
  },
];

export const REPORT_REASON_LABEL: Record<ReportReason, string> = Object.fromEntries(
  REPORT_REASONS.map((r) => [r.value, r.label]),
) as Record<ReportReason, string>;

export const MAX_EVIDENCE_MB = 5;
export const MAX_INVITATION_MB = 8;

/** Rough Lucknow city centre used as the default map view before a location is chosen. */
export const DEFAULT_MAP_CENTER = { lat: 26.8467, lng: 80.9462, label: 'Lucknow, Uttar Pradesh' };
