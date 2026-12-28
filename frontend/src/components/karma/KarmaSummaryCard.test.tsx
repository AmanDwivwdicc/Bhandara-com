import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { KarmaSummaryCard } from '@/components/karma/KarmaSummaryCard';
import { loggedInAuth, makeAuthValue, TestProviders } from '@/test/render';
import type { MyKarma } from '@/types/api';

const BACHELOR_II = { key: 'BACHELOR_II' as const, label: 'Bachelor', minKarma: 10 };
const SADHU = { key: 'SADHU' as const, label: 'Sadhu', minKarma: 50 };
const BHOJ_RAJ = { key: 'BHOJ_RAJ' as const, label: 'Bhoj Raj', minKarma: 500 };

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function karmaResponse(overrides: Partial<MyKarma> = {}) {
  return jsonResponse({
    success: true,
    data: {
      karma: 30,
      updatesCount: 2,
      rank: 4,
      totalRanked: 10,
      badge: BACHELOR_II,
      nextBadge: SADHU,
      ...overrides,
    },
  });
}

function renderCard(auth = loggedInAuth()) {
  return render(
    <MemoryRouter>
      <TestProviders auth={auth}>
        <KarmaSummaryCard />
      </TestProviders>
    </MemoryRouter>,
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('KarmaSummaryCard', () => {
  it('shows server-provided karma, rank, updates and progress toward the next tier', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => karmaResponse());

    renderCard();

    expect(await screen.findByText('Your community karma')).toBeInTheDocument();
    expect(screen.getByText('30')).toBeInTheDocument();
    expect(screen.getByText('karma points')).toBeInTheDocument();
    expect(screen.getByText('Bachelor')).toBeInTheDocument();
    expect(screen.getByText('20 more points to reach Sadhu')).toBeInTheDocument();

    const progress = screen.getByRole('progressbar', { name: 'Progress to your next karma tier' });
    expect(progress).toHaveAttribute('aria-valuenow', '50');

    expect(screen.getByText('#4')).toBeInTheDocument();
    expect(screen.getByText(/of 10 ranked contributors/)).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('updates shared')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /View the leaderboard/ })).toHaveAttribute('href', '/leaderboard');

    expect(String(fetchSpy.mock.calls[0]?.[0])).toContain('/leaderboard/me');
    expect(screen.queryByText(/@/)).not.toBeInTheDocument();
  });

  it('explains the shared Bachelor tier without confusing the user', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      karmaResponse({
        karma: 9,
        updatesCount: 1,
        badge: { key: 'BACHELOR_I', label: 'Bachelor', minKarma: 0 },
        nextBadge: BACHELOR_II,
      }),
    );

    renderCard();

    expect(await screen.findByText('1 more point to unlock the next tier at 10 karma')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Progress to your next karma tier' })).toHaveAttribute(
      'aria-valuenow',
      '90',
    );
  });

  it('shows a top-tier message and a full progress bar at Bhoj Raj', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      karmaResponse({ karma: 520, updatesCount: 8, rank: 1, badge: BHOJ_RAJ, nextBadge: null }),
    );

    renderCard();

    expect(await screen.findByText('Top tier reached — Bhoj Raj!')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Progress to your next karma tier' })).toHaveAttribute(
      'aria-valuenow',
      '100',
    );
  });

  it('shows an honest unranked state for zero karma', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      karmaResponse({
        karma: 0,
        updatesCount: 1,
        rank: null,
        totalRanked: 10,
        badge: { key: 'BACHELOR_I', label: 'Bachelor', minKarma: 0 },
        nextBadge: BACHELOR_II,
      }),
    );

    renderCard();

    expect(await screen.findByText('Not ranked yet')).toBeInTheDocument();
    expect(screen.getByText('Your first valid upvote puts you on the board.')).toBeInTheDocument();
  });

  it('shows an error state with a retry button', async () => {
    let calls = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      calls += 1;
      if (calls === 1) {
        return jsonResponse({ success: false, error: { code: 'SERVER_ERROR', message: 'Karma is unavailable.' } }, 500);
      }
      return karmaResponse();
    });

    renderCard();

    expect(await screen.findByText('Could not load your karma right now')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Try again/ }));
    expect(await screen.findByText('Your community karma')).toBeInTheDocument();
    expect(calls).toBe(2);
  });

  it('renders nothing and does not request karma when signed out', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const { container } = renderCard(makeAuthValue());
    expect(container).toBeEmptyDOMElement();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
