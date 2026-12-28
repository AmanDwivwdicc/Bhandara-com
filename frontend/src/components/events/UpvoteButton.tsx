import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Heart } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/auth-context';
import { ApiError, api } from '@/lib/api';
import { patchEventInCaches } from '@/lib/eventCache';
import { cn, formatCount } from '@/lib/utils';
import type { UpvoteState } from '@/types/api';

interface UpvoteButtonProps {
  eventId: string;
  count: number;
  upvoted: boolean;
  size?: 'sm' | 'md' | 'lg';
  disabled?: boolean;
  className?: string;
}

/**
 * Real, auth-only upvote toggle. One upvote per user (enforced by the API's unique index);
 * clicking again removes the upvote. Counts come only from the API — never faked locally.
 */
export function UpvoteButton({ eventId, count, upvoted, size = 'sm', disabled = false, className }: UpvoteButtonProps) {
  const { user, requireAuth } = useAuth();
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: async (currentlyUpvoted: boolean): Promise<UpvoteState> => {
      const response = currentlyUpvoted
        ? await api.delete<UpvoteState>(`/events/${eventId}/upvote`)
        : await api.post<UpvoteState>(`/events/${eventId}/upvote`);
      return response.data;
    },
    onMutate: async (currentlyUpvoted) => {
      await queryClient.cancelQueries({ queryKey: ['events'] });
      const previous = queryClient.getQueriesData({ queryKey: ['events'] });
      patchEventInCaches(queryClient, eventId, (event) => ({
        hasUpvoted: !currentlyUpvoted,
        upvoteCount: Math.max(0, event.upvoteCount + (currentlyUpvoted ? -1 : 1)),
      }));
      return { previous };
    },
    onError: (error, _currentlyUpvoted, context) => {
      if (context?.previous) {
        for (const [queryKey, data] of context.previous) {
          queryClient.setQueryData(queryKey, data);
        }
      }
      if (error instanceof ApiError && error.code === 'ALREADY_UPVOTED') {
        toast.info('You have already upvoted this celebration.');
      } else if (error instanceof ApiError && error.code === 'UPVOTE_NOT_FOUND') {
        toast.info('Your upvote was already removed.');
      } else if (error instanceof ApiError && error.code === 'EVENT_NOT_ACTIVE') {
        toast.error('This celebration has already ended, so it can no longer be upvoted.');
      } else {
        toast.error(error instanceof Error ? error.message : 'Could not save your upvote. Please try again.');
      }
    },
    onSuccess: (data) => {
      patchEventInCaches(queryClient, eventId, {
        hasUpvoted: data.upvoted,
        upvoteCount: data.upvoteCount,
      });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['events'] });
      // Karma and ranks derive from upvotes, so refresh them after every toggle.
      void queryClient.invalidateQueries({ queryKey: ['leaderboard'] });
    },
  });

  function handleClick(event: React.MouseEvent<HTMLButtonElement>) {
    event.preventDefault();
    event.stopPropagation();
    if (disabled || mutation.isPending) return;

    const run = () => mutation.mutate(upvoted);

    if (!user) {
      requireAuth(run, 'Log in to upvote this celebration. Upvotes are real — one per person, removable anytime.');
      return;
    }
    run();
  }

  const sizeClasses = {
    sm: 'h-9 gap-1.5 px-3 text-sm',
    md: 'h-10 gap-2 px-4 text-sm',
    lg: 'h-12 gap-2.5 px-5 text-base',
  }[size];

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={disabled || mutation.isPending}
      aria-pressed={upvoted}
      aria-label={upvoted ? `Remove your upvote (${count} upvotes)` : `Upvote this celebration (${count} upvotes)`}
      title={upvoted ? 'Remove your upvote' : 'Upvote this celebration'}
      className={cn(
        'relative z-10 inline-flex shrink-0 items-center justify-center rounded-full border font-bold transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron-500 active:scale-95 disabled:cursor-not-allowed disabled:opacity-60',
        upvoted
          ? 'border-maroon-700 bg-maroon-700 text-cream-50 shadow-[0_6px_16px_-8px_rgb(122_30_43/0.8)] hover:bg-maroon-800'
          : 'border-maroon-900/15 bg-cream-50 text-maroon-800 hover:border-maroon-500/60 hover:bg-maroon-50',
        sizeClasses,
        className,
      )}
    >
      <Heart
        className={cn(
          size === 'lg' ? 'size-5' : 'size-4',
          upvoted && 'fill-saffron-300 text-saffron-300',
          mutation.isPending && 'animate-pulse',
        )}
        aria-hidden="true"
      />
      <span className="tabular-nums">{formatCount(count)}</span>
      <span className="sr-only">{count === 1 ? 'upvote' : 'upvotes'}</span>
    </button>
  );
}
