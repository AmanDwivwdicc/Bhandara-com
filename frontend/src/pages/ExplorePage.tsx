import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  List,
  Loader2,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  MapPinOff,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { EventCard } from '@/components/events/EventCard';
import { EventMap, type LatLng, type MapEvent } from '@/components/map/EventMap';
import { LocationPicker } from '@/components/map/LocationPicker';
import { useGeolocation } from '@/hooks/useGeolocation';
import { api, buildQuery, errorMessage } from '@/lib/api';
import { DEFAULT_RADIUS_KM, EVENT_TYPES, RADIUS_OPTIONS } from '@/lib/constants';
import { cn } from '@/lib/utils';
import type { EventType, NearbyMeta, SerializedEvent } from '@/types/api';

const PAGE_LIMIT = 12;
const EMPTY_EVENTS: SerializedEvent[] = [];

function parseCoord(value: string | null, min: number, max: number): number | null {
  if (value === null || value.trim() === '') return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) return null;
  return parsed;
}

function parseRadius(value: string | null): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0.5 || parsed > 40) return DEFAULT_RADIUS_KM;
  return parsed;
}

function parsePage(value: string | null): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) return 1;
  return parsed;
}

function parseEventType(value: string | null): EventType | undefined {
  return EVENT_TYPES.some((type) => type.value === value) ? (value as EventType) : undefined;
}

function pageWindow(current: number, total: number): Array<number | 'ellipsis'> {
  if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1);
  const pages = new Set<number>([1, total, current - 1, current, current + 1]);
  const sorted = [...pages].filter((page) => page >= 1 && page <= total).sort((a, b) => a - b);
  const result: Array<number | 'ellipsis'> = [];
  let previous = 0;
  for (const page of sorted) {
    if (previous && page - previous > 1) result.push('ellipsis');
    result.push(page);
    previous = page;
  }
  return result;
}

function CardSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border border-maroon-900/10 bg-cream-50 shadow-card">
      <Skeleton className="aspect-[16/10] w-full rounded-none" />
      <div className="space-y-3 p-5">
        <Skeleton className="h-6 w-4/5" />
        <Skeleton className="h-4 w-2/5" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-3/4" />
        <div className="flex items-center justify-between border-t border-maroon-900/8 pt-4">
          <Skeleton className="h-9 w-24 rounded-full" />
          <Skeleton className="h-4 w-14" />
        </div>
      </div>
    </div>
  );
}

export function ExplorePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [pickerOpen, setPickerOpen] = useState(false);

  const lat = parseCoord(searchParams.get('lat'), -90, 90);
  const lng = parseCoord(searchParams.get('lng'), -180, 180);
  const hasCoords = lat !== null && lng !== null;
  const place = searchParams.get('place') ?? '';
  const radius = parseRadius(searchParams.get('radius'));
  const page = parsePage(searchParams.get('page'));
  const eventType = parseEventType(searchParams.get('type'));
  const restricted = searchParams.get('restricted') === 'true';
  const view: 'list' | 'map' = searchParams.get('view') === 'map' ? 'map' : 'list';

  const hasCoordsRef = useRef(hasCoords);
  useEffect(() => {
    hasCoordsRef.current = hasCoords;
  }, [hasCoords]);

  const setParams = useCallback(
    (patch: Record<string, string | null>, options: { resetPage?: boolean } = {}) => {
      setSearchParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          for (const [key, value] of Object.entries(patch)) {
            if (value === null || value === '') next.delete(key);
            else next.set(key, value);
          }
          if (options.resetPage !== false) next.delete('page');
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const {
    status: geoStatus,
    message: geoMessage,
    request: requestGeo,
  } = useGeolocation();

  const applyGeolocation = useCallback(async () => {
    const coords = await requestGeo();
    if (coords && !hasCoordsRef.current) {
      setParams({
        lat: String(coords.lat),
        lng: String(coords.lng),
        place: 'Your current location',
      });
    }
    return coords;
  }, [requestGeo, setParams]);

  // Ask the browser for location once when the page opens without coordinates in the URL.
  const autoRequestedRef = useRef(false);
  useEffect(() => {
    if (hasCoords || autoRequestedRef.current) return;
    autoRequestedRef.current = true;
    void applyGeolocation();
  }, [hasCoords, applyGeolocation]);

  const queryString = buildQuery({
    lat: hasCoords ? lat : undefined,
    lng: hasCoords ? lng : undefined,
    radiusKm: radius,
    page,
    limit: PAGE_LIMIT,
    eventType: eventType ?? undefined,
    includeRestricted: restricted ? 'true' : undefined,
  });

  const nearbyQuery = useQuery({
    queryKey: ['events', 'nearby', { lat, lng, radius, page, eventType: eventType ?? null, restricted }],
    queryFn: () => api.get<SerializedEvent[]>(`/events/nearby${queryString}`),
    enabled: hasCoords,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });

  const events = nearbyQuery.data?.data ?? EMPTY_EVENTS;
  const meta = nearbyQuery.data?.meta as NearbyMeta | undefined;
  const totalPages = Math.max(1, meta?.totalPages ?? 1);
  const total = meta?.total ?? 0;
  const isLoading = hasCoords && nearbyQuery.isPending;
  const isRefreshing = nearbyQuery.isFetching && !nearbyQuery.isPending;

  // If the current page no longer exists (e.g. events expired), jump back to the last valid page.
  useEffect(() => {
    if (hasCoords && meta && meta.totalPages > 0 && page > meta.totalPages) {
      setParams({ page: String(meta.totalPages) }, { resetPage: false });
    }
  }, [hasCoords, meta, page, setParams]);

  const center: LatLng | undefined = lat !== null && lng !== null ? { lat, lng } : undefined;
  const userLocation: LatLng | null = place === 'Your current location' && lat !== null && lng !== null ? { lat, lng } : null;

  const mapEvents = useMemo<MapEvent[]>(
    () =>
      events.map((event) => ({
        id: event.id,
        eventName: event.eventName,
        eventType: event.eventType,
        accessType: event.accessType,
        venueName: event.venueName,
        eventDateTime: event.eventDateTime,
        location: event.location,
        distanceKm: event.distanceKm,
      })),
    [events],
  );

  const nextRadius = RADIUS_OPTIONS.find((option) => option > radius);
  const shortPlace = place ? place.split(',')[0]!.trim() : 'Pinned location';

  function handleManualLocation(picked: { lat: number; lng: number; label: string }) {
    hasCoordsRef.current = true;
    setParams({
      lat: String(picked.lat),
      lng: String(picked.lng),
      place: picked.label,
    });
  }

  async function handleUseMyLocation() {
    const coords = await requestGeo();
    if (coords) {
      hasCoordsRef.current = true;
      setParams({
        lat: String(coords.lat),
        lng: String(coords.lng),
        place: 'Your current location',
      });
    }
  }

  function handleRadiusChange(next: number) {
    setParams({ radius: String(next) });
  }

  function handleIncreaseRadius() {
    if (nextRadius) setParams({ radius: String(nextRadius) });
  }

  function handlePageChange(next: number) {
    setParams({ page: String(next) }, { resetPage: false });
  }

  const geoRequesting = geoStatus === 'requesting';
  const geoErrorStatus = geoStatus === 'denied' || geoStatus === 'unavailable' || geoStatus === 'timeout' || geoStatus === 'unsupported';

  return (
    <div className="pb-4">
      {/* Header + controls */}
      <section className="landing-pattern border-b border-maroon-900/8">
        <div className="mx-auto max-w-6xl px-4 pb-7 pt-8 sm:px-6 sm:pb-9 sm:pt-10">
          <div className="max-w-2xl">
            <span className="text-xs font-bold uppercase tracking-[0.18em] text-saffron-700">Explore</span>
            <h1 className="mt-2 font-display text-3xl font-semibold leading-tight text-maroon-950 sm:text-4xl">
              What’s cooking near you?
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-ink-soft sm:text-base">
              Real, upcoming celebrations around your location. Check the access label before you head out — and always
              respect the hosts.
            </p>
          </div>

          <div className="mt-7 rounded-3xl border border-maroon-900/10 bg-cream-50 p-4 shadow-card sm:p-5">
            {/* Location row */}
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex min-w-0 items-start gap-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-maroon-700 text-cream-50 shadow-sm">
                  {geoRequesting && !hasCoords ? (
                    <Loader2 className="size-5 animate-spin" aria-hidden="true" />
                  ) : (
                    <MapPin className="size-5" aria-hidden="true" />
                  )}
                </span>
                <div className="min-w-0">
                  {hasCoords ? (
                    <>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">Searching around</p>
                      <p className="truncate font-display text-lg font-semibold leading-snug text-maroon-900" title={place || undefined}>
                        {shortPlace}
                      </p>
                      <p className="mt-0.5 text-xs font-medium text-ink-muted">
                        {place && place !== shortPlace && place !== 'Your current location' ? (
                          <span className="mr-1.5 line-clamp-1 inline">{place}</span>
                        ) : null}
                        {(lat as number).toFixed(4)}, {(lng as number).toFixed(4)}
                      </p>
                    </>
                  ) : geoErrorStatus ? (
                    <>
                      <p className="text-sm font-bold text-maroon-900">Location unavailable</p>
                      <p className="mt-0.5 max-w-xl text-xs leading-relaxed text-ink-soft" role="status">
                        {geoMessage}
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="text-sm font-bold text-maroon-900">
                        {geoRequesting ? 'Finding your location…' : 'Choose where to search'}
                      </p>
                      <p className="mt-0.5 max-w-xl text-xs leading-relaxed text-ink-soft">
                        {geoRequesting
                          ? 'Allow location access in your browser when asked. You can also pick a place manually.'
                          : 'Allow location access or choose an area manually to see nearby celebrations.'}
                      </p>
                    </>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap gap-2">
                {hasCoords ? (
                  <>
                    <Button variant="outline" size="sm" onClick={() => void handleUseMyLocation()} disabled={geoRequesting}>
                      {geoRequesting ? (
                        <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <LocateFixed className="size-3.5" aria-hidden="true" />
                      )}
                      Use my location
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => setPickerOpen(true)}>
                      <MapPin className="size-3.5" aria-hidden="true" /> Change location
                    </Button>
                  </>
                ) : (
                  <>
                    {!geoRequesting && geoStatus !== 'unsupported' ? (
                      <Button variant="outline" size="sm" onClick={() => void applyGeolocation()}>
                        <LocateFixed className="size-3.5" aria-hidden="true" /> Try my location
                      </Button>
                    ) : null}
                    <Button size="sm" onClick={() => setPickerOpen(true)}>
                      <MapPin className="size-3.5" aria-hidden="true" /> Choose location manually
                    </Button>
                  </>
                )}
              </div>
            </div>

            {hasCoords && geoErrorStatus && geoMessage ? (
              <p className="mt-3 flex items-start gap-2 rounded-xl bg-saffron-50 px-3.5 py-2.5 text-xs font-medium text-saffron-900" role="status">
                <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" /> {geoMessage}
              </p>
            ) : null}

            <div className="my-4 h-px bg-maroon-900/8" />

            {/* Radius selector */}
            <div>
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-bold uppercase tracking-wider text-ink-muted" id="radius-label">
                  Radius
                </p>
                <p className="text-xs font-semibold text-maroon-700">{radius} km around the pin</p>
              </div>
              <div
                className="no-scrollbar mt-2.5 flex gap-2 overflow-x-auto pb-1"
                role="group"
                aria-labelledby="radius-label"
              >
                {RADIUS_OPTIONS.map((option) => {
                  const active = radius === option;
                  return (
                    <button
                      key={option}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleRadiusChange(option)}
                      className={cn(
                        'inline-flex h-9 shrink-0 items-center justify-center rounded-full border px-3.5 text-sm font-bold transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron-500',
                        active
                          ? 'border-maroon-700 bg-maroon-700 text-cream-50 shadow-[0_6px_14px_-8px_rgb(122_30_43/0.8)]'
                          : 'border-maroon-900/15 bg-white text-ink-soft hover:border-maroon-500/50 hover:text-maroon-900',
                      )}
                    >
                      {option} km
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Category + restricted */}
            <div className="mt-4 flex flex-col gap-3 border-t border-maroon-900/8 pt-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="flex items-center gap-2">
                  <SlidersHorizontal className="size-4 shrink-0 text-ink-muted" aria-hidden="true" />
                  <label htmlFor="category-filter" className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                    Category
                  </label>
                </div>
                <Select
                  value={eventType ?? 'ALL'}
                  onValueChange={(value) => setParams({ type: value === 'ALL' ? null : value })}
                >
                  <SelectTrigger id="category-filter" className="h-10 w-full bg-white sm:w-52" aria-label="Filter by category">
                    <SelectValue placeholder="All categories" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All categories</SelectItem>
                    {EVENT_TYPES.map((type) => (
                      <SelectItem key={type.value} value={type.value}>
                        {type.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-xl px-1 py-1 sm:items-center">
                <input
                  type="checkbox"
                  checked={restricted}
                  onChange={(event) => setParams({ restricted: event.target.checked ? 'true' : null })}
                  className="mt-0.5 size-4 shrink-0 accent-maroon-700 sm:mt-0"
                />
                <span className="text-sm font-semibold text-ink">
                  Show restricted listings
                  <span className="block text-xs font-normal text-ink-muted">
                    Includes invitation-only &amp; unconfirmed access
                  </span>
                </span>
              </label>
            </div>
          </div>
        </div>
      </section>

      {/* Results */}
      <section className="mx-auto max-w-6xl px-4 pt-7 sm:px-6 sm:pt-9" aria-live="polite">
        {!hasCoords ? (
          <div className="rounded-3xl border-2 border-dashed border-maroon-900/15 bg-cream-50 px-5 py-12 text-center sm:py-16">
            <span className="mx-auto grid size-16 place-items-center rounded-3xl bg-saffron-100 text-saffron-700">
              {geoRequesting ? (
                <Loader2 className="size-8 animate-spin" aria-hidden="true" />
              ) : (
                <LocateFixed className="size-8" aria-hidden="true" />
              )}
            </span>
            <h2 className="mt-4 font-display text-2xl font-semibold text-maroon-900">
              {geoRequesting ? 'Looking for your location…' : 'Tell us where to look'}
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-ink-soft">
              {geoRequesting
                ? 'If your browser asks for location permission, choose Allow. We only use it for this search and never save a location history.'
                : 'Use your current location, or choose any area manually. You can then set a radius from 1 km to 40 km and browse in list or map view.'}
            </p>
            {!geoRequesting ? (
              <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
                <Button onClick={() => setPickerOpen(true)}>
                  <MapPin className="size-4.5" aria-hidden="true" /> Choose location manually
                </Button>
                {geoStatus !== 'unsupported' ? (
                  <Button variant="outline" onClick={() => void applyGeolocation()}>
                    <LocateFixed className="size-4.5" aria-hidden="true" /> Try my location
                  </Button>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}

        {hasCoords ? (
          <>
            <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-display text-2xl font-semibold text-maroon-900">
                  {isLoading ? 'Finding celebrations…' : total > 0 ? `${total} ${total === 1 ? 'celebration' : 'celebrations'} within ${radius} km` : 'Nothing here yet'}
                </h2>
                <p className="mt-1 text-sm text-ink-soft">
                  {restricted
                    ? 'Including invitation-only and unconfirmed listings — check each access label carefully.'
                    : 'Showing public and organizer-approved celebrations. Upcoming events only.'}
                  {isRefreshing ? (
                    <span className="ml-2 inline-flex items-center gap-1.5 text-xs font-semibold text-maroon-700">
                      <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> Updating…
                    </span>
                  ) : null}
                </p>
              </div>

              <div className="inline-flex w-fit shrink-0 rounded-full border border-maroon-900/12 bg-cream-50 p-1 shadow-sm" role="group" aria-label="Results view">
                <button
                  type="button"
                  aria-pressed={view === 'list'}
                  onClick={() => setParams({ view: null }, { resetPage: false })}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-saffron-500',
                    view === 'list' ? 'bg-maroon-700 text-cream-50' : 'text-ink-soft hover:text-maroon-900',
                  )}
                >
                  <List className="size-4" aria-hidden="true" /> List
                </button>
                <button
                  type="button"
                  aria-pressed={view === 'map'}
                  onClick={() => setParams({ view: 'map' }, { resetPage: false })}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-saffron-500',
                    view === 'map' ? 'bg-maroon-700 text-cream-50' : 'text-ink-soft hover:text-maroon-900',
                  )}
                >
                  <MapIcon className="size-4" aria-hidden="true" /> Map
                </button>
              </div>
            </div>

            {isLoading ? (
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: 6 }, (_, index) => (
                  <CardSkeleton key={index} />
                ))}
              </div>
            ) : nearbyQuery.isError ? (
              <div className="rounded-3xl border border-red-200 bg-red-50/70 px-5 py-12 text-center">
                <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-red-100 text-red-700">
                  <AlertCircle className="size-7" aria-hidden="true" />
                </span>
                <h2 className="mt-4 font-display text-2xl font-semibold text-maroon-900">Could not load celebrations</h2>
                <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-ink-soft">
                  {errorMessage(nearbyQuery.error, 'Please check your connection and try again.')}
                </p>
                <Button className="mt-5" onClick={() => void nearbyQuery.refetch()}>
                  <RefreshCw className="size-4" aria-hidden="true" /> Try again
                </Button>
              </div>
            ) : events.length === 0 ? (
              <div className="rounded-3xl border-2 border-dashed border-maroon-900/15 bg-cream-50 px-5 py-12 text-center sm:py-16">
                <span className="mx-auto grid size-16 place-items-center rounded-3xl bg-maroon-100 text-maroon-700">
                  <MapPinOff className="size-8" aria-hidden="true" />
                </span>
                <h2 className="mt-4 font-display text-2xl font-semibold text-maroon-900 sm:text-3xl">
                  No celebrations found within this radius.
                </h2>
                <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-ink-soft">
                  {nextRadius
                    ? `There may be updates a little further away. Widen your search to ${nextRadius} km, or try a different area or category.`
                    : 'You have selected the largest radius (40 km). Try a different area, clear the category filter, or check back later — new updates are added by the community.'}
                </p>
                <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
                  {nextRadius ? (
                    <Button onClick={handleIncreaseRadius}>Increase radius to {nextRadius} km</Button>
                  ) : null}
                  <Button variant={nextRadius ? 'outline' : 'default'} onClick={() => setPickerOpen(true)}>
                    <MapPin className="size-4.5" aria-hidden="true" /> Choose a different location
                  </Button>
                  {eventType ? (
                    <Button variant="ghost" onClick={() => setParams({ type: null })}>
                      Clear category filter
                    </Button>
                  ) : null}
                </div>
              </div>
            ) : view === 'map' ? (
              <div className={cn('space-y-4 transition-opacity', nearbyQuery.isPlaceholderData && 'opacity-60')}>
                <div className="overflow-hidden rounded-3xl border border-maroon-900/12 bg-cream-50 shadow-card">
                  <EventMap
                    events={mapEvents}
                    center={center}
                    zoom={12}
                    userLocation={userLocation}
                    fitToMarkers
                    className="h-[420px] w-full sm:h-[540px]"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-ink-muted">
                  <span className="inline-flex items-center gap-2">
                    <span className="inline-block size-3 rounded-full bg-maroon-700 ring-2 ring-cream-50" /> Celebration
                    <span className="ml-2 inline-block size-3 rounded-full bg-blue-700 ring-2 ring-cream-50" /> Your location
                  </span>
                  <span>Tap a pin to open its details. Showing page {page} of {totalPages}.</span>
                </div>
              </div>
            ) : (
              <>
                <div
                  className={cn(
                    'grid gap-5 transition-opacity sm:grid-cols-2 lg:grid-cols-3',
                    nearbyQuery.isPlaceholderData && 'pointer-events-none opacity-60',
                  )}
                >
                  {events.map((event) => (
                    <EventCard key={event.id} event={event} showDistance />
                  ))}
                </div>

                {totalPages > 1 ? (
                  <nav className="mt-9 flex items-center justify-center gap-1.5" aria-label="Pagination">
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => handlePageChange(page - 1)}
                      disabled={page <= 1}
                      aria-label="Previous page"
                    >
                      <ChevronLeft className="size-4" aria-hidden="true" />
                    </Button>
                    {pageWindow(page, totalPages).map((item, index) =>
                      item === 'ellipsis' ? (
                        <span key={`ellipsis-${index}`} className="px-1.5 text-sm font-bold text-ink-muted">
                          …
                        </span>
                      ) : (
                        <button
                          key={item}
                          type="button"
                          onClick={() => handlePageChange(item)}
                          aria-current={item === page ? 'page' : undefined}
                          aria-label={`Page ${item}`}
                          className={cn(
                            'grid size-10 place-items-center rounded-full text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-saffron-500',
                            item === page
                              ? 'bg-maroon-700 text-cream-50 shadow-sm'
                              : 'border border-maroon-900/15 bg-cream-50 text-ink-soft hover:border-maroon-500/50 hover:text-maroon-900',
                          )}
                        >
                          {item}
                        </button>
                      ),
                    )}
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => handlePageChange(page + 1)}
                      disabled={page >= totalPages}
                      aria-label="Next page"
                    >
                      <ChevronRight className="size-4" aria-hidden="true" />
                    </Button>
                  </nav>
                ) : null}
              </>
            )}

            {view === 'map' && events.length > 0 && totalPages > 1 ? (
              <nav className="mt-6 flex items-center justify-center gap-1.5" aria-label="Map pagination">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handlePageChange(page - 1)}
                  disabled={page <= 1}
                >
                  <ChevronLeft className="size-4" aria-hidden="true" /> Previous
                </Button>
                <span className="px-3 text-sm font-semibold text-ink-soft">
                  Page {page} of {totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handlePageChange(page + 1)}
                  disabled={page >= totalPages}
                >
                  Next <ChevronRight className="size-4" aria-hidden="true" />
                </Button>
              </nav>
            ) : null}
          </>
        ) : null}
      </section>

      <LocationPicker
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        initial={hasCoords ? { lat: lat as number, lng: lng as number, label: place } : null}
        title="Search around a location"
        description="Search for an area or landmark, or tap the map to drop a pin. Your chosen area is kept in the page link so you can share or bookmark it."
        confirmLabel="Search this area"
        onConfirm={handleManualLocation}
      />
    </div>
  );
}
