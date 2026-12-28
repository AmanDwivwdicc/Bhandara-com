import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { KarmaSummaryCard } from '@/components/karma/KarmaSummaryCard';
import { DeleteEventDialog } from '@/components/events/DeleteEventDialog';
import { EventCard } from '@/components/events/EventCard';
import { StatusBadge } from '@/components/events/EventBadges';
import { api, buildQuery, errorMessage } from '@/lib/api';
import { formatRelative } from '@/lib/utils';
import type { PaginationMeta, SerializedEvent } from '@/types/api';

const PAGE_LIMIT = 9;
const EMPTY_EVENTS: SerializedEvent[] = [];

function parsePage(value: string | null): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) return 1;
  return parsed;
}

function MyEventSkeleton() {
  return (
    <div className="flex flex-col gap-2">
      <div className="overflow-hidden rounded-2xl border border-maroon-900/10 bg-cream-50 shadow-card">
        <Skeleton className="aspect-[16/10] w-full rounded-none" />
        <div className="space-y-3 p-5">
          <Skeleton className="h-6 w-4/5" />
          <Skeleton className="h-4 w-2/5" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-9 w-24 rounded-full" />
        </div>
      </div>
      <Skeleton className="h-12 w-full rounded-2xl" />
    </div>
  );
}

export function MyEventsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const page = parsePage(searchParams.get('page'));
  const [deleteTarget, setDeleteTarget] = useState<SerializedEvent | null>(null);

  const queryString = buildQuery({ page, limit: PAGE_LIMIT });
  const myEventsQuery = useQuery({
    queryKey: ['events', 'my-events', { page }],
    queryFn: () => api.get<SerializedEvent[]>(`/events/my-events${queryString}`),
    placeholderData: keepPreviousData,
    staleTime: 15_000,
  });

  const events = myEventsQuery.data?.data ?? EMPTY_EVENTS;
  const meta = myEventsQuery.data?.meta as PaginationMeta | undefined;
  const total = meta?.total ?? 0;
  const totalPages = Math.max(1, meta?.totalPages ?? 1);
  const isLoading = myEventsQuery.isPending;
  const isRefreshing = myEventsQuery.isFetching && !myEventsQuery.isPending;

  // If deleting the last item on a page empties it, step back to the last valid page.
  useEffect(() => {
    if (meta && meta.totalPages > 0 && page > meta.totalPages) {
      setSearchParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          next.set('page', String(meta.totalPages));
          return next;
        },
        { replace: true },
      );
    }
  }, [meta, page, setSearchParams]);

  function goToPage(next: number) {
    setSearchParams(
      (previous) => {
        const params = new URLSearchParams(previous);
        if (next <= 1) params.delete('page');
        else params.set('page', String(next));
        return params;
      },
      { replace: true },
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const pageNumbers = Array.from({ length: totalPages }, (_, index) => index + 1).filter(
    (item) => item === 1 || item === totalPages || Math.abs(item - page) <= 1,
  );

  return (
    <div className="pb-10">
      <div className="landing-pattern border-b border-maroon-900/8">
        <div className="mx-auto flex max-w-6xl flex-col gap-5 px-4 pb-8 pt-8 sm:flex-row sm:items-end sm:justify-between sm:px-6 sm:pb-10 sm:pt-10">
          <div>
            <span className="text-xs font-bold uppercase tracking-[0.18em] text-saffron-700">Your account</span>
            <h1 className="mt-2 font-display text-3xl font-bold leading-tight text-maroon-950 sm:text-4xl">My updates</h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-soft sm:text-base">
              Every celebration you have shared, including ended and removed ones. Edit details, swap photos or remove
              an update from public view.
            </p>
          </div>
          <Button asChild size="lg" className="w-full shrink-0 sm:w-auto">
            <Link to="/add">
              <Plus className="size-5" aria-hidden="true" /> Add an update
            </Link>
          </Button>
        </div>
      </div>

      <div className="mx-auto max-w-6xl space-y-6 px-4 pt-8 sm:px-6 sm:pt-10">
        <KarmaSummaryCard />
        <section aria-live="polite">
        {isLoading ? (
          <>
            <div className="mb-5 flex items-center gap-2 text-sm font-semibold text-ink-soft">
              <RefreshCw className="size-4 animate-spin text-maroon-700" aria-hidden="true" /> Loading your updates…
            </div>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 3 }, (_, index) => (
                <MyEventSkeleton key={index} />
              ))}
            </div>
          </>
        ) : myEventsQuery.isError ? (
          <div className="rounded-3xl border border-red-200 bg-red-50/70 px-5 py-12 text-center">
            <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-red-100 text-red-700">
              <AlertCircle className="size-7" aria-hidden="true" />
            </span>
            <h2 className="mt-4 font-display text-2xl font-semibold text-maroon-900">Could not load your updates</h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-ink-soft">
              {errorMessage(myEventsQuery.error, 'Please check your connection and try again.')}
            </p>
            <Button className="mt-5" onClick={() => void myEventsQuery.refetch()}>
              <RefreshCw className="size-4" aria-hidden="true" /> Try again
            </Button>
          </div>
        ) : events.length === 0 ? (
          <div className="rounded-3xl border-2 border-dashed border-maroon-900/15 bg-cream-50 px-5 py-12 text-center sm:py-16">
            <span className="mx-auto grid size-16 place-items-center rounded-3xl bg-saffron-100 text-saffron-700">
              <CalendarPlus className="size-8" aria-hidden="true" />
            </span>
            <h2 className="mt-4 font-display text-2xl font-semibold text-maroon-900 sm:text-3xl">
              You haven’t shared any celebrations yet
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-ink-soft">
              Know about a bhandara, wedding, reception or sangeet nearby? Share it with the community — it only takes a
              couple of minutes.
            </p>
            <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
              <Button asChild size="lg">
                <Link to="/add">
                  <Plus className="size-4.5" aria-hidden="true" /> Share your first update
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link to="/explore">Explore nearby celebrations</Link>
              </Button>
            </div>
          </div>
        ) : (
          <>
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-2xl font-semibold text-maroon-900">
                  {total} {total === 1 ? 'update' : 'updates'} shared
                </h2>
                <p className="mt-1 text-sm text-ink-soft">Newest first. Ended updates stay here for your records.</p>
              </div>
              {isRefreshing ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-maroon-700">
                  <RefreshCw className="size-3.5 animate-spin" aria-hidden="true" /> Updating…
                </span>
              ) : null}
            </div>

            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {events.map((event) => {
                const isRemoved = event.status === 'REMOVED';
                return (
                  <div key={event.id} className="flex h-full flex-col gap-2">
                    <EventCard event={event} className="h-auto flex-1" />
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-maroon-900/10 bg-cream-50 px-3.5 py-2.5 shadow-card">
                      <div className="flex items-center gap-2">
                        <StatusBadge status={event.status} />
                        <span className="text-[11px] font-semibold text-ink-muted">
                          Shared {formatRelative(event.createdAt)}
                        </span>
                      </div>
                      {!isRemoved ? (
                        <div className="flex items-center gap-1">
                          <Button asChild variant="ghost" size="sm">
                            <Link to={`/events/${event.id}/edit`} aria-label={`Edit ${event.eventName}`}>
                              <Pencil className="size-3.5" aria-hidden="true" /> Edit
                            </Link>
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-red-700 hover:bg-red-50 hover:text-red-800"
                            onClick={() => setDeleteTarget(event)}
                            aria-label={`Remove ${event.eventName}`}
                          >
                            <Trash2 className="size-3.5" aria-hidden="true" /> Remove
                          </Button>
                        </div>
                      ) : (
                        <span className="text-[11px] font-semibold text-red-700">Hidden from the community</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {totalPages > 1 ? (
              <nav className="mt-9 flex items-center justify-center gap-1.5" aria-label="Pagination">
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => goToPage(page - 1)}
                  disabled={page <= 1}
                  aria-label="Previous page"
                >
                  <ChevronLeft className="size-4" aria-hidden="true" />
                </Button>
                {pageNumbers.map((item, index) => {
                  const previous = pageNumbers[index - 1];
                  const gap = previous !== undefined && item - previous > 1;
                  return (
                    <span key={item} className="flex items-center gap-1.5">
                      {gap ? <span className="px-1 text-sm font-bold text-ink-muted">…</span> : null}
                      <button
                        type="button"
                        onClick={() => goToPage(item)}
                        aria-current={item === page ? 'page' : undefined}
                        aria-label={`Page ${item}`}
                        className={
                          item === page
                            ? 'grid size-10 place-items-center rounded-full bg-maroon-700 text-sm font-bold text-cream-50 shadow-sm focus-visible:outline-2 focus-visible:outline-saffron-500'
                            : 'grid size-10 place-items-center rounded-full border border-maroon-900/15 bg-cream-50 text-sm font-bold text-ink-soft transition-colors hover:border-maroon-500/50 hover:text-maroon-900 focus-visible:outline-2 focus-visible:outline-saffron-500'
                        }
                      >
                        {item}
                      </button>
                    </span>
                  );
                })}
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => goToPage(page + 1)}
                  disabled={page >= totalPages}
                  aria-label="Next page"
                >
                  <ChevronRight className="size-4" aria-hidden="true" />
                </Button>
              </nav>
            ) : null}
          </>
        )}
        </section>
      </div>

      {deleteTarget ? (
        <DeleteEventDialog
          open={Boolean(deleteTarget)}
          onOpenChange={(open) => {
            if (!open) setDeleteTarget(null);
          }}
          eventId={deleteTarget.id}
          eventName={deleteTarget.eventName}
          onDeleted={() => {
            setDeleteTarget(null);
            void myEventsQuery.refetch();
          }}
        />
      ) : null}
    </div>
  );
}
