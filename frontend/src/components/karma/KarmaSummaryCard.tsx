import { Link } from 'react-router-dom';
import { ArrowRight, Award, Heart, RefreshCw, Sparkles, TrendingUp, UsersRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { KarmaBadge } from '@/components/karma/KarmaBadge';
import { useAuth } from '@/hooks/auth-context';
import { useMyKarma } from '@/hooks/useMyKarma';
import { errorMessage } from '@/lib/api';
import { describeNextTier, getNextTierProgress } from '@/lib/karma';
import { formatCount } from '@/lib/utils';

/**
 * Signed-in karma overview for the account area (My updates).
 * Every number is derived and returned by the backend.
 */
export function KarmaSummaryCard({ className }: { className?: string }) {
  const { user } = useAuth();
  const query = useMyKarma();

  if (!user) return null;

  if (query.isPending) {
    return (
      <section
        aria-label="Your community karma"
        className={`rounded-3xl border border-maroon-900/10 bg-cream-50 p-5 shadow-card sm:p-6 ${className ?? ''}`}
      >
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-3">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-10 w-28" />
            <Skeleton className="h-6 w-24 rounded-full" />
          </div>
          <div className="w-full max-w-sm space-y-2.5">
            <Skeleton className="h-3.5 w-48" />
            <Skeleton className="h-2.5 w-full rounded-full" />
            <Skeleton className="h-3.5 w-36" />
          </div>
        </div>
      </section>
    );
  }

  if (query.isError || !query.data) {
    return (
      <section
        aria-label="Your community karma"
        className={`flex flex-col gap-3 rounded-3xl border border-red-200 bg-red-50/70 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6 ${className ?? ''}`}
      >
        <div className="flex items-start gap-2.5 text-sm text-red-900">
          <Award className="mt-0.5 size-5 shrink-0 text-red-700" aria-hidden="true" />
          <div>
            <p className="font-bold">Could not load your karma right now</p>
            <p className="mt-0.5 text-xs leading-relaxed text-red-800/85">
              {errorMessage(query.error, 'Your karma is safe — please try again in a moment.')}
            </p>
          </div>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="w-fit shrink-0 border-red-300 bg-cream-50 text-red-900 hover:bg-red-100"
          onClick={() => void query.refetch()}
        >
          <RefreshCw className="size-3.5" aria-hidden="true" /> Try again
        </Button>
      </section>
    );
  }

  const { karma, updatesCount, rank, totalRanked, badge, nextBadge } = query.data;
  const progress = getNextTierProgress(karma, badge, nextBadge);
  const nextTierText = describeNextTier(karma, badge, nextBadge);

  return (
    <section
      aria-labelledby="my-karma-heading"
      className={`overflow-hidden rounded-3xl border border-maroon-900/10 bg-cream-50 shadow-card ${className ?? ''}`}
    >
      <div className="grid gap-5 p-5 sm:p-6 lg:grid-cols-[1.25fr_1fr] lg:gap-8">
        <div>
          <div className="flex items-center gap-2">
            <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-saffron-100 text-saffron-700">
              <Sparkles className="size-5" aria-hidden="true" />
            </span>
            <div>
              <h2 id="my-karma-heading" className="font-display text-xl font-semibold text-maroon-900">
                Your community karma
              </h2>
              <p className="text-xs font-medium text-ink-muted">
                Earned from valid upvotes on the updates you share.
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-end gap-x-3 gap-y-2">
            <p className="font-display text-4xl font-bold leading-none text-maroon-800 tabular-nums">
              {formatCount(karma)}
            </p>
            <p className="pb-0.5 text-sm font-semibold text-ink-soft">
              karma {karma === 1 ? 'point' : 'points'}
            </p>
            <KarmaBadge badge={badge} className="mb-0.5" />
          </div>

          <div className="mt-4 max-w-md">
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs font-semibold text-ink-soft">
              <span className="inline-flex items-center gap-1.5">
                <TrendingUp className="size-3.5 text-maroon-600" aria-hidden="true" />
                {nextTierText}
              </span>
              {progress ? <span className="tabular-nums text-ink-muted">{progress.percent}%</span> : null}
            </div>
            <div
              role="progressbar"
              aria-label="Progress to your next karma tier"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress?.percent ?? 100}
              className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-cream-200"
            >
              <div
                className="h-full rounded-full bg-gradient-to-r from-saffron-400 to-maroon-600 transition-[width] duration-500"
                style={{ width: `${progress?.percent ?? 100}%` }}
              />
            </div>
            <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-relaxed text-ink-muted">
              <Heart className="mt-0.5 size-3 shrink-0 text-maroon-500" aria-hidden="true" />
              Each valid upvote adds 1 karma point. Self-upvotes never count, and removing an upvote or update reverses
              points.
            </p>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 lg:content-start">
          <div className="rounded-2xl border border-maroon-900/10 bg-cream-100/60 px-4 py-3.5">
            <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              <Award className="size-3.5 text-maroon-600" aria-hidden="true" /> Leaderboard rank
            </p>
            {rank !== null ? (
              <p className="mt-1 text-sm font-bold text-maroon-900">
                <span className="font-display text-2xl font-bold tabular-nums">#{formatCount(rank)}</span>{' '}
                <span className="font-medium text-ink-soft">
                  of {formatCount(totalRanked)} ranked {totalRanked === 1 ? 'contributor' : 'contributors'}
                </span>
              </p>
            ) : (
              <p className="mt-1 text-sm font-bold text-maroon-900">
                Not ranked yet
                <span className="block text-xs font-medium leading-relaxed text-ink-soft">
                  Your first valid upvote puts you on the board.
                </span>
              </p>
            )}
          </div>

          <div className="rounded-2xl border border-maroon-900/10 bg-cream-100/60 px-4 py-3.5">
            <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              <UsersRound className="size-3.5 text-maroon-600" aria-hidden="true" /> Updates contributed
            </p>
            <p className="mt-1 text-sm font-bold text-maroon-900">
              <span className="font-display text-2xl font-bold tabular-nums">{formatCount(updatesCount)}</span>{' '}
              <span className="font-medium text-ink-soft">{updatesCount === 1 ? 'update shared' : 'updates shared'}</span>
            </p>
          </div>

          <Button asChild variant="secondary" size="sm" className="w-full sm:col-span-2 lg:col-span-1">
            <Link to="/leaderboard">
              View the leaderboard <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
