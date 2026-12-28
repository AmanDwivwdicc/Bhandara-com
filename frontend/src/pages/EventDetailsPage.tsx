import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowLeft,
  CalendarDays,
  Camera,
  Clock3,
  Download,
  ExternalLink,
  FileText,
  Flag,
  Globe,
  Heart,
  HelpCircle,
  Info,
  Mail,
  MapPin,
  Navigation,
  Pencil,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
  UserCheck,
  UsersRound,
  UtensilsCrossed,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { AccessBadge, CategoryBadge } from '@/components/events/EventBadges';
import { DeleteEventDialog } from '@/components/events/DeleteEventDialog';
import { InvitationDownloadButton } from '@/components/events/InvitationDownloadButton';
import { KarmaBadge } from '@/components/karma/KarmaBadge';
import { ReportEventDialog } from '@/components/events/ReportEventDialog';
import { UpvoteButton } from '@/components/events/UpvoteButton';
import { EventMap } from '@/components/map/EventMap';
import { useAuth } from '@/hooks/auth-context';
import { ApiError, api, errorMessage } from '@/lib/api';
import { ACCESS_TYPE_MAP, EVENT_TYPE_MAP } from '@/lib/constants';
import { cn, formatDateTime, formatRelative } from '@/lib/utils';
import type { AccessType, SerializedEvent } from '@/types/api';

const ACCESS_STYLES: Record<AccessType, { box: string; icon: string; Icon: typeof Globe }> = {
  PUBLIC: { box: 'border-emerald-200 bg-emerald-50/70', icon: 'bg-emerald-100 text-emerald-700', Icon: Globe },
  ORGANIZER_APPROVED: { box: 'border-sky-200 bg-sky-50/70', icon: 'bg-sky-100 text-sky-700', Icon: UserCheck },
  INVITATION_ONLY: { box: 'border-maroon-200 bg-maroon-50/80', icon: 'bg-maroon-100 text-maroon-700', Icon: Mail },
  UNKNOWN: { box: 'border-stone-300 bg-stone-100/80', icon: 'bg-stone-200 text-stone-700', Icon: HelpCircle },
};

const ACCESS_REMINDER: Record<AccessType, string> = {
  PUBLIC: 'Everyone is welcome. Follow the organisers’ instructions and keep the space clean.',
  ORGANIZER_APPROVED: 'Ask the organizer for approval before attending. Do not assume entry.',
  INVITATION_ONLY: 'Do not attend without a personal invitation from the family. This listing is hidden from default Explore.',
  UNKNOWN: 'Access is not confirmed. Treat this as not open to the public unless the organizer tells you otherwise.',
};

function DetailsSkeleton() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <Skeleton className="h-5 w-32" />
      <div className="mt-6 grid gap-8 lg:grid-cols-[1.1fr_0.9fr]">
        <Skeleton className="aspect-[16/10] w-full rounded-3xl" />
        <div className="space-y-4">
          <Skeleton className="h-7 w-40 rounded-full" />
          <Skeleton className="h-12 w-4/5" />
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-20 w-full rounded-2xl" />
          <Skeleton className="h-20 w-full rounded-2xl" />
          <Skeleton className="h-12 w-full rounded-full" />
        </div>
      </div>
    </div>
  );
}

export function EventDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, requireAuth } = useAuth();
  const [reportOpen, setReportOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const eventQuery = useQuery({
    queryKey: ['events', 'detail', id],
    queryFn: async () => {
      const response = await api.get<SerializedEvent>(`/events/${id}`);
      return response.data;
    },
    enabled: Boolean(id),
    retry: false,
    staleTime: 15_000,
  });

  const event = eventQuery.data;

  const mapEvents = useMemo(
    () =>
      event
        ? [
            {
              id: event.id,
              eventName: event.eventName,
              eventType: event.eventType,
              accessType: event.accessType,
              venueName: event.venueName,
              eventDateTime: event.eventDateTime,
              location: event.location,
            },
          ]
        : [],
    [event],
  );
  const mapCenter = useMemo(
    () =>
      event
        ? { lat: event.location.coordinates[1], lng: event.location.coordinates[0] }
        : { lat: 26.8467, lng: 80.9462 },
    [event],
  );

  if (eventQuery.isPending) return <DetailsSkeleton />;

  if (eventQuery.isError || !event) {
    const error = eventQuery.error;
    const notFound = error instanceof ApiError && (error.status === 404 || error.status === 400);
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center sm:px-6 sm:py-24">
        <span className="mx-auto grid size-16 place-items-center rounded-3xl bg-maroon-100 text-maroon-700">
          {notFound ? <MapPin className="size-8" aria-hidden="true" /> : <AlertCircle className="size-8" aria-hidden="true" />}
        </span>
        <h1 className="mt-5 font-display text-3xl font-semibold text-maroon-950">
          {notFound ? 'This update could not be found' : 'Could not load this update'}
        </h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-ink-soft sm:text-base">
          {notFound
            ? 'It may have been removed by the person who shared it, or the link might be incorrect. There are plenty of other celebrations to explore.'
            : errorMessage(error, 'Please check your connection and try again.')}
        </p>
        <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
          {!notFound ? (
            <Button onClick={() => void eventQuery.refetch()}>
              <RefreshCw className="size-4" aria-hidden="true" /> Try again
            </Button>
          ) : null}
          <Button asChild variant={notFound ? 'default' : 'outline'}>
            <Link to="/explore">Explore nearby celebrations</Link>
          </Button>
          <Button asChild variant="ghost">
            <Link to="/">Go home</Link>
          </Button>
        </div>
      </div>
    );
  }

  const typeMeta = EVENT_TYPE_MAP[event.eventType];
  const TypeIcon = typeMeta.icon;
  const accessMeta = ACCESS_TYPE_MAP[event.accessType];
  const accessStyle = ACCESS_STYLES[event.accessType];
  const AccessIcon = accessStyle.Icon;
  const photo = event.evidencePhotos[0];
  const isExpired = event.status === 'EXPIRED';
  const isRemoved = event.status === 'REMOVED';
  const [lng, lat] = event.location.coordinates;
  const bhandara = event.bhandaraDetails;
  const wedding = event.weddingDetails;
  const hasBhandara = Boolean(bhandara && ((bhandara.majorDishes?.length ?? 0) > 0 || bhandara.approximateCrowd !== undefined));
  const hasWedding = Boolean(wedding && (wedding.familyName || wedding.brideName || wedding.groomName));
  const isWeddingFamily = ['WEDDING', 'RECEPTION', 'SANGEET'].includes(event.eventType);

  function handleReportClick() {
    if (!event) return;
    if (!user) {
      requireAuth(
        () => setReportOpen(true),
        'Log in to report a misleading or unsafe update. Reports are private and go to the moderation team.',
      );
      return;
    }
    setReportOpen(true);
  }

  return (
    <div className="pb-6">
      <div className="landing-pattern border-b border-maroon-900/8">
        <div className="mx-auto max-w-6xl px-4 pb-8 pt-6 sm:px-6 sm:pb-10 sm:pt-8">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-1.5 rounded-full px-2 py-1.5 text-sm font-bold text-maroon-700 transition-colors hover:bg-maroon-700/8 hover:text-maroon-950"
          >
            <ArrowLeft className="size-4" aria-hidden="true" /> Back
          </button>

          {isExpired ? (
            <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-stone-300 bg-stone-100 px-4 py-3.5 text-sm text-stone-800" role="status">
              <Clock3 className="mt-0.5 size-4.5 shrink-0" aria-hidden="true" />
              <div>
                <p className="font-bold">This celebration has ended.</p>
                <p className="mt-0.5 text-xs leading-relaxed text-stone-600">
                  It is no longer shown in Explore and can no longer be upvoted or reported. The page stays visible for
                  reference.
                </p>
              </div>
            </div>
          ) : null}

          {isRemoved ? (
            <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3.5 text-sm text-red-800" role="status">
              <AlertCircle className="mt-0.5 size-4.5 shrink-0" aria-hidden="true" />
              <p>
                <span className="font-bold">This update was removed by its organiser.</span> It is no longer visible to
                the community.
              </p>
            </div>
          ) : null}

          <div className="mt-5 grid gap-8 lg:grid-cols-[1.08fr_0.92fr] lg:gap-10">
            {/* Left: photo + evidence */}
            <div className="space-y-3">
              <div className="relative aspect-[16/10] overflow-hidden rounded-3xl border border-maroon-900/10 bg-cream-200 shadow-card">
                {photo ? (
                  <img
                    src={photo.imageUrl}
                    alt={`${event.eventName} — photo shared with this update`}
                    className="size-full object-cover"
                  />
                ) : (
                  <div className="pattern-cream flex size-full flex-col items-center justify-center gap-3 text-maroon-700/60">
                    <span className={cn('grid size-20 place-items-center rounded-3xl', typeMeta.iconClass)}>
                      <TypeIcon className="size-10" aria-hidden="true" />
                    </span>
                    <span className="font-display text-2xl font-semibold text-maroon-900/70">{typeMeta.label}</span>
                    <span className="text-xs font-bold uppercase tracking-wider">No photo shared with this update</span>
                  </div>
                )}
                <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-wrap items-start justify-between gap-2 bg-gradient-to-b from-maroon-950/45 to-transparent p-4 pb-10">
                  <div className="flex flex-wrap gap-2">
                    <CategoryBadge type={event.eventType} className="px-3 py-1.5 text-[13px]" />
                    <AccessBadge access={event.accessType} short={false} className="px-3 py-1.5 text-[13px]" />
                  </div>
                  {isExpired ? (
                    <span className="rounded-full bg-cream-50 px-3 py-1.5 text-xs font-bold text-maroon-900 shadow-sm">
                      Event ended
                    </span>
                  ) : null}
                </div>
              </div>

              {photo ? (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-maroon-900/10 bg-cream-50 px-4 py-3 text-xs text-ink-soft">
                  <span
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-bold',
                      photo.source === 'CAMERA' ? 'bg-maroon-100 text-maroon-800' : 'bg-cream-200 text-ink-soft',
                    )}
                  >
                    {photo.source === 'CAMERA' ? (
                      <>
                        <Camera className="size-3.5" aria-hidden="true" /> Camera capture
                      </>
                    ) : (
                      <>
                        <Upload className="size-3.5" aria-hidden="true" /> Uploaded from device
                      </>
                    )}
                  </span>
                  {photo.source === 'CAMERA' && photo.capturedAt ? (
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <Clock3 className="size-3.5 text-maroon-600" aria-hidden="true" />
                      Captured {formatDateTime(photo.capturedAt)} (device time)
                    </span>
                  ) : null}
                  <span className="font-medium">Uploaded {formatDateTime(photo.uploadedAt)}</span>
                </div>
              ) : null}
            </div>

            {/* Right: key info + actions */}
            <div className="space-y-5">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  {event.isOwner ? (
                    <span className="rounded-full bg-maroon-700 px-2.5 py-1 text-[11px] font-bold text-cream-50">
                      You shared this update
                    </span>
                  ) : null}
                  {!isExpired ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-saffron-100 px-2.5 py-1 text-xs font-bold text-saffron-800">
                      <Clock3 className="size-3.5" aria-hidden="true" /> {formatRelative(event.eventDateTime)}
                    </span>
                  ) : null}
                </div>
                <h1 className="mt-2.5 font-display text-3xl font-bold leading-tight text-maroon-950 sm:text-4xl">
                  {event.eventName}
                </h1>
                <p className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-1.5 text-sm text-ink-soft">
                  <span>
                    Shared by{' '}
                    <span className="font-semibold text-ink">{event.organizer?.name ?? 'a community member'}</span>
                  </span>
                  {event.organizer ? (
                    <KarmaBadge badge={event.organizer.badge} showKarma={event.organizer.karma} />
                  ) : null}
                  <span className="text-ink-muted">· {formatRelative(event.createdAt)}</span>
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl border border-maroon-900/10 bg-cream-50 p-4">
                  <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                    <CalendarDays className="size-4 text-maroon-600" aria-hidden="true" /> Date &amp; time
                  </div>
                  <p className="mt-1.5 text-sm font-bold leading-snug text-maroon-900">{formatDateTime(event.eventDateTime)}</p>
                  <p className="mt-1 text-xs text-ink-muted">Local time of the venue</p>
                </div>
                <div className="rounded-2xl border border-maroon-900/10 bg-cream-50 p-4">
                  <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                    <MapPin className="size-4 text-maroon-600" aria-hidden="true" /> Venue
                  </div>
                  <p className="mt-1.5 text-sm font-bold leading-snug text-maroon-900">{event.venueName}</p>
                  <p className="mt-1 text-xs leading-relaxed text-ink-soft">{event.venueAddress}</p>
                </div>
              </div>

              <div className={cn('rounded-2xl border p-4', accessStyle.box)}>
                <div className="flex items-start gap-3">
                  <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl', accessStyle.icon)}>
                    <AccessIcon className="size-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">Access</p>
                    <p className="font-display text-lg font-semibold leading-snug text-maroon-900">{accessMeta.label}</p>
                    <p className="mt-1 text-xs leading-relaxed text-ink-soft">{accessMeta.description}</p>
                    <p className="mt-2 flex items-start gap-1.5 text-xs font-bold text-maroon-900">
                      <ShieldCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" /> {ACCESS_REMINDER[event.accessType]}
                    </p>
                  </div>
                </div>
              </div>

              {/* Actions */}
              <div className="space-y-3">
                <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
                  <UpvoteButton
                    eventId={event.id}
                    count={event.upvoteCount}
                    upvoted={event.hasUpvoted}
                    size="lg"
                    disabled={isExpired || isRemoved}
                  />
                  <InvitationDownloadButton card={event.invitationCard} variant="full" />
                </div>
                <p className="flex items-start gap-1.5 text-xs leading-relaxed text-ink-muted">
                  <Heart className="mt-0.5 size-3.5 shrink-0 text-maroon-500" aria-hidden="true" />
                  Upvotes are real and auth-only: one per person, removable anytime. Each valid upvote earns the
                  organizer 1 karma point — self-upvotes never count.
                </p>

                {event.isOwner && !isRemoved ? (
                  <div className="flex flex-wrap gap-2 border-t border-maroon-900/8 pt-3">
                    <Button asChild variant="outline" size="sm">
                      <Link to={`/events/${event.id}/edit`}>
                        <Pencil className="size-3.5" aria-hidden="true" /> Edit update
                      </Link>
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-red-700 hover:bg-red-50 hover:text-red-800"
                      onClick={() => setDeleteOpen(true)}
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" /> Remove update
                    </Button>
                  </div>
                ) : null}

                {!event.isOwner && !isExpired && !isRemoved ? (
                  <div className="border-t border-maroon-900/8 pt-3">
                    <button
                      type="button"
                      onClick={handleReportClick}
                      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-bold text-ink-soft transition-colors hover:bg-red-50 hover:text-red-800"
                    >
                      <Flag className="size-3.5" aria-hidden="true" /> Report this update
                    </button>
                    <span className="ml-2 text-[11px] text-ink-muted">Fake, wrong location or misleading access? Tell us.</span>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Extra details + map */}
      <div className="mx-auto max-w-6xl px-4 pt-8 sm:px-6 sm:pt-10">
        <div className="grid gap-6 lg:grid-cols-[1.08fr_0.92fr] lg:gap-10">
          <div className="space-y-6">
            {/* Category details */}
            <section className="rounded-3xl border border-maroon-900/10 bg-cream-50 p-5 shadow-card sm:p-6">
              <h2 className="font-display text-2xl font-semibold text-maroon-900">
                {event.eventType === 'BHANDARA' ? 'Bhandara details' : isWeddingFamily ? 'Family details' : 'About this function'}
              </h2>

              {event.eventType === 'BHANDARA' && hasBhandara && bhandara ? (
                <div className="mt-4 space-y-4">
                  {bhandara.majorDishes && bhandara.majorDishes.length > 0 ? (
                    <div>
                      <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-ink-muted">
                        <UtensilsCrossed className="size-4 text-saffron-700" aria-hidden="true" /> Major dishes
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {bhandara.majorDishes.map((dish) => (
                          <span
                            key={dish}
                            className="rounded-full bg-saffron-50 px-3 py-1.5 text-sm font-semibold text-saffron-900 ring-1 ring-inset ring-saffron-200"
                          >
                            {dish}
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : null}
                  {bhandara.approximateCrowd !== undefined ? (
                    <div>
                      <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-ink-muted">
                        <UsersRound className="size-4 text-maroon-600" aria-hidden="true" /> Expected crowd
                      </p>
                      <p className="mt-1.5 text-sm font-semibold text-ink">Around {bhandara.approximateCrowd} people</p>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {isWeddingFamily && hasWedding && wedding ? (
                <dl className="mt-4 grid gap-3 sm:grid-cols-3">
                  {wedding.familyName ? (
                    <div className="rounded-2xl bg-maroon-50/80 p-4">
                      <dt className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">Family</dt>
                      <dd className="mt-1 font-display text-lg font-semibold text-maroon-900">{wedding.familyName}</dd>
                    </div>
                  ) : null}
                  {wedding.brideName ? (
                    <div className="rounded-2xl bg-rose-50/80 p-4">
                      <dt className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">Bride</dt>
                      <dd className="mt-1 font-display text-lg font-semibold text-maroon-900">{wedding.brideName}</dd>
                    </div>
                  ) : null}
                  {wedding.groomName ? (
                    <div className="rounded-2xl bg-saffron-50/80 p-4">
                      <dt className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">Groom</dt>
                      <dd className="mt-1 font-display text-lg font-semibold text-maroon-900">{wedding.groomName}</dd>
                    </div>
                  ) : null}
                </dl>
              ) : null}

              {!(event.eventType === 'BHANDARA' && hasBhandara) && !(isWeddingFamily && hasWedding) ? (
                <p className="mt-3 flex items-start gap-2 text-sm leading-relaxed text-ink-soft">
                  <Info className="mt-0.5 size-4 shrink-0 text-maroon-600" aria-hidden="true" />
                  {event.eventType === 'OTHER'
                    ? 'No extra category details were shared. Check the event name, photo and venue information above.'
                    : 'The organizer did not add extra details for this category.'}
                </p>
              ) : null}
            </section>

            {/* Invitation card — only when uploaded */}
            {event.invitationCard ? (
              <section className="rounded-3xl border border-maroon-900/10 bg-cream-50 p-5 shadow-card sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="font-display text-2xl font-semibold text-maroon-900">Invitation card</h2>
                    <p className="mt-1 text-sm text-ink-soft">
                      Uploaded with the organizer’s permission. Download it to check the full details.
                    </p>
                  </div>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-800 ring-1 ring-inset ring-emerald-300/70">
                    Authorized upload
                  </span>
                </div>

                <div className="mt-4 overflow-hidden rounded-2xl border border-maroon-900/10 bg-cream-100/70 p-3">
                  {event.invitationCard.fileType === 'application/pdf' ? (
                    <div className="flex items-center gap-3 rounded-xl bg-cream-50 px-4 py-4 ring-1 ring-maroon-900/8">
                      <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-maroon-100 text-maroon-700">
                        <FileText className="size-6" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-ink">{event.invitationCard.fileName ?? 'Invitation card.pdf'}</p>
                        <p className="mt-0.5 text-xs text-ink-muted">PDF invitation card</p>
                      </div>
                      <a
                        href={event.invitationCard.fileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-maroon-900/15 px-3 py-1.5 text-xs font-bold text-maroon-800 hover:bg-cream-100"
                      >
                        Preview <ExternalLink className="size-3.5" aria-hidden="true" />
                      </a>
                    </div>
                  ) : (
                    <img
                      src={event.invitationCard.fileUrl}
                      alt={`Invitation card for ${event.eventName}`}
                      className="mx-auto max-h-96 w-auto rounded-xl object-contain shadow-sm"
                    />
                  )}
                </div>

                <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs leading-relaxed text-ink-muted sm:max-w-xs">
                    Having the invitation card does not change the access rules above. Please do not forward it without
                    permission.
                  </p>
                  <InvitationDownloadButton card={event.invitationCard} variant="full" className="shrink-0" />
                </div>
              </section>
            ) : null}
          </div>

          {/* Venue + map */}
          <section className="rounded-3xl border border-maroon-900/10 bg-cream-50 p-5 shadow-card sm:p-6">
            <h2 className="font-display text-2xl font-semibold text-maroon-900">Venue &amp; map</h2>
            <p className="mt-1 text-sm text-ink-soft">{event.venueName}</p>
            <p className="mt-1 text-sm font-medium text-ink">{event.venueAddress}</p>

            <div className="mt-4 overflow-hidden rounded-2xl border border-maroon-900/10">
              <EventMap
                events={mapEvents}
                center={mapCenter}
                zoom={15}
                fitToMarkers={false}
                className="h-[280px] w-full sm:h-[320px]"
              />
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <Button asChild variant="outline" size="sm">
                <a
                  href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=16/${lat}/${lng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <MapPin className="size-3.5" aria-hidden="true" /> Open in OpenStreetMap
                </a>
              </Button>
              <Button asChild variant="outline" size="sm">
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Navigation className="size-3.5" aria-hidden="true" /> Get directions
                </a>
              </Button>
            </div>
            <p className="mt-3 flex items-start gap-2 rounded-xl bg-cream-100/80 px-3.5 py-2.5 text-xs leading-relaxed text-ink-soft">
              <Download className="mt-0.5 size-3.5 shrink-0 text-maroon-600" aria-hidden="true" />
              Pin location: {lat.toFixed(5)}, {lng.toFixed(5)}. Always double-check with someone who knows the area
              before travelling.
            </p>
          </section>
        </div>
      </div>

      <ReportEventDialog open={reportOpen} onOpenChange={setReportOpen} eventId={event.id} eventName={event.eventName} />
      <DeleteEventDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        eventId={event.id}
        eventName={event.eventName}
        onDeleted={() => navigate('/my-events', { replace: true })}
      />
    </div>
  );
}
