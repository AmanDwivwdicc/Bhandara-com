import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { ExplorePage } from '@/pages/ExplorePage';
import { RADIUS_OPTIONS } from '@/lib/constants';
import { invitationCardFixture, makeEvent } from '@/test/fixtures';
import { makeAuthValue, TestProviders } from '@/test/render';
import type { NearbyMeta, SerializedEvent } from '@/types/api';

vi.mock('@/components/map/EventMap', () => ({
  EventMap: () => <div data-testid="event-map" />,
}));

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function nearbyBody(events: SerializedEvent[], radiusKm: number, overrides: Partial<NearbyMeta> = {}) {
  return {
    success: true,
    data: events,
    meta: {
      page: 1,
      limit: 12,
      total: events.length,
      totalPages: events.length > 0 ? 1 : 0,
      radiusKm,
      ...overrides,
    },
  };
}

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location-search">{location.search}</div>;
}

function renderExplore(initialEntry: string, auth = makeAuthValue()) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <TestProviders auth={auth}>
        <LocationProbe />
        <Routes>
          <Route path="/explore" element={<ExplorePage />} />
        </Routes>
      </TestProviders>
    </MemoryRouter>,
  );
}

function requestedUrls(fetchSpy: { mock: { calls: unknown[][] } }): string[] {
  return fetchSpy.mock.calls.map((call) => String(call[0]));
}

afterEach(() => {
  Reflect.deleteProperty(navigator, 'geolocation');
  vi.restoreAllMocks();
});

describe('ExplorePage', () => {
  it('shows the empty state with an increase-radius action and re-queries the next radius', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = new URL(String(input));
      const radius = Number(url.searchParams.get('radiusKm') ?? '5');
      return jsonResponse(nearbyBody([], radius));
    });

    renderExplore('/explore?lat=26.8467&lng=80.9462&place=Lucknow%2C%20Uttar%20Pradesh&radius=5');

    expect(
      await screen.findByRole('heading', { name: 'No celebrations found within this radius.' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Widen your search to 10 km/)).toBeInTheDocument();

    // All nine radius options are offered, with the active one marked for assistive tech.
    for (const option of RADIUS_OPTIONS) {
      expect(screen.getByRole('button', { name: `${option} km` })).toBeInTheDocument();
    }
    expect(screen.getByRole('button', { name: '5 km' })).toHaveAttribute('aria-pressed', 'true');

    const firstUrl = requestedUrls(fetchSpy)[0]!;
    expect(firstUrl).toContain('/events/nearby?');
    expect(firstUrl).toContain('lat=26.8467');
    expect(firstUrl).toContain('lng=80.9462');
    expect(firstUrl).toContain('radiusKm=5');
    expect(firstUrl).toContain('page=1');
    expect(firstUrl).toContain('limit=12');
    expect(firstUrl).not.toContain('includeRestricted');

    fireEvent.click(screen.getByRole('button', { name: 'Increase radius to 10 km' }));

    await waitFor(() => expect(screen.getByTestId('location-search')).toHaveTextContent('radius=10'));
    await waitFor(() => expect(requestedUrls(fetchSpy).some((url) => url.includes('radiusKm=10'))).toBe(true));
    expect(screen.getByRole('button', { name: '10 km' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText(/Widen your search to 15 km/)).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'No celebrations found within this radius.' }),
    ).toBeInTheDocument();
  });

  it('does not offer to increase the radius beyond 40 km', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = new URL(String(input));
      return jsonResponse(nearbyBody([], Number(url.searchParams.get('radiusKm') ?? '40')));
    });

    renderExplore('/explore?lat=26.8467&lng=80.9462&place=Lucknow&radius=40');

    expect(
      await screen.findByRole('heading', { name: 'No celebrations found within this radius.' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Increase radius/i })).not.toBeInTheDocument();
    expect(screen.getByText(/largest radius \(40 km\)/)).toBeInTheDocument();
  });

  it('renders nearby celebrations with distance, honest access labels and invitation download only when uploaded', async () => {
    const withCard = makeEvent({
      id: 'event-with-card',
      eventName: 'Grand Wedding',
      eventType: 'WEDDING',
      accessType: 'PUBLIC',
      bhandaraDetails: undefined,
      weddingDetails: { familyName: 'Aggarwal Family', brideName: 'Pooja', groomName: 'Rohan' },
      invitationCard: invitationCardFixture,
      distanceKm: 1.2,
      upvoteCount: 6,
    });
    const withoutCard = makeEvent({
      id: 'event-no-card',
      eventName: 'Simple Bhandara',
      accessType: 'ORGANIZER_APPROVED',
      invitationCard: null,
      distanceKm: 3.4,
      upvoteCount: 0,
    });

    vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(nearbyBody([withCard, withoutCard], 5)));

    const auth = makeAuthValue();
    renderExplore('/explore?lat=26.8467&lng=80.9462&place=Lucknow&radius=5', auth);

    expect(await screen.findByRole('heading', { name: '2 celebrations within 5 km' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Grand Wedding' })).toHaveAttribute('href', '/events/event-with-card');
    expect(screen.getByRole('link', { name: 'Simple Bhandara' })).toHaveAttribute('href', '/events/event-no-card');
    expect(screen.getByText('1.2 km')).toBeInTheDocument();
    expect(screen.getByText('3.4 km')).toBeInTheDocument();
    expect(screen.getByText('Public')).toBeInTheDocument();
    expect(screen.getByText('Approval needed')).toBeInTheDocument();

    const invitationLinks = screen.getAllByRole('link', { name: 'Download invitation card' });
    expect(invitationLinks).toHaveLength(1);
    expect(invitationLinks[0]).toHaveAttribute('href', invitationCardFixture.downloadUrl);

    // Logged-out visitors get the login prompt instead of a fake upvote.
    fireEvent.click(screen.getByRole('button', { name: 'Upvote this celebration (6 upvotes)' }));
    expect(auth.requireAuth).toHaveBeenCalledTimes(1);

    // Map view uses the same results.
    fireEvent.click(screen.getByRole('button', { name: 'Map' }));
    expect(await screen.findByTestId('event-map')).toBeInTheDocument();
    expect(screen.getByTestId('location-search')).toHaveTextContent('view=map');
  });

  it('asks for the visitor location once and shows a clear denied state with the manual fallback', async () => {
    const getCurrentPosition = vi.fn(
      (_success: PositionCallback, error?: PositionErrorCallback | null) => {
        error?.({ code: 1, message: 'User denied geolocation' } as GeolocationPositionError);
      },
    );
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition },
    });
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    renderExplore('/explore');

    expect(await screen.findByText('Location unavailable')).toBeInTheDocument();
    expect(screen.getByText(/Location permission was denied/)).toBeInTheDocument();
    expect(screen.getByText('Tell us where to look')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Choose location manually/i }).length).toBeGreaterThan(0);

    expect(getCurrentPosition).toHaveBeenCalledTimes(1);
    // No coordinates → no nearby request is made.
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(screen.getByTestId('location-search')).toHaveTextContent('');
  });
});
