import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, ArrowLeft, LockKeyhole, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EventForm } from '@/components/events/EventForm';
import { ApiError, api, errorMessage } from '@/lib/api';
import type { SerializedEvent } from '@/types/api';

function EditSkeleton() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
      <Skeleton className="h-5 w-32" />
      <Skeleton className="mt-5 h-10 w-2/3" />
      <Skeleton className="mt-3 h-4 w-1/2" />
      <div className="mt-8 space-y-4 rounded-3xl border border-maroon-900/10 bg-cream-50 p-6">
        <Skeleton className="h-12 w-full rounded-xl" />
        <div className="grid gap-4 sm:grid-cols-2">
          <Skeleton className="h-12 w-full rounded-xl" />
          <Skeleton className="h-12 w-full rounded-xl" />
        </div>
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-32 w-full rounded-2xl" />
        <Skeleton className="h-12 w-40 rounded-full" />
      </div>
    </div>
  );
}

export function EditEventPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const eventQuery = useQuery({
    queryKey: ['events', 'detail', id],
    queryFn: async () => {
      const response = await api.get<SerializedEvent>(`/events/${id}`);
      return response.data;
    },
    enabled: Boolean(id),
    retry: false,
  });

  if (eventQuery.isPending) return <EditSkeleton />;

  if (eventQuery.isError || !eventQuery.data) {
    const error = eventQuery.error;
    const notFound = error instanceof ApiError && (error.status === 404 || error.status === 400);
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center sm:px-6 sm:py-24">
        <span className="mx-auto grid size-16 place-items-center rounded-3xl bg-maroon-100 text-maroon-700">
          {notFound ? <LockKeyhole className="size-8" aria-hidden="true" /> : <AlertCircle className="size-8" aria-hidden="true" />}
        </span>
        <h1 className="mt-5 font-display text-3xl font-semibold text-maroon-950">
          {notFound ? 'This update can no longer be edited' : 'Could not load this update'}
        </h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-ink-soft sm:text-base">
          {notFound
            ? 'It may have been removed, or the link might be incorrect.'
            : errorMessage(error, 'Please check your connection and try again.')}
        </p>
        <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
          {!notFound ? (
            <Button onClick={() => void eventQuery.refetch()}>
              <RefreshCw className="size-4" aria-hidden="true" /> Try again
            </Button>
          ) : null}
          <Button asChild variant={notFound ? 'default' : 'outline'}>
            <Link to="/my-events">Go to my updates</Link>
          </Button>
        </div>
      </div>
    );
  }

  const event = eventQuery.data;

  if (!event.isOwner) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center sm:px-6 sm:py-24">
        <span className="mx-auto grid size-16 place-items-center rounded-3xl bg-maroon-100 text-maroon-700">
          <LockKeyhole className="size-8" aria-hidden="true" />
        </span>
        <h1 className="mt-5 font-display text-3xl font-semibold text-maroon-950">Only the organizer can edit this update</h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-ink-soft sm:text-base">
          This celebration was shared by someone else. If something is wrong with it, you can open the update and report
          it to the moderation team.
        </p>
        <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
          <Button asChild>
            <Link to={`/events/${event.id}`}>View the update</Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/my-events">My updates</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="pb-10">
      <div className="landing-pattern border-b border-maroon-900/8">
        <div className="mx-auto max-w-4xl px-4 pb-8 pt-6 sm:px-6 sm:pb-10 sm:pt-8">
          <Link
            to={`/events/${event.id}`}
            className="inline-flex items-center gap-1.5 rounded-full px-2 py-1.5 text-sm font-bold text-maroon-700 transition-colors hover:bg-maroon-700/8 hover:text-maroon-950"
          >
            <ArrowLeft className="size-4" aria-hidden="true" /> Back to update
          </Link>
          <span className="mt-5 block text-xs font-bold uppercase tracking-[0.18em] text-saffron-700">Edit update</span>
          <h1 className="mt-2 font-display text-3xl font-bold leading-tight text-maroon-950 sm:text-4xl">
            Update “{event.eventName}”
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-soft sm:text-base">
            Change only what you need. Leave a field untouched to keep it as it is. If you change the date to a future
            time, an ended celebration becomes active again automatically.
          </p>
        </div>
      </div>

      <div className="mx-auto max-w-4xl px-4 pt-8 sm:px-6 sm:pt-10">
        <div className="rounded-3xl border border-maroon-900/10 bg-cream-50 p-5 shadow-card sm:p-7">
          <EventForm
            mode="edit"
            eventType={event.eventType}
            initialEvent={event}
            allowCategoryChange
            onSuccess={(saved) => {
              toast.success('Changes saved.');
              navigate(`/events/${saved.id}`, { replace: true });
            }}
            onCancel={() => navigate(`/events/${event.id}`)}
          />
        </div>
      </div>
    </div>
  );
}
