import { Globe, HelpCircle, Mail, UserCheck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { ACCESS_TYPE_MAP, EVENT_STATUS_META, EVENT_TYPE_MAP } from '@/lib/constants';
import { cn } from '@/lib/utils';
import type { AccessType, EventStatus, EventType } from '@/types/api';

export function CategoryBadge({ type, className }: { type: EventType; className?: string }) {
  const meta = EVENT_TYPE_MAP[type];
  const Icon = meta.icon;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold leading-none ring-1 ring-inset shadow-sm backdrop-blur-sm',
        meta.badgeClass,
        className,
      )}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      {meta.label}
    </span>
  );
}

const ACCESS_ICONS: Record<AccessType, typeof Globe> = {
  PUBLIC: Globe,
  ORGANIZER_APPROVED: UserCheck,
  INVITATION_ONLY: Mail,
  UNKNOWN: HelpCircle,
};

export function AccessBadge({
  access,
  className,
  short = true,
}: {
  access: AccessType;
  className?: string;
  short?: boolean;
}) {
  const meta = ACCESS_TYPE_MAP[access];
  const Icon = ACCESS_ICONS[access];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold leading-none ring-1 ring-inset shadow-sm backdrop-blur-sm',
        meta.badgeClass,
        className,
      )}
      title={meta.description}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      {short ? meta.shortLabel : meta.label}
    </span>
  );
}

export function StatusBadge({ status, className }: { status: EventStatus; className?: string }) {
  const meta = EVENT_STATUS_META[status];
  return <Badge className={cn(meta.badgeClass, className)}>{meta.label}</Badge>;
}
