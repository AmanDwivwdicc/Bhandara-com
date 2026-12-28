import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  Award,
  ChevronLeft,
  ChevronRight,
  Crown,
  Heart,
  LogIn,
  Medal,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trophy,
  Undo2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { KarmaBadge } from '@/components/karma/KarmaBadge';
import { useAuth } from '@/hooks/auth-context';
import { useMyKarma } from '@/hooks/useMyKarma';
import { api, buildQuery, errorMessage } from '@/lib/api';
import { KARMA_TIER_STYLES, resolveProfileImageUrl } from '@/lib/karma';
import { cn, formatCount, initials } from '@/lib/utils';
import type { LeaderboardEntry, MyKarma, PaginationMeta } from '@/types/api';

const PAGE_LIMIT = 10;
const EMPTY_ENTRIES: LeaderboardEntry[] = [];

function parsePage(value: string | null): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) return 1;
  return parsed;
}

function LeaderboardAvatar({
  name,
  image,
  className,
}: {
  name: string;
  image: string | null;
  className?: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const resolved = resolveProfileImageUrl(image);
  const showImage = Boolean(resolved && failedSrc !== resolved);

  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid shrink-0 place-items-center overflow-hidden rounded-full bg-maroon-700 font-bold text-cream-50',
        className,
      )}
    >
      {showImage && resolved ? (
        <img
          src={resolved}
          alt=""
          loading="lazy"
          className="size-full object-cover"
          onError={() => setFailedSrc(resolved)}
        />
      ) : (
        <span>{initials(name)}</span>
      )}
    </span>
  );
}

function YouChip() {
  return (
    <span className="inline-flex items-center rounded-full bg-maroon-700 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-cream-50">
      You
    </span>
  );
}

function PodiumSkeleton() {
  return (
    <div className="grid gap-4 md:grid-cols-3 md:items-end" aria-hidden="true">
      <div className="order-2 rounded-3xl border border-maroon-900/10 bg-cream-50 p-6 shadow-card md:order-1">
        <Skeleton className="mx-auto size-16 rounded-full" />
        <Skeleton className="mx-auto mt-3 h-5 w-32" />
        <Skeleton className="mx-auto mt-2 h-5 w-20 rounded-full" />
        <Skeleton className="mx-auto mt-4 h-9 w-16" />
      </div>
      <div className="order-1 rounded-3xl border border-saffron-300 bg-saffron-50/60 p-6 shadow-card md:order-2 md:pb-8">
        <Skeleton className="mx-auto size-20 rounded-full" />
        <Skeleton className="mx-auto mt-3 h-6 w-36" />
        <Skeleton className="mx-auto mt-2 h-5 w-20 rounded-full" />
        <Skeleton className="mx-auto mt-4 h-10 w-20" />
      </div>
      <div className="order-3 rounded-3xl border border-maroon-900/10 bg-cream-50 p-6 shadow-card">
        <Skeleton className="mx-auto size-16 rounded-full" />
        <Skeleton className="mx-auto mt-3 h-5 w-32" />
        <Skeleton className="mx-auto mt-2 h-5 w-20 rounded-full" />
        <Skeleton className="mx-auto mt-4 h-9 w-16" />
      </div>
    </div>
  );
}

function RowSkeleton() {
  return (
    <li className="flex items-center gap-3 rounded-2xl border border-maroon-900/10 bg-cream-50 px-4 py-3.5 shadow-card">
      <Skeleton className="h-6 w-8 shrink-0" />
      <Skeleton className="size-10 shrink-0 rounded-full" />
      <div className="min-w-0 flex-1 space-y-1.5">
        <Skeleton className="h-4 w-36" />
        <Skeleton className="h-5 w-20 rounded-full" />
      </div>
      <Skeleton className="h-8 w-12 shrink-0" />
    </li>
  );
}

interface PodiumCardProps {
  entry: LeaderboardEntry;
  position: number;
}

const PODIUM_ORDER: Record<number, string> = {
  1: 'md:order-2',
  2: 'md:order-1',
  3: 'md:order-3',
};

function PodiumCard({ entry, position }: PodiumCardProps) {
  const isFirst = position === 1;
  const tierStyle = KARMA_TIER_STYLES[entry.badge.key] ?? KARMA_TIER_STYLES.BACHELOR_I;

  return (
    <li
      className={cn(
        'relative flex w-full flex-col items-center rounded-3xl border px-5 pb-5 pt-6 text-center shadow-card transition-shadow hover:shadow-soft md:flex-1',
        isFirst
          ? 'border-saffron-300 bg-gradient-to-b from-saffron-50 via-cream-50 to-cream-50 pb-6 pt-8 ring-2 ring-saffron-200/80'
          : 'border-maroon-900/10 bg-cream-50',
        entry.isViewer && 'ring-2 ring-maroon-500',
        PODIUM_ORDER[position],
      )}
    >
      <span
        className={cn(
          'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider',
          isFirst
            ? 'bg-gradient-to-r from-saffron-400 to-maroon-600 text-cream-50 shadow-sm'
            : position === 2
              ? 'bg-stone-200 text-stone-700'
              : 'bg-amber-200 text-amber-900',
        )}
      >
        {isFirst ? (
          <Crown className="size-3.5" aria-hidden="true" />
        ) : (
          <Medal className="size-3.5" aria-hidden="true" />
        )}
        Rank #{entry.rank}
      </span>

      <LeaderboardAvatar
        name={entry.name}
        image={entry.profileImage}
        className={cn(
          'mt-3.5 rounded-full font-display font-bold ring-4 ring-offset-2 ring-offset-cream-50',
          isFirst ? 'size-20 text-2xl' : 'size-16 text-xl',
          tierStyle.avatarRingClass,
        )}
      />

      <p className="mt-3 flex max-w-full flex-wrap items-center justify-center gap-x-2 gap-y-1">
        <span className={cn('break-words font-display font-bold text-maroon-950', isFirst ? 'text-2xl' : 'text-xl')}>
          {entry.name}
        </span>
        {entry.isViewer ? <YouChip /> : null}
      </p>
      <KarmaBadge badge={entry.badge} className="mt-2" />

      <div className="mt-3.5">
        <p
          className={cn(
            'font-display font-bold leading-none text-maroon-800 tabular-nums',
            isFirst ? 'text-4xl' : 'text-3xl',
          )}
        >
          {formatCount(entry.karma)}
        </p>
        <p className="mt-1 text-[11px] font-bold uppercase tracking-wider text-ink-muted">Karma points</p>
      </div>

      <p className="mt-2.5 text-xs font-semibold text-ink-soft">
        {formatCount(entry.updatesCount)} {entry.updatesCount === 1 ? 'update' : 'updates'} contributed
      </p>
    </li>
  );
}

function LeaderboardRow({ entry }: { entry: LeaderboardEntry }) {
  return (
    <li
      className={cn(
        'flex items-center gap-3 rounded-2xl border bg-cream-50 px-3.5 py-3.5 shadow-card transition-shadow sm:gap-4 sm:px-5',
        entry.isViewer
          ? 'border-maroon-300 bg-saffron-50/70 ring-1 ring-maroon-200'
          : 'border-maroon-900/10 hover:shadow-soft',
      )}
      aria-label={`Rank ${entry.rank}: ${entry.name}, ${formatCount(entry.karma)} karma`}
    >
      <span className="w-9 shrink-0 text-center font-display text-lg font-bold text-maroon-700 tabular-nums sm:w-11 sm:text-xl">
        #{entry.rank}
      </span>
      <LeaderboardAvatar name={entry.name} image={entry.profileImage} className="size-10 shrink-0 text-sm sm:size-11" />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="truncate text-sm font-bold text-maroon-950 sm:text-base">{entry.name}</span>
          {entry.isViewer ? <YouChip /> : null}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
          <KarmaBadge badge={entry.badge} size="xs" />
          <span className="text-[11px] font-semibold text-ink-muted sm:hidden">
            {formatCount(entry.updatesCount)} {entry.updatesCount === 1 ? 'update' : 'updates'}
          </span>
        </div>
      </div>
      <div className="shrink-0 text-right">
        <p className="font-display text-xl font-bold leading-none text-maroon-900 tabular-nums sm:text-2xl">
          {formatCount(entry.karma)}
        </p>
        <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-ink-muted">Karma</p>
      </div>
      <div className="hidden w-16 shrink-0 text-right sm:block">
        <p className="font-display text-xl font-bold leading-none text-maroon-900 tabular-nums sm:text-2xl">
          {formatCount(entry.updatesCount)}
        </p>
        <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-ink-muted">Updates</p>
      </div>
    </li>
  );
}

function YourStanding() {
  const { user, openAuthDialog } = useAuth();
  const query = useMyKarma();

  if (!user) {
    return (
      <div className="flex flex-col gap-4 rounded-3xl border border-maroon-900/10 bg-cream-50 p-5 shadow-card sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-saffron-100 text-saffron-700">
            <Trophy className="size-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-display text-xl font-semibold text-maroon-900">Want to see your name here?</h2>
            <p className="mt-1 max-w-xl text-sm leading-relaxed text-ink-soft">
              Log in or join free to track your karma. Every valid upvote on a celebration you share adds 1 point to
              your total.
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
          <Button variant="outline" onClick={() => openAuthDialog('login')}>
            <LogIn className="size-4" aria-hidden="true" /> Log in
          </Button>
          <Button onClick={() => openAuthDialog('register')}>Join free</Button>
        </div>
      </div>
    );
  }

  if (query.isPending) {
    return (
      <div
        aria-label="Your standing"
        className="flex items-center gap-4 rounded-3xl border border-maroon-900/10 bg-cream-50 p-5 shadow-card sm:p-6"
      >
        <Skeleton className="size-11 shrink-0 rounded-2xl" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-3.5 w-64 max-w-full" />
        </div>
        <Skeleton className="hidden h-9 w-28 rounded-full sm:block" />
      </div>
    );
  }

  if (query.isError || !query.data) {
    return (
      <div className="flex flex-col gap-3 rounded-3xl border border-red-200 bg-red-50/70 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex items-start gap-2.5 text-sm text-red-900">
          <AlertCircle className="mt-0.5 size-5 shrink-0 text-red-700" aria-hidden="true" />
          <div>
            <p className="font-bold">Could not load your standing right now</p>
            <p className="mt-0.5 text-xs leading-relaxed text-red-800/85">
              {errorMessage(query.error, 'Please try again in a moment.')}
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
      </div>
    );
  }

  const data: MyKarma = query.data;

  return (
    <div className="flex flex-col gap-4 rounded-3xl border border-maroon-900/10 bg-cream-50 p-5 shadow-card sm:flex-row sm:items-center sm:justify-between sm:p-6">
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-saffron-100 text-saffron-700">
          <Trophy className="size-5" aria-hidden="true" />
        </span>
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">Your standing</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 font-display text-xl font-semibold text-maroon-900">
            {data.rank !== null ? (
              <span>
                Rank #{formatCount(data.rank)}{' '}
                <span className="font-sans text-sm font-medium text-ink-soft">
                  of {formatCount(data.totalRanked)} ranked{' '}
                  {data.totalRanked === 1 ? 'contributor' : 'contributors'}
                </span>
              </span>
            ) : (
              <span>Not ranked yet</span>
            )}
            <KarmaBadge badge={data.badge} size="xs" />
          </p>
          <p className="mt-1 text-sm text-ink-soft">
            <span className="font-bold text-maroon-900">{formatCount(data.karma)}</span>{' '}
            {data.karma === 1 ? 'karma point' : 'karma points'} ·{' '}
            <span className="font-bold text-maroon-900">{formatCount(data.updatesCount)}</span>{' '}
            {data.updatesCount === 1 ? 'update' : 'updates'} shared
            {data.rank === null ? ' · Your first valid upvote puts you on the board.' : ''}
          </p>
        </div>
      </div>
      <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
        <Button asChild variant="outline" size="sm">
          <Link to="/my-events">View my karma</Link>
        </Button>
        <Button asChild size="sm">
          <Link to="/add">
            <Plus className="size-4" aria-hidden="true" /> Share an update
          </Link>
        </Button>
      </div>
    </div>
  );
}

export function LeaderboardPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const page = parsePage(searchParams.get('page'));

  const queryString = buildQuery({ page, limit: PAGE_LIMIT });
  const leaderboardQuery = useQuery({
    queryKey: ['leaderboard', 'list', { page, limit: PAGE_LIMIT }],
    queryFn: () => api.get<LeaderboardEntry[]>(`/leaderboard${queryString}`),
    placeholderData: keepPreviousData,
    staleTime: 15_000,
  });

  const entries = leaderboardQuery.data?.data ?? EMPTY_ENTRIES;
  const meta = leaderboardQuery.data?.meta as PaginationMeta | undefined;
  const total = meta?.total ?? 0;
  const totalPages = Math.max(1, meta?.totalPages ?? 1);
  const isLoading = leaderboardQuery.isPending;
  const isRefreshing = leaderboardQuery.isFetching && !leaderboardQuery.isPending;

  // If ranks shift and the current page no longer exists, step back to the last valid page.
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

  // Only present ranks 1-3 as a podium when the loaded data really belongs to page 1.
  // This avoids briefly showing a later page's rows as podium entries during pagination.
  const showPodium = page === 1 && entries.length > 0 && entries[0]?.rank === 1;
  const podiumEntries = showPodium ? entries.slice(0, 3) : [];
  const listEntries = showPodium ? entries.slice(3) : entries;
  const rangeStart = total === 0 ? 0 : (page - 1) * PAGE_LIMIT + 1;
  const rangeEnd = total === 0 ? 0 : Math.min(total, (page - 1) * PAGE_LIMIT + entries.length);

  const pageNumbers = Array.from({ length: totalPages }, (_, index) => index + 1).filter(
    (item) => item === 1 || item === totalPages || Math.abs(item - page) <= 1,
  );

  return (
    <div className="pb-10">
      <div className="landing-pattern border-b border-maroon-900/8">
        <div className="mx-auto max-w-6xl px-4 pb-8 pt-8 sm:px-6 sm:pb-10 sm:pt-10">
          <span className="text-xs font-bold uppercase tracking-[0.18em] text-saffron-700">Community karma</span>
          <h1 className="mt-2 font-display text-3xl font-bold leading-tight text-maroon-950 sm:text-4xl">
            Leaderboard
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-soft sm:text-base">
            The community earn karma every time someone upvotes a celebration they shared. Climb the ranks from
            Bachelor to Bhoj Raj — and help more people discover the next bhandara.
          </p>
          <ul className="mt-5 flex flex-wrap gap-2 text-xs font-semibold text-maroon-900">
            <li className="inline-flex items-center gap-1.5 rounded-full border border-maroon-900/10 bg-cream-50 px-3 py-1.5 shadow-sm">
              <Heart className="size-3.5 text-maroon-600" aria-hidden="true" /> 1 valid upvote = 1 karma point
            </li>
            <li className="inline-flex items-center gap-1.5 rounded-full border border-maroon-900/10 bg-cream-50 px-3 py-1.5 shadow-sm">
              <ShieldCheck className="size-3.5 text-maroon-600" aria-hidden="true" /> Self-upvotes never count
            </li>
            <li className="inline-flex items-center gap-1.5 rounded-full border border-maroon-900/10 bg-cream-50 px-3 py-1.5 shadow-sm">
              <Undo2 className="size-3.5 text-maroon-600" aria-hidden="true" /> Removed upvotes or updates reverse points
            </li>
          </ul>
        </div>
      </div>

      <div className="mx-auto max-w-6xl space-y-8 px-4 pt-8 sm:px-6 sm:pt-10">
        <YourStanding />

        <section aria-labelledby="leaderboard-heading" aria-live="polite" aria-busy={isLoading}>
          <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 id="leaderboard-heading" className="flex items-center gap-2 font-display text-2xl font-semibold text-maroon-900">
                <Award className="size-6 text-saffron-600" aria-hidden="true" />
                Top contributors
              </h2>
              {!isLoading && !leaderboardQuery.isError && total > 0 ? (
                <p className="mt-1 text-sm text-ink-soft">
                  Ranked by karma points, then updates shared. Ties go to the earlier contributor.
                </p>
              ) : null}
            </div>
            {isRefreshing ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-maroon-700">
                <RefreshCw className="size-3.5 animate-spin" aria-hidden="true" /> Updating…
              </span>
            ) : null}
          </div>

          {isLoading ? (
            <>
              <span className="sr-only">Loading leaderboard…</span>
              <PodiumSkeleton />
              <ul className="mt-6 space-y-2.5" aria-hidden="true">
                {Array.from({ length: 4 }, (_, index) => (
                  <RowSkeleton key={index} />
                ))}
              </ul>
            </>
          ) : leaderboardQuery.isError ? (
            <div className="rounded-3xl border border-red-200 bg-red-50/70 px-5 py-12 text-center">
              <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-red-100 text-red-700">
                <AlertCircle className="size-7" aria-hidden="true" />
              </span>
              <h2 className="mt-4 font-display text-2xl font-semibold text-maroon-900">Could not load the leaderboard</h2>
              <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-ink-soft">
                {errorMessage(leaderboardQuery.error, 'Please check your connection and try again.')}
              </p>
              <Button className="mt-5" onClick={() => void leaderboardQuery.refetch()}>
                <RefreshCw className="size-4" aria-hidden="true" /> Try again
              </Button>
            </div>
          ) : entries.length === 0 ? (
            <div className="rounded-3xl border-2 border-dashed border-maroon-900/15 bg-cream-50 px-5 py-12 text-center sm:py-16">
              <span className="mx-auto grid size-16 place-items-center rounded-3xl bg-saffron-100 text-saffron-700">
                <Sparkles className="size-8" aria-hidden="true" />
              </span>
              <h2 className="mt-4 font-display text-2xl font-semibold text-maroon-900 sm:text-3xl">
                No karma on the board yet
              </h2>
              <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-ink-soft">
                The leaderboard fills up as the community upvotes celebrations shared here. Share an update or explore
                nearby — the first contributors are yet to be crowned.
              </p>
              <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
                <Button asChild size="lg">
                  <Link to="/add">
                    <Plus className="size-4.5" aria-hidden="true" /> Share an update
                  </Link>
                </Button>
                <Button asChild size="lg" variant="outline">
                  <Link to="/explore">Explore nearby celebrations</Link>
                </Button>
              </div>
            </div>
          ) : (
            <>
              {showPodium ? (
                <ol
                  aria-label="Top three contributors"
                  className="flex flex-col items-center gap-4 md:flex-row md:items-end md:justify-center"
                >
                  {podiumEntries.map((entry) => (
                    <PodiumCard key={entry.id} entry={entry} position={entry.rank} />
                  ))}
                </ol>
              ) : null}

              {listEntries.length > 0 ? (
                <div className={showPodium ? 'mt-7' : undefined}>
                  {showPodium ? (
                    <h3 className="mb-3 text-xs font-bold uppercase tracking-[0.16em] text-ink-muted">
                      Ranks {listEntries[0]?.rank}–{listEntries[listEntries.length - 1]?.rank}
                    </h3>
                  ) : null}
                  <ol aria-label="Leaderboard rankings" className="space-y-2.5">
                    {listEntries.map((entry) => (
                      <LeaderboardRow key={entry.id} entry={entry} />
                    ))}
                  </ol>
                </div>
              ) : null}

              <div className="mt-7 flex flex-col items-center justify-between gap-3 sm:flex-row">
                <p className="text-xs font-semibold text-ink-muted">
                  Showing {formatCount(rangeStart)}–{formatCount(rangeEnd)} of {formatCount(total)}{' '}
                  {total === 1 ? 'contributor' : 'contributors'}
                </p>
                {totalPages > 1 ? (
                  <nav className="flex items-center justify-center gap-1.5" aria-label="Pagination">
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
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
