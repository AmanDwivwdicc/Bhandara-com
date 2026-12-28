export type EventType = 'BHANDARA' | 'WEDDING' | 'RECEPTION' | 'SANGEET' | 'OTHER';

export type AccessType = 'PUBLIC' | 'ORGANIZER_APPROVED' | 'INVITATION_ONLY' | 'UNKNOWN';

export type EventStatus = 'ACTIVE' | 'EXPIRED' | 'REMOVED';

export type EvidenceSource = 'CAMERA' | 'UPLOAD';

export type ReportReason =
  | 'FAKE_OR_SCAM'
  | 'MISLEADING_ACCESS'
  | 'WRONG_LOCATION'
  | 'ALREADY_OVER_OR_CANCELLED'
  | 'SAFETY_CONCERN'
  | 'OTHER';

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

export interface BhandaraDetails {
  majorDishes?: string[];
  approximateCrowd?: number;
}

export interface WeddingDetails {
  familyName?: string;
  brideName?: string;
  groomName?: string;
}

export interface EvidencePhoto {
  imageUrl: string;
  capturedAt: string | null;
  uploadedAt: string;
  source: EvidenceSource;
}

export interface InvitationCard {
  fileUrl: string;
  downloadUrl: string;
  fileType: string;
  fileName: string | null;
  uploadedAt: string;
}

export interface SerializedEvent {
  id: string;
  eventName: string;
  eventType: EventType;
  venueName: string;
  venueAddress: string;
  location: { type: 'Point'; coordinates: [number, number] };
  eventDateTime: string;
  accessType: AccessType;
  status: EventStatus;
  bhandaraDetails?: BhandaraDetails;
  weddingDetails?: WeddingDetails;
  evidencePhotos: EvidencePhoto[];
  invitationCard: InvitationCard | null;
  upvoteCount: number;
  hasUpvoted: boolean;
  isOwner: boolean;
  organizer: { name: string; karma: number; badge: KarmaBadge } | null;
  distanceKm?: number;
  createdAt: string;
}

export type KarmaTierKey = 'BACHELOR_I' | 'BACHELOR_II' | 'SADHU' | 'DEVTA' | 'BHOJ_RAJ';

/** Karma rank badge — thresholds live only on the server. */
export interface KarmaBadge {
  key: KarmaTierKey;
  label: string;
  minKarma: number;
}

export interface LeaderboardEntry {
  rank: number;
  id: string;
  name: string;
  profileImage: string | null;
  karma: number;
  updatesCount: number;
  badge: KarmaBadge;
  isViewer: boolean;
}

export interface MyKarma {
  karma: number;
  updatesCount: number;
  rank: number | null;
  totalRanked: number;
  badge: KarmaBadge;
  nextBadge: KarmaBadge | null;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface NearbyMeta extends PaginationMeta {
  radiusKm: number;
}

export interface UpvoteState {
  upvoted: boolean;
  upvoteCount: number;
}

export interface ReportCreated {
  id: string;
  eventId: string;
  reason: ReportReason;
  status: 'OPEN' | 'RESOLVED' | 'DISMISSED';
  createdAt: string;
}

export interface ApiErrorDetail {
  field?: string;
  message: string;
}

export interface AuthResponse {
  user: PublicUser;
}

export type NotificationLocationSource = 'DEVICE' | 'MANUAL';

export interface NotificationConfig {
  enabled: boolean;
  publicKey: string | null;
  radiusKm: number;
}

export interface NotificationLocation {
  lat: number;
  lng: number;
  label: string;
  source: NotificationLocationSource;
  updatedAt: string;
}

export interface NotificationPreferences {
  pushEnabled: boolean;
  pushConfigured: boolean;
  radiusKm: number;
  location: NotificationLocation | null;
}

export interface PushSubscriptionPayload {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
}
