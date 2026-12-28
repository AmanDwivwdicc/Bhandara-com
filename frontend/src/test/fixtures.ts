import type { PublicUser, SerializedEvent } from '@/types/api';

/** Builds a complete SerializedEvent fixture; override only what a test cares about. */
export function makeEvent(overrides: Partial<SerializedEvent> = {}): SerializedEvent {
  const now = new Date();
  const future = new Date(now.getTime() + 48 * 60 * 60 * 1000).toISOString();
  return {
    id: '64b7f0c2a1b2c3d4e5f60718',
    eventName: 'Sunday Bhandara',
    eventType: 'BHANDARA',
    venueName: 'Hanuman Mandir',
    venueAddress: 'Hazratganj, Lucknow, Uttar Pradesh',
    location: { type: 'Point', coordinates: [80.9462, 26.8467] },
    eventDateTime: future,
    accessType: 'PUBLIC',
    status: 'ACTIVE',
    bhandaraDetails: { majorDishes: ['Puri', 'Sabzi', 'Halwa'], approximateCrowd: 300 },
    evidencePhotos: [],
    invitationCard: null,
    upvoteCount: 0,
    hasUpvoted: false,
    isOwner: false,
    organizer: {
      name: 'Asha Verma',
      karma: 12,
      badge: { key: 'BACHELOR_II', label: 'Bachelor', minKarma: 10 },
    },
    distanceKm: 2.4,
    createdAt: now.toISOString(),
    ...overrides,
  };
}

export function makeUser(overrides: Partial<PublicUser> = {}): PublicUser {
  return {
    id: '64b7f0c2a1b2c3d4e5f60719',
    name: 'Asha Verma',
    email: 'asha@example.test',
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

export const invitationCardFixture = {
  fileUrl: 'https://res.cloudinary.com/demo/image/upload/v1/bhandara/invitations/invite.pdf',
  downloadUrl: 'https://res.cloudinary.com/demo/image/upload/fl_attachment:invite.pdf/v1/bhandara/invitations/invite.pdf',
  fileType: 'application/pdf',
  fileName: 'invite.pdf',
  uploadedAt: new Date().toISOString(),
};
