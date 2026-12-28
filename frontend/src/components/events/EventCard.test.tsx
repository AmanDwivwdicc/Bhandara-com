import { describe, expect, it, vi, afterEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { EventCard } from '@/components/events/EventCard';
import { api } from '@/lib/api';
import { invitationCardFixture, makeEvent } from '@/test/fixtures';
import { loggedInAuth, makeAuthValue, TestProviders } from '@/test/render';

function renderCard(event = makeEvent(), options: { showDistance?: boolean; auth?: ReturnType<typeof makeAuthValue> } = {}) {
  return render(
    <MemoryRouter>
      <TestProviders auth={options.auth ?? makeAuthValue()}>
        <EventCard event={event} showDistance={options.showDistance} />
      </TestProviders>
    </MemoryRouter>,
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('EventCard', () => {
  it('shows the bhandara details, distance, access label and links to the details page', () => {
    renderCard(makeEvent(), { showDistance: true });

    expect(screen.getByRole('link', { name: 'Sunday Bhandara' })).toHaveAttribute(
      'href',
      '/events/64b7f0c2a1b2c3d4e5f60718',
    );
    expect(screen.getByText('Bhandara')).toBeInTheDocument();
    expect(screen.getByText('Public')).toBeInTheDocument();
    expect(screen.getByText('Hanuman Mandir')).toBeInTheDocument();
    expect(screen.getByText('2.4 km')).toBeInTheDocument();
    expect(screen.getByText('Puri')).toBeInTheDocument();
    expect(screen.getByText('Sabzi')).toBeInTheDocument();
    expect(screen.getByText('Halwa')).toBeInTheDocument();
    expect(screen.getByText('~300 people')).toBeInTheDocument();
    expect(screen.getByText('Shared by Asha Verma')).toBeInTheDocument();
  });

  it('shows the organizer karma badge only once they have earned karma', () => {
    const { unmount } = renderCard(
      makeEvent({
        organizer: {
          name: 'Asha Verma',
          karma: 12,
          badge: { key: 'BACHELOR_II', label: 'Bachelor', minKarma: 10 },
        },
      }),
    );
    expect(screen.getByText('Shared by Asha Verma')).toBeInTheDocument();
    expect(screen.getByText('Bachelor')).toBeInTheDocument();
    unmount();

    renderCard(
      makeEvent({
        organizer: {
          name: 'New Contributor',
          karma: 0,
          badge: { key: 'BACHELOR_I', label: 'Bachelor', minKarma: 0 },
        },
      }),
    );
    expect(screen.getByText('Shared by New Contributor')).toBeInTheDocument();
    expect(screen.queryByText('Bachelor')).not.toBeInTheDocument();
  });

  it('only renders the invitation download when an invitation card was actually uploaded', () => {
    const withoutCard = makeEvent();
    const { unmount } = renderCard(withoutCard);
    expect(screen.queryByRole('link', { name: 'Download invitation card' })).not.toBeInTheDocument();
    unmount();

    renderCard(
      makeEvent({
        eventType: 'WEDDING',
        bhandaraDetails: undefined,
        weddingDetails: { familyName: 'Aggarwal Family', brideName: 'Pooja', groomName: 'Rohan' },
        invitationCard: invitationCardFixture,
        accessType: 'INVITATION_ONLY',
      }),
    );

    const download = screen.getByRole('link', { name: 'Download invitation card' });
    expect(download).toHaveAttribute('href', invitationCardFixture.downloadUrl);
    expect(download).toHaveAttribute('download', 'invite.pdf');
    expect(screen.getByText('Wedding')).toBeInTheDocument();
    expect(screen.getByText('Invite only')).toBeInTheDocument();
    expect(screen.getByText('Aggarwal Family')).toBeInTheDocument();
    expect(screen.getByText('Bride: Pooja · Groom: Rohan')).toBeInTheDocument();
  });

  it('labels approval-needed and unconfirmed access honestly and caps dish chips at three', () => {
    const { unmount } = renderCard(
      makeEvent({
        accessType: 'ORGANIZER_APPROVED',
        bhandaraDetails: { majorDishes: ['Puri', 'Sabzi', 'Halwa', 'Kheer', 'Pakode'] },
      }),
    );
    expect(screen.getByText('Approval needed')).toBeInTheDocument();
    expect(screen.queryByText('Kheer')).not.toBeInTheDocument();
    expect(screen.getByText('+2 more')).toBeInTheDocument();
    unmount();

    renderCard(makeEvent({ accessType: 'UNKNOWN', bhandaraDetails: undefined }));
    expect(screen.getByText('Unconfirmed')).toBeInTheDocument();
  });

  it('shows the ended overlay and disables upvoting for expired events', () => {
    renderCard(makeEvent({ status: 'EXPIRED' }));
    expect(screen.getByText('This celebration has ended')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /upvote/i })).toBeDisabled();
  });

  it('asks logged-out visitors to log in instead of faking an upvote', () => {
    const auth = makeAuthValue();
    const postSpy = vi.spyOn(api, 'post');
    renderCard(makeEvent({ upvoteCount: 4 }), { auth });

    fireEvent.click(screen.getByRole('button', { name: 'Upvote this celebration (4 upvotes)' }));

    expect(auth.requireAuth).toHaveBeenCalledTimes(1);
    expect(postSpy).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Upvote this celebration (4 upvotes)' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('sends real upvote and remove-upvote requests for logged-in users', async () => {
    const auth = loggedInAuth();
    const event = makeEvent({ id: 'event-1', upvoteCount: 4, hasUpvoted: false });
    const postSpy = vi.spyOn(api, 'post').mockResolvedValue({
      success: true,
      data: { upvoted: true, upvoteCount: 5 },
    });
    const { unmount } = renderCard(event, { auth });

    fireEvent.click(screen.getByRole('button', { name: 'Upvote this celebration (4 upvotes)' }));
    await waitFor(() => expect(postSpy).toHaveBeenCalledWith('/events/event-1/upvote'));
    unmount();

    const deleteSpy = vi.spyOn(api, 'delete').mockResolvedValue({
      success: true,
      data: { upvoted: false, upvoteCount: 3 },
    });
    renderCard(makeEvent({ id: 'event-2', upvoteCount: 4, hasUpvoted: true }), { auth });

    const button = screen.getByRole('button', { name: 'Remove your upvote (4 upvotes)' });
    expect(button).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(button);
    await waitFor(() => expect(deleteSpy).toHaveBeenCalledWith('/events/event-2/upvote'));
  });
});
