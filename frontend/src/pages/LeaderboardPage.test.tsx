import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { LeaderboardPage } from '@/pages/LeaderboardPage';
import { makeAuthValue, TestProviders } from '@/test/render';
import type { AuthContextValue } from '@/hooks/auth-context';
import type { KarmaBadge as KarmaBadgeData, LeaderboardEntry, MyKarma, PaginationMeta } from '@/types/api';

const BADGES: Record<'BACHELOR_I' | 'BACHELOR_II' | 'SADHU' | 'DEVTA' | 'BHOJ_RAJ', KarmaBadgeData> = {
  BACHELOR_I: { key: 'BACHELOR_I', label: 'Bachelor', minKarma: 0 },
  BACHELOR_II: { key: 'BACHELOR_II', label: 'Bachelor', minKarma: 10 },
  SADHU: { key: 'SADHU', label: 'Sadhu', minKarma: 50 },
  DEVTA: { key: 'DEVTA', label: 'Devta', minKarma: 150 },
  BHOJ_RAJ: { key: 'BHOJ_RAJ', label: 'Bhoj Raj', minKarma: 500 },
};

function badgeFor(karma: number): KarmaBadgeData {
  if (karma >= 500) return BADGES.BHOJ_RAJ;
  if (karma >= 150) return BADGES.DEVTA;
  if (karma >= 50) return BADGES.SADHU;
  if (karma >= 10) return BADGES.BACHELOR_II;
  return BADGES.BACHELOR_I;
}

function makeEntry(
  overrides: Partial<LeaderboardEntry> & Pick<LeaderboardEntry, 'rank' | 'id' | 'name'>,
): LeaderboardEntry {
  const karma = overrides.karma ?? 10;
  return {
    profileImage: null,
    updatesCount: 1,
    isViewer: false,
    karma,
    badge: badgeFor(karma),
    ...overrides,
  };
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function listResponse(data: LeaderboardEntry[], meta: Partial<PaginationMeta> = {}) {
  return jsonResponse({
    success: true,
    data,
    meta: { page: 1, limit: 10, total: data.length, totalPages: data.length > 0 ? 1 : 0, ...meta },
  });
}

function myKarmaResponse(overrides: Partial<MyKarma> = {}) {
  return jsonResponse({
    success: true,
    data: {
      karma: 55,
      updatesCount: 2,
      rank: 2,
      totalRanked: 4,
      badge: BADGES.SADHU,
      nextBadge: BADGES.DEVTA,
      ...overrides,
    },
  });
}

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location-search">{location.search}</div>;
}

function renderLeaderboard(initialEntry = '/leaderboard', auth: AuthContextValue = makeAuthValue()) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <TestProviders auth={auth}>
        <LocationProbe />
        <Routes>
          <Route path="/leaderboard" element={<LeaderboardPage />} />
        </Routes>
      </TestProviders>
    </MemoryRouter>,
  );
}

function requestedUrls(fetchSpy: { mock: { calls: unknown[][] } }): string[] {
  return fetchSpy.mock.calls.map((call) => String(call[0]));
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('LeaderboardPage', () => {
  it('shows the top three podium, remaining rows, badges and the signed-in standing', async () => {
    const pageEntries = [
      makeEntry({ rank: 1, id: 'u1', name: 'Asha Verma', karma: 60, updatesCount: 3 }),
      makeEntry({
        rank: 2,
        id: 'u2',
        name: 'Ravi Kumar',
        karma: 55,
        updatesCount: 2,
        isViewer: true,
        profileImage: 'https://cdn.example.com/ravi.jpg',
      }),
      makeEntry({ rank: 3, id: 'u3', name: 'Meera Devi', karma: 20, updatesCount: 1 }),
      makeEntry({
        rank: 4,
        id: 'u4',
        name: 'Dev Verma',
        karma: 3,
        updatesCount: 1,
        profileImage: 'https://cdn.example.com/broken.jpg',
      }),
    ];

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith('/leaderboard/me')) return myKarmaResponse();
      return listResponse(pageEntries);
    });

    renderLeaderboard('/leaderboard', makeAuthValue({ user: { id: 'u2', name: 'Ravi Kumar', email: 'ravi@example.test', createdAt: new Date().toISOString() } }));

    const podium = await screen.findByRole('list', { name: 'Top three contributors' });
    const podiumItems = within(podium).getAllByRole('listitem');
    expect(podiumItems).toHaveLength(3);

    // DOM order follows rank order; visual re-ordering is CSS-only.
    expect(within(podiumItems[0]!).getByText('Rank #1')).toBeInTheDocument();
    expect(within(podiumItems[0]!).getByText('Asha Verma')).toBeInTheDocument();
    expect(within(podiumItems[0]!).getByText('60')).toBeInTheDocument();
    expect(within(podiumItems[0]!).getByText('3 updates contributed')).toBeInTheDocument();

    expect(within(podiumItems[1]!).getByText('Rank #2')).toBeInTheDocument();
    expect(within(podiumItems[1]!).getByText('Ravi Kumar')).toBeInTheDocument();
    expect(within(podiumItems[1]!).getByText('You')).toBeInTheDocument();

    expect(within(podiumItems[2]!).getByText('Rank #3')).toBeInTheDocument();
    expect(within(podiumItems[2]!).getByText('Meera Devi')).toBeInTheDocument();

    // Remaining ranks continue in the list, with the viewer flag respected.
    expect(screen.getByRole('heading', { name: 'Ranks 4–4' })).toBeInTheDocument();
    const rows = screen.getByRole('list', { name: 'Leaderboard rankings' });
    const rowItems = within(rows).getAllByRole('listitem');
    expect(rowItems).toHaveLength(1);
    expect(rowItems[0]).toHaveAttribute('aria-label', 'Rank 4: Dev Verma, 3 karma');
    expect(within(rowItems[0]!).queryByText('You')).not.toBeInTheDocument();

    // Exactly one row is marked as the signed-in viewer.
    expect(screen.getAllByText('You')).toHaveLength(1);

    // Profile images render when present; a broken image falls back to initials.
    const raviImg = document.querySelector('img[src="https://cdn.example.com/ravi.jpg"]');
    expect(raviImg).not.toBeNull();
    const brokenImg = document.querySelector('img[src="https://cdn.example.com/broken.jpg"]');
    expect(brokenImg).not.toBeNull();
    fireEvent.error(brokenImg!);
    expect(within(rowItems[0]!).getByText('DV')).toBeInTheDocument();

    // Badge labels come straight from the server response.
    expect(screen.getAllByText('Sadhu').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Bachelor').length).toBeGreaterThan(0);

    // The signed-in standing strip uses /leaderboard/me.
    expect(await screen.findByText('Your standing')).toBeInTheDocument();
    expect(await screen.findByText(/of 4 ranked contributors/)).toBeInTheDocument();
    // Rank #2 appears twice: once on the podium card and once in the standing strip.
    expect(screen.getAllByText(/Rank #2/)).toHaveLength(2);
    expect(
      screen.getByText((_content, element) => element?.tagName === 'P' && /55 karma points/.test(element.textContent ?? '')),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View my karma' })).toHaveAttribute('href', '/my-events');

    const urls = requestedUrls(fetchSpy);
    expect(urls.some((url) => url.includes('/leaderboard?page=1&limit=10'))).toBe(true);
    expect(urls.some((url) => url.endsWith('/leaderboard/me'))).toBe(true);
    expect(screen.getByText('Showing 1–4 of 4 contributors')).toBeInTheDocument();

    // Public output never includes email addresses or credentials.
    expect(document.body.textContent ?? '').not.toMatch(/@|password|token/i);
  });

  it('uses server-side pagination and hides the podium on later pages', async () => {
    const pageTwoEntries = [
      makeEntry({ rank: 11, id: 'u11', name: 'Kiran Singh', karma: 4 }),
      makeEntry({ rank: 12, id: 'u12', name: 'Lata Joshi', karma: 1, profileImage: null }),
    ];
    const pageOneEntries = [
      makeEntry({ rank: 1, id: 'u1', name: 'Asha Verma', karma: 60, updatesCount: 3 }),
      makeEntry({ rank: 2, id: 'u2', name: 'Ravi Kumar', karma: 55, updatesCount: 2 }),
      makeEntry({ rank: 3, id: 'u3', name: 'Meera Devi', karma: 20 }),
      makeEntry({ rank: 4, id: 'u4', name: 'Dev Verma', karma: 3 }),
    ];

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = new URL(String(input));
      const page = Number(url.searchParams.get('page') ?? '1');
      if (page === 2) {
        return listResponse(pageTwoEntries, { page: 2, limit: 10, total: 12, totalPages: 2 });
      }
      return listResponse(pageOneEntries, { page: 1, limit: 10, total: 12, totalPages: 2 });
    });

    renderLeaderboard('/leaderboard?page=2');

    const rows = await screen.findByRole('list', { name: 'Leaderboard rankings' });
    expect(within(rows).getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByLabelText('Rank 11: Kiran Singh, 4 karma')).toBeInTheDocument();
    expect(screen.getByLabelText('Rank 12: Lata Joshi, 1 karma')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Top three contributors' })).not.toBeInTheDocument();
    expect(screen.getByText('Showing 11–12 of 12 contributors')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Page 2' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();

    // Page 2 hides the podium and goes straight to the rankings list.
    expect(requestedUrls(fetchSpy).some((url) => url.includes('/leaderboard?page=2&limit=10') && url.includes('page=2'))).toBe(true);

    // Moving to page 1 drops the page param, loads the podium and keeps ranks continuous.
    fireEvent.click(screen.getByRole('button', { name: 'Page 1' }));
    const podium = await screen.findByRole('list', { name: 'Top three contributors' });
    expect(within(podium).getAllByRole('listitem')).toHaveLength(3);
    expect(screen.getByTestId('location-search')).toHaveTextContent('');
    expect(screen.getByRole('button', { name: 'Page 1' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled();
    expect(requestedUrls(fetchSpy).some((url) => url.includes('/leaderboard?page=1&limit=10') && url.includes('page=1'))).toBe(true);
  });

  it('shows an error state and retries the leaderboard request', async () => {
    let listCalls = 0;
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith('/leaderboard/me')) return myKarmaResponse();
      listCalls += 1;
      if (listCalls === 1) {
        return jsonResponse(
          { success: false, error: { code: 'SERVER_ERROR', message: 'Leaderboard is taking a short break.' } },
          500,
        );
      }
      return listResponse([makeEntry({ rank: 1, id: 'u1', name: 'Asha Verma', karma: 12, updatesCount: 2 })]);
    });

    renderLeaderboard(
      '/leaderboard',
      makeAuthValue({ user: { id: 'u1', name: 'Asha Verma', email: 'asha@example.test', createdAt: new Date().toISOString() } }),
    );

    expect(await screen.findByRole('heading', { name: 'Could not load the leaderboard' })).toBeInTheDocument();
    expect(screen.getByText('Leaderboard is taking a short break.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Try again/ }));

    expect(await screen.findByText('Rank #1')).toBeInTheDocument();
    expect(screen.getByText('Asha Verma')).toBeInTheDocument();
    expect(listCalls).toBe(2);
    expect(requestedUrls(fetchSpy).length).toBeGreaterThanOrEqual(3);
  });

  it('shows the empty state and prompts logged-out visitors to log in', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => listResponse([], { total: 0, totalPages: 0 }));
    const openAuthDialog = vi.fn();
    renderLeaderboard('/leaderboard', makeAuthValue({ openAuthDialog }));

    expect(await screen.findByRole('heading', { name: 'No karma on the board yet' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Share an update/ })).toHaveAttribute('href', '/add');
    expect(screen.getByRole('link', { name: 'Explore nearby celebrations' })).toHaveAttribute('href', '/explore');

    // Logged-out visitors see a clear invitation to join, and the buttons open the auth dialog.
    expect(screen.getByRole('heading', { name: 'Want to see your name here?' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Log in/ }));
    expect(openAuthDialog).toHaveBeenCalledWith('login');
    fireEvent.click(screen.getByRole('button', { name: 'Join free' }));
    expect(openAuthDialog).toHaveBeenCalledWith('register');
  });

  it('shows an unranked standing for signed-in users with zero karma and no podium beyond available entries', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith('/leaderboard/me')) {
        return myKarmaResponse({
          karma: 0,
          updatesCount: 1,
          rank: null,
          totalRanked: 2,
          badge: BADGES.BACHELOR_I,
          nextBadge: BADGES.BACHELOR_II,
        });
      }
      return listResponse([
        makeEntry({ rank: 1, id: 'u1', name: 'Asha Verma', karma: 12, updatesCount: 2 }),
        makeEntry({ rank: 2, id: 'u2', name: 'Ravi Kumar', karma: 4 }),
      ]);
    });

    renderLeaderboard(
      '/leaderboard',
      makeAuthValue({ user: { id: 'u9', name: 'New User', email: 'new@example.test', createdAt: new Date().toISOString() } }),
    );

    expect(await screen.findByText('Not ranked yet')).toBeInTheDocument();
    const standingText = screen.getByText((_content, element) => element?.tagName === 'P' && /0 karma points/.test(element.textContent ?? ''));
    expect(standingText.textContent).toContain('0 karma points');
    expect(standingText.textContent).toContain('1 update shared');
    expect(standingText.textContent).toContain('Your first valid upvote puts you on the board');

    const podium = await screen.findByRole('list', { name: 'Top three contributors' });
    expect(within(podium).getAllByRole('listitem')).toHaveLength(2);
    expect(screen.queryByRole('heading', { name: /Ranks/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Leaderboard rankings' })).not.toBeInTheDocument();
    expect(screen.queryByText('You')).not.toBeInTheDocument();
  });

  it('steps back to the last valid page when the requested page no longer exists', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      listResponse([makeEntry({ rank: 1, id: 'u1', name: 'Asha Verma', karma: 12 })], {
        page: 2,
        limit: 10,
        total: 1,
        totalPages: 1,
      }),
    );

    renderLeaderboard('/leaderboard?page=5');

    await waitFor(() => expect(screen.getByTestId('location-search')).toHaveTextContent('?page=1'));
  });
});
