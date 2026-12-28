import type { Types } from 'mongoose';
import { getKarmaBadge, type KarmaBadge } from '../config/karma.js';
import type {
  AccessType,
  BhandaraDetails,
  EventStatus,
  EventType,
  EvidenceSource,
  InvitationCard,
  WeddingDetails,
} from '../models/Event.js';

/** Loosely typed event shape accepted by the serializer (Mongoose doc, lean doc or aggregation row). */
export interface EventLike {
  _id: Types.ObjectId | string;
  createdBy:
    | Types.ObjectId
    | string
    | { _id?: Types.ObjectId | string; name?: string | null }
    | null;
  eventName: string;
  eventType: EventType;
  venueName: string;
  venueAddress: string;
  location: { type: 'Point'; coordinates: number[] };
  eventDateTime: Date | string;
  accessType: AccessType;
  status: EventStatus;
  bhandaraDetails?: BhandaraDetails | null;
  weddingDetails?: WeddingDetails | null;
  evidencePhotos?: Array<{
    imageUrl: string;
    capturedAt?: Date | string | null;
    uploadedAt: Date | string;
    source: EvidenceSource;
  }> | null;
  invitationCard?: InvitationCard | null;
  createdAt?: Date | string;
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
  bhandaraDetails?: {
    majorDishes?: string[];
    approximateCrowd?: number;
  };
  weddingDetails?: {
    familyName?: string;
    brideName?: string;
    groomName?: string;
  };
  evidencePhotos: Array<{
    imageUrl: string;
    capturedAt: string | null;
    uploadedAt: string;
    source: EvidenceSource;
  }>;
  invitationCard: {
    fileUrl: string;
    downloadUrl: string;
    fileType: string;
    fileName: string | null;
    uploadedAt: string;
  } | null;
  upvoteCount: number;
  hasUpvoted: boolean;
  isOwner: boolean;
  organizer: { name: string; karma: number; badge: KarmaBadge } | null;
  distanceKm?: number;
  createdAt: string;
}

export interface SerializeEventOptions {
  upvoteCount: number;
  hasUpvoted: boolean;
  viewerId?: string | null;
  organizerName?: string | null;
  /** Valid upvotes received by the organizer (derived, never client-supplied). */
  organizerKarma?: number;
  distanceKm?: number;
  now?: Date;
}

/** An ACTIVE event whose date has passed is effectively EXPIRED, even before the cleanup job runs. */
export function effectiveStatus(status: EventStatus, eventDateTime: Date | string, now: Date = new Date()): EventStatus {
  if (status === 'ACTIVE' && new Date(eventDateTime).getTime() <= now.getTime()) {
    return 'EXPIRED';
  }
  return status;
}

function toIso(value: Date | string): string {
  return new Date(value).toISOString();
}

function isPopulatedUser(value: unknown): value is { _id?: Types.ObjectId | string; name?: string | null } {
  return typeof value === 'object' && value !== null && 'name' in value;
}

function serializeBhandara(details: BhandaraDetails | null | undefined): SerializedEvent['bhandaraDetails'] {
  if (!details) return undefined;
  const majorDishes = details.majorDishes?.filter((dish) => typeof dish === 'string' && dish.trim() !== '');
  const approximateCrowd = typeof details.approximateCrowd === 'number' ? details.approximateCrowd : undefined;
  if ((!majorDishes || majorDishes.length === 0) && approximateCrowd === undefined) return undefined;
  return {
    ...(majorDishes && majorDishes.length > 0 ? { majorDishes } : {}),
    ...(approximateCrowd !== undefined ? { approximateCrowd } : {}),
  };
}

function serializeWedding(details: WeddingDetails | null | undefined): SerializedEvent['weddingDetails'] {
  if (!details) return undefined;
  const familyName = details.familyName?.trim() || undefined;
  const brideName = details.brideName?.trim() || undefined;
  const groomName = details.groomName?.trim() || undefined;
  if (!familyName && !brideName && !groomName) return undefined;
  return {
    ...(familyName ? { familyName } : {}),
    ...(brideName ? { brideName } : {}),
    ...(groomName ? { groomName } : {}),
  };
}

/**
 * Converts an event document into the public API shape.
 * Internal fields (storage public ids, provider, creator email, __v) are never included.
 */
export function serializeEvent(event: EventLike, options: SerializeEventOptions): SerializedEvent {
  const now = options.now ?? new Date();

  let organizerId: string | null = null;
  let organizerName: string | null = options.organizerName ?? null;
  if (isPopulatedUser(event.createdBy)) {
    organizerId = event.createdBy._id ? String(event.createdBy._id) : null;
    if (organizerName === null && event.createdBy.name) organizerName = event.createdBy.name;
  } else if (event.createdBy) {
    organizerId = String(event.createdBy);
  }

  const bhandaraDetails = serializeBhandara(event.bhandaraDetails);
  const weddingDetails = serializeWedding(event.weddingDetails);

  const evidencePhotos = (event.evidencePhotos ?? []).map((photo) => ({
    imageUrl: photo.imageUrl,
    capturedAt: photo.source === 'CAMERA' && photo.capturedAt ? toIso(photo.capturedAt) : null,
    uploadedAt: toIso(photo.uploadedAt),
    source: photo.source,
  }));

  const card = event.invitationCard;
  const invitationCard = card
    ? {
        fileUrl: card.fileUrl,
        downloadUrl: card.downloadUrl,
        fileType: card.fileType,
        fileName: card.fileName ?? null,
        uploadedAt: toIso(card.uploadedAt),
      }
    : null;

  return {
    id: String(event._id),
    eventName: event.eventName,
    eventType: event.eventType,
    venueName: event.venueName,
    venueAddress: event.venueAddress,
    location: {
      type: 'Point',
      coordinates: [event.location.coordinates[0] as number, event.location.coordinates[1] as number],
    },
    eventDateTime: toIso(event.eventDateTime),
    accessType: event.accessType,
    status: effectiveStatus(event.status, event.eventDateTime, now),
    ...(bhandaraDetails ? { bhandaraDetails } : {}),
    ...(weddingDetails ? { weddingDetails } : {}),
    evidencePhotos,
    invitationCard,
    upvoteCount: options.upvoteCount,
    hasUpvoted: options.hasUpvoted,
    isOwner: Boolean(options.viewerId && organizerId && options.viewerId === organizerId),
    organizer: organizerName
      ? {
          name: organizerName,
          karma: Math.max(0, Math.floor(options.organizerKarma ?? 0)),
          badge: getKarmaBadge(options.organizerKarma ?? 0),
        }
      : null,
    ...(options.distanceKm !== undefined ? { distanceKm: options.distanceKm } : {}),
    createdAt: event.createdAt ? toIso(event.createdAt) : now.toISOString(),
  };
}
