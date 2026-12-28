import { Link } from 'react-router-dom';
import { ArrowRight, CalendarDays, MapPin, UsersRound } from 'lucide-react';
import { AccessBadge, CategoryBadge } from '@/components/events/EventBadges';
import { InvitationDownloadButton } from '@/components/events/InvitationDownloadButton';
import { KarmaBadge } from '@/components/karma/KarmaBadge';
import { UpvoteButton } from '@/components/events/UpvoteButton';
import { EVENT_TYPE_MAP } from '@/lib/constants';
import { cn, formatDistance, formatRelative, formatShortDateTime } from '@/lib/utils';
import type { SerializedEvent } from '@/types/api';

interface EventCardProps {
  event: SerializedEvent;
  /** Show the distance chip (Explore). */
  showDistance?: boolean;
  className?: string;
}

export function EventCard({ event, showDistance = false, className }: EventCardProps) {
  const typeMeta = EVENT_TYPE_MAP[event.eventType];
  const TypeIcon = typeMeta.icon;
  const photo = event.evidencePhotos[0]?.imageUrl;
  const isExpired = event.status === 'EXPIRED';
  const distance = formatDistance(event.distanceKm);
  const wedding = event.weddingDetails;
  const bhandara = event.bhandaraDetails;
  const hasWeddingInfo = Boolean(wedding && (wedding.familyName || wedding.brideName || wedding.groomName));
  const hasBhandaraInfo = Boolean(bhandara && ((bhandara.majorDishes?.length ?? 0) > 0 || bhandara.approximateCrowd !== undefined));

  return (
    <article
      className={cn(
        'group relative flex h-full flex-col overflow-hidden rounded-2xl border border-maroon-900/10 bg-cream-50 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:border-maroon-900/18 hover:shadow-soft',
        className,
      )}
    >
      <div className="relative aspect-[16/10] overflow-hidden bg-cream-200">
        {photo ? (
          <img
            src={photo}
            alt={`${event.eventName} — community photo`}
            loading="lazy"
            className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
          />
        ) : (
          <div className="pattern-cream flex size-full flex-col items-center justify-center gap-2 text-maroon-700/55">
            <span className={cn('grid size-14 place-items-center rounded-2xl', typeMeta.iconClass)}>
              <TypeIcon className="size-7" aria-hidden="true" />
            </span>
            <span className="text-xs font-bold uppercase tracking-wider">No photo shared yet</span>
          </div>
        )}

        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 bg-gradient-to-b from-maroon-950/35 to-transparent p-3 pb-8">
          <div className="flex flex-wrap gap-1.5">
            <CategoryBadge type={event.eventType} />
            <AccessBadge access={event.accessType} />
          </div>
          {showDistance && distance ? (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-maroon-950/80 px-2.5 py-1 text-xs font-bold text-cream-50 shadow-sm backdrop-blur-sm">
              <MapPin className="size-3.5 text-saffron-300" aria-hidden="true" />
              {distance}
            </span>
          ) : null}
        </div>

        {isExpired ? (
          <div className="absolute inset-0 grid place-items-center bg-maroon-950/60">
            <span className="rounded-full bg-cream-50 px-4 py-1.5 text-sm font-bold text-maroon-900 shadow-lg">
              This celebration has ended
            </span>
          </div>
        ) : null}
      </div>

      <div className="flex flex-1 flex-col gap-3 p-4 sm:p-5">
        <div className="space-y-1">
          <h3 className="font-display text-xl font-semibold leading-snug text-maroon-900">
            <Link
              to={`/events/${event.id}`}
              className="after:absolute after:inset-0 after:z-[1] after:rounded-2xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-saffron-500"
            >
              {event.eventName}
            </Link>
          </h3>
          {event.organizer?.name ? (
            <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs font-medium text-ink-muted">
              <span>Shared by {event.organizer.name}</span>
              {event.organizer.karma > 0 ? (
                <KarmaBadge badge={event.organizer.badge} size="xs" />
              ) : null}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5 text-sm text-ink-soft">
          <p className="flex items-start gap-2">
            <MapPin className="mt-0.5 size-4 shrink-0 text-maroon-600" aria-hidden="true" />
            <span className="min-w-0">
              <span className="block truncate font-semibold text-ink">{event.venueName}</span>
              <span className="block truncate text-xs text-ink-muted">{event.venueAddress}</span>
            </span>
          </p>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <CalendarDays className="size-4 shrink-0 text-maroon-600" aria-hidden="true" />
            <span className="font-medium text-ink">{formatShortDateTime(event.eventDateTime)}</span>
            {!isExpired ? (
              <span className="rounded-full bg-saffron-100 px-2 py-0.5 text-[11px] font-bold text-saffron-800">
                {formatRelative(event.eventDateTime)}
              </span>
            ) : null}
          </p>
        </div>

        {hasWeddingInfo && wedding ? (
          <div className="flex items-start gap-2 rounded-xl bg-maroon-50/80 px-3 py-2 text-xs leading-relaxed text-maroon-900">
            <UsersRound className="mt-0.5 size-3.5 shrink-0 text-maroon-600" aria-hidden="true" />
            <span className="min-w-0">
              {wedding.familyName ? <span className="block truncate font-bold">{wedding.familyName}</span> : null}
              {wedding.brideName || wedding.groomName ? (
                <span className="block truncate text-maroon-800/80">
                  {wedding.brideName ? `Bride: ${wedding.brideName}` : ''}
                  {wedding.brideName && wedding.groomName ? ' · ' : ''}
                  {wedding.groomName ? `Groom: ${wedding.groomName}` : ''}
                </span>
              ) : null}
            </span>
          </div>
        ) : null}

        {hasBhandaraInfo && bhandara ? (
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {bhandara.majorDishes?.slice(0, 3).map((dish) => (
              <span key={dish} className="rounded-full bg-saffron-50 px-2.5 py-1 font-semibold text-saffron-900 ring-1 ring-inset ring-saffron-200">
                {dish}
              </span>
            ))}
            {(bhandara.majorDishes?.length ?? 0) > 3 ? (
              <span className="text-[11px] font-semibold text-ink-muted">+{(bhandara.majorDishes?.length ?? 0) - 3} more</span>
            ) : null}
            {bhandara.approximateCrowd !== undefined ? (
              <span className="text-[11px] font-semibold text-ink-muted">~{bhandara.approximateCrowd} people</span>
            ) : null}
          </div>
        ) : null}

        <div className="mt-auto flex items-center justify-between gap-2 border-t border-maroon-900/8 pt-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <UpvoteButton eventId={event.id} count={event.upvoteCount} upvoted={event.hasUpvoted} disabled={isExpired} />
            <InvitationDownloadButton card={event.invitationCard} />
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-bold text-maroon-700">
            Details
            <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </span>
        </div>
      </div>
    </article>
  );
}
