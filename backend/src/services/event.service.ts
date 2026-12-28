import path from 'node:path';
import { Types, type PipelineStage } from 'mongoose';
import {
  DISCOVERABLE_ACCESS_TYPES,
  EventModel,
  type BhandaraDetails,
  type EventDocument,
  type EvidencePhoto,
  type EvidenceSource,
  type InvitationCard,
  type WeddingDetails,
} from '../models/Event.js';
import { EventUpvoteModel } from '../models/EventUpvote.js';
import { UserModel } from '../models/User.js';
import {
  serializeEvent,
  type SerializedEvent,
} from '../serializers/event.serializer.js';
import { AppError } from '../utils/AppError.js';
import {
  validateUploadedFile,
  type DetectedFileType,
} from '../utils/fileType.js';
import { getKarmaSummaries, getUserKarmaSummary } from './karma.service.js';
import { notifyNearbyUsersForNewEvent } from './notification.service.js';
import { getStorage, type StoredFileRef } from './storage/index.js';
import type {
  CreateEventInput,
  MyEventsQuery,
  NearbyQuery,
  UpdateEventInput,
} from '../validators/event.validators.js';

export interface EventFileInput {
  evidencePhoto?: Express.Multer.File;
  invitationCard?: Express.Multer.File;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface NearbyResult {
  items: SerializedEvent[];
  meta: PaginationMeta & { radiusKm: number };
}

export interface MyEventsResult {
  items: SerializedEvent[];
  meta: PaginationMeta;
}

const CAMERA_CAPTURE_MAX_AGE_MS = 15 * 60 * 1000;
const CAMERA_FUTURE_SKEW_MS = 2 * 60 * 1000;
const WEDDING_FAMILY_TYPES = new Set(['WEDDING', 'RECEPTION', 'SANGEET']);

function toObjectId(id: string): Types.ObjectId {
  return new Types.ObjectId(id);
}

function sanitizeFileName(originalName: string | undefined, extension: string): string {
  const base = path.basename(originalName ?? '')
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9-_ ]/g, '')
    .replace(/\s+/g, '-')
    .slice(0, 60);
  return `${base || 'invitation-card'}.${extension}`;
}

function validateCaptureTimestamp(capturedAt: Date | null | undefined, now: Date = new Date()): Date {
  if (!capturedAt) {
    throw AppError.badRequest('A capture timestamp is required for camera photos.', 'CAPTURE_TIMESTAMP_REQUIRED');
  }
  const time = capturedAt.getTime();
  if (Number.isNaN(time)) {
    throw AppError.badRequest('The camera capture timestamp is invalid.', 'INVALID_CAPTURE_TIMESTAMP');
  }
  if (time > now.getTime() + CAMERA_FUTURE_SKEW_MS) {
    throw AppError.badRequest('The camera capture timestamp cannot be in the future.', 'INVALID_CAPTURE_TIMESTAMP');
  }
  if (time < now.getTime() - CAMERA_CAPTURE_MAX_AGE_MS) {
    throw AppError.badRequest('The camera capture timestamp is too old. Please capture the photo again.', 'INVALID_CAPTURE_TIMESTAMP');
  }
  return capturedAt;
}

function requireCameraEvidence(source: EvidenceSource | undefined): void {
  if (source !== 'CAMERA') {
    throw AppError.badRequest(
      'Primary event photos must be taken with the in-app camera. Uploads from your device are not accepted.',
      'EVIDENCE_CAMERA_REQUIRED',
    );
  }
}

async function uploadEvidence(
  file: Express.Multer.File,
  detected: DetectedFileType,
  capturedAt: Date,
): Promise<{ photo: EvidencePhoto; ref: StoredFileRef }> {
  const stored = await getStorage().upload({
    buffer: file.buffer,
    mimeType: detected.mimeType,
    extension: detected.extension,
    resourceType: detected.resourceType,
    kind: 'evidence',
    originalName: file.originalname,
  });

  return {
    photo: {
      imageUrl: stored.url,
      publicId: stored.publicId,
      provider: stored.provider,
      resourceType: stored.resourceType,
      // Device-reported capture time: untrusted metadata, never proof of when or
      // where the photo was taken. Server receipt time is recorded separately in uploadedAt.
      capturedAt,
      uploadedAt: new Date(),
      source: 'CAMERA',
    },
    ref: { publicId: stored.publicId, provider: stored.provider, resourceType: stored.resourceType },
  };
}

async function uploadInvitation(
  file: Express.Multer.File,
  detected: DetectedFileType,
): Promise<{ card: InvitationCard; ref: StoredFileRef }> {
  const stored = await getStorage().upload({
    buffer: file.buffer,
    mimeType: detected.mimeType,
    extension: detected.extension,
    resourceType: detected.resourceType,
    kind: 'invitation',
    originalName: file.originalname,
  });

  return {
    card: {
      fileUrl: stored.url,
      downloadUrl: stored.downloadUrl,
      publicId: stored.publicId,
      provider: stored.provider,
      resourceType: stored.resourceType,
      fileType: detected.mimeType,
      fileName: sanitizeFileName(file.originalname, detected.extension),
      uploadedAt: new Date(),
    },
    ref: { publicId: stored.publicId, provider: stored.provider, resourceType: stored.resourceType },
  };
}

async function destroyFiles(refs: StoredFileRef[]): Promise<void> {
  if (refs.length === 0) return;
  const storage = getStorage();
  await Promise.all(refs.map((ref) => storage.destroy(ref)));
}

function photoRef(photo: EvidencePhoto): StoredFileRef {
  return { publicId: photo.publicId, provider: photo.provider, resourceType: photo.resourceType };
}

function cardRef(card: InvitationCard): StoredFileRef {
  return { publicId: card.publicId, provider: card.provider, resourceType: card.resourceType };
}

function compactBhandara(majorDishes?: string[], approximateCrowd?: number): BhandaraDetails | undefined {
  const dishes = majorDishes && majorDishes.length > 0 ? majorDishes : undefined;
  if (!dishes && approximateCrowd === undefined) return undefined;
  return {
    ...(dishes ? { majorDishes: dishes } : {}),
    ...(approximateCrowd !== undefined ? { approximateCrowd } : {}),
  };
}

function compactWedding(
  familyName?: string,
  brideName?: string,
  groomName?: string,
): WeddingDetails | undefined {
  const family = familyName?.trim() || undefined;
  const bride = brideName?.trim() || undefined;
  const groom = groomName?.trim() || undefined;
  if (!family && !bride && !groom) return undefined;
  return {
    ...(family ? { familyName: family } : {}),
    ...(bride ? { brideName: bride } : {}),
    ...(groom ? { groomName: groom } : {}),
  };
}

/** Returns upvote counts for many events in one aggregation plus which ones the viewer upvoted. */
export async function getUpvoteSummaries(
  eventIds: Types.ObjectId[],
  viewerId?: string | null,
): Promise<Map<string, { count: number; hasUpvoted: boolean }>> {
  const summaries = new Map<string, { count: number; hasUpvoted: boolean }>();
  if (eventIds.length === 0) return summaries;

  const counts = await EventUpvoteModel.aggregate<{ _id: Types.ObjectId; count: number }>([
    { $match: { eventId: { $in: eventIds } } },
    { $group: { _id: '$eventId', count: { $sum: 1 } } },
  ]);

  for (const row of counts) {
    summaries.set(String(row._id), { count: row.count, hasUpvoted: false });
  }

  if (viewerId && Types.ObjectId.isValid(viewerId)) {
    const mine = await EventUpvoteModel.find({
      userId: toObjectId(viewerId),
      eventId: { $in: eventIds },
    })
      .select('eventId')
      .lean();

    for (const row of mine) {
      const key = String(row.eventId);
      const existing = summaries.get(key) ?? { count: 0, hasUpvoted: false };
      existing.hasUpvoted = true;
      summaries.set(key, existing);
    }
  }

  return summaries;
}

async function serializeDocument(event: EventDocument, viewerId?: string | null): Promise<SerializedEvent> {
  const eventId = event._id as Types.ObjectId;
  const viewerObjectId = viewerId && Types.ObjectId.isValid(viewerId) ? toObjectId(viewerId) : null;

  const [upvoteCount, hasUpvoted, organizer, organizerKarma] = await Promise.all([
    EventUpvoteModel.countDocuments({ eventId }),
    viewerObjectId ? EventUpvoteModel.exists({ eventId, userId: viewerObjectId }).then(Boolean) : Promise.resolve(false),
    UserModel.findById(event.createdBy).select('name').lean(),
    getUserKarmaSummary(String(event.createdBy)),
  ]);

  return serializeEvent(event, {
    upvoteCount,
    hasUpvoted: Boolean(hasUpvoted),
    viewerId,
    organizerName: organizer?.name ?? null,
    organizerKarma: organizerKarma.karma,
  });
}

export async function listNearbyEvents(
  query: NearbyQuery,
  viewerId?: string | null,
): Promise<NearbyResult> {
  const now = new Date();

  // Only active, upcoming events. By default only PUBLIC and ORGANIZER_APPROVED
  // listings are discoverable; invitation-only/unknown listings need includeRestricted=true.
  const match: Record<string, unknown> = {
    status: 'ACTIVE',
    eventDateTime: { $gt: now },
  };
  if (!query.includeRestricted) {
    match.accessType = { $in: DISCOVERABLE_ACCESS_TYPES };
  }
  if (query.eventType) {
    match.eventType = query.eventType;
  }

  const skip = (query.page - 1) * query.limit;
  const radiusMeters = query.radiusKm * 1000;

  const pipeline: PipelineStage[] = [
    {
      $geoNear: {
        near: { type: 'Point', coordinates: [query.lng, query.lat] },
        distanceField: 'distanceMeters',
        maxDistance: radiusMeters,
        spherical: true,
        query: match,
        key: 'location',
      },
    },
    // Closest first; events at a similar distance are ordered by how soon they happen.
    { $sort: { distanceMeters: 1, eventDateTime: 1, _id: 1 } },
    {
      $facet: {
        items: [{ $skip: skip }, { $limit: query.limit }],
        totalCount: [{ $count: 'count' }],
      },
    },
  ];

  const [facet] = await EventModel.aggregate<{
    items: Array<Parameters<typeof serializeEvent>[0] & { _id: Types.ObjectId; distanceMeters: number }>;
    totalCount: Array<{ count: number }>;
  }>(pipeline);

  const items = facet?.items ?? [];
  const total = facet?.totalCount[0]?.count ?? 0;
  const ids = items.map((item) => item._id);
  const creatorIds = items
    .map((item) => item.createdBy)
    .filter((id): id is Types.ObjectId => id instanceof Types.ObjectId);

  const [summaries, organizers, organizerKarma] = await Promise.all([
    getUpvoteSummaries(ids, viewerId),
    UserModel.find({ _id: { $in: creatorIds } })
      .select('name')
      .lean(),
    getKarmaSummaries(creatorIds),
  ]);

  const organizerNames = new Map(organizers.map((user) => [String(user._id), user.name]));

  const serialized = items.map((item) => {
    const summary = summaries.get(String(item._id)) ?? { count: 0, hasUpvoted: false };
    return serializeEvent(item, {
      upvoteCount: summary.count,
      hasUpvoted: summary.hasUpvoted,
      viewerId,
      organizerName: organizerNames.get(String(item.createdBy)) ?? null,
      organizerKarma: organizerKarma.get(String(item.createdBy))?.karma ?? 0,
      distanceKm: Math.round((item.distanceMeters / 1000) * 100) / 100,
      now,
    });
  });

  return {
    items: serialized,
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
      radiusKm: query.radiusKm,
    },
  };
}

export async function getEventById(eventId: string, viewerId?: string | null): Promise<SerializedEvent> {
  const event = await EventModel.findById(eventId);
  if (!event || event.status === 'REMOVED') {
    throw AppError.notFound('This event could not be found. It may have been removed.', 'EVENT_NOT_FOUND');
  }

  // Lazily persist expiry so status stays consistent across endpoints.
  if (event.status === 'ACTIVE' && event.eventDateTime.getTime() <= Date.now()) {
    await EventModel.updateOne({ _id: event._id, status: 'ACTIVE' }, { $set: { status: 'EXPIRED' } });
    event.status = 'EXPIRED';
  }

  return serializeDocument(event, viewerId);
}

export async function listMyEvents(userId: string, query: MyEventsQuery): Promise<MyEventsResult> {
  const filter = { createdBy: toObjectId(userId) };
  const [docs, total] = await Promise.all([
    EventModel.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit),
    EventModel.countDocuments(filter),
  ]);

  const now = new Date();
  const staleIds = docs
    .filter((doc) => doc.status === 'ACTIVE' && doc.eventDateTime.getTime() <= now.getTime())
    .map((doc) => doc._id as Types.ObjectId);

  if (staleIds.length > 0) {
    await EventModel.updateMany(
      { _id: { $in: staleIds }, status: 'ACTIVE' },
      { $set: { status: 'EXPIRED' } },
    );
    for (const doc of docs) {
      if (staleIds.some((id) => String(id) === String(doc._id))) doc.status = 'EXPIRED';
    }
  }

  const ids = docs.map((doc) => doc._id as Types.ObjectId);
  const [summaries, organizer, organizerKarma] = await Promise.all([
    getUpvoteSummaries(ids, userId),
    UserModel.findById(userId).select('name').lean(),
    getUserKarmaSummary(userId),
  ]);

  const items = docs.map((doc) => {
    const summary = summaries.get(String(doc._id)) ?? { count: 0, hasUpvoted: false };
    return serializeEvent(doc, {
      upvoteCount: summary.count,
      hasUpvoted: summary.hasUpvoted,
      viewerId: userId,
      organizerName: organizer?.name ?? null,
      organizerKarma: organizerKarma.karma,
      now,
    });
  });

  return {
    items,
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
  };
}

export async function createEvent(params: {
  userId: string;
  input: CreateEventInput;
  files: EventFileInput;
}): Promise<SerializedEvent> {
  const { userId, input, files } = params;
  const ownerId = toObjectId(userId);

  // Guard against accidental double submissions (double clicks, retries).
  const duplicate = await EventModel.findOne({
    createdBy: ownerId,
    eventName: input.eventName,
    venueName: input.venueName,
    eventType: input.eventType,
    eventDateTime: input.eventDateTime,
    status: { $ne: 'REMOVED' },
  })
    .select('_id')
    .lean();

  if (duplicate) {
    throw AppError.conflict(
      'You have already submitted this event. Open your existing update instead of submitting it again.',
      'DUPLICATE_EVENT',
      { existingEventId: String(duplicate._id) },
    );
  }

  // Validate everything BEFORE uploading anything, so a bad request never leaves orphan files.
  // Primary evidence is camera-only: non-CAMERA sources are rejected before any file is stored.
  let evidenceUpload: { detected: DetectedFileType; capturedAt: Date } | null = null;
  if (files.evidencePhoto) {
    requireCameraEvidence(input.evidenceSource);
    evidenceUpload = {
      detected: validateUploadedFile(files.evidencePhoto, 'evidence'),
      capturedAt: validateCaptureTimestamp(input.evidenceCapturedAt),
    };
  }

  let invitationDetected: DetectedFileType | undefined;
  if (files.invitationCard) {
    if (!input.invitationAuthorized) {
      throw AppError.badRequest(
        'Please confirm that you are allowed to share this invitation card.',
        'INVITATION_AUTHORIZATION_REQUIRED',
      );
    }
    invitationDetected = validateUploadedFile(files.invitationCard, 'invitation');
  }

  const uploadedRefs: StoredFileRef[] = [];

  try {
    let evidencePhotos: EvidencePhoto[] = [];
    if (files.evidencePhoto && evidenceUpload) {
      const { photo, ref } = await uploadEvidence(
        files.evidencePhoto,
        evidenceUpload.detected,
        evidenceUpload.capturedAt,
      );
      uploadedRefs.push(ref);
      evidencePhotos = [photo];
    }

    let invitationCard: InvitationCard | null = null;
    if (files.invitationCard && invitationDetected) {
      const { card, ref } = await uploadInvitation(files.invitationCard, invitationDetected);
      uploadedRefs.push(ref);
      invitationCard = card;
    }

    const isBhandara = input.eventType === 'BHANDARA';
    const isWeddingFamily = WEDDING_FAMILY_TYPES.has(input.eventType);
    const bhandaraDetails = isBhandara
      ? compactBhandara(input.majorDishes, input.approximateCrowd)
      : undefined;
    const weddingDetails = isWeddingFamily
      ? compactWedding(input.familyName, input.brideName, input.groomName)
      : undefined;

    const event = await EventModel.create({
      createdBy: ownerId,
      eventName: input.eventName,
      eventType: input.eventType,
      venueName: input.venueName,
      venueAddress: input.venueAddress,
      location: { type: 'Point', coordinates: [input.longitude, input.latitude] },
      eventDateTime: input.eventDateTime,
      accessType: input.accessType,
      ...(bhandaraDetails ? { bhandaraDetails } : {}),
      ...(weddingDetails ? { weddingDetails } : {}),
      evidencePhotos,
      invitationCard,
      status: 'ACTIVE',
    });

    // Newly published events alert opted-in users within 10 km. Dispatch is
    // best-effort: a push problem must never fail or roll back event creation.
    try {
      await notifyNearbyUsersForNewEvent({
        _id: event._id as Types.ObjectId,
        createdBy: event.createdBy,
        accessType: event.accessType,
        status: event.status,
        eventDateTime: event.eventDateTime,
        location: event.location,
      });
    } catch {
      console.error(`[push] Nearby alert trigger failed for event ${String(event._id)}`);
    }

    return await serializeDocument(event, userId);
  } catch (error) {
    await destroyFiles(uploadedRefs);
    throw error;
  }
}

export async function updateEvent(params: {
  eventId: string;
  userId: string;
  input: UpdateEventInput;
  files: EventFileInput;
}): Promise<SerializedEvent> {
  const { eventId, userId, input, files } = params;

  const event = await EventModel.findById(eventId);
  if (!event || event.status === 'REMOVED') {
    throw AppError.notFound('This event could not be found. It may have been removed.', 'EVENT_NOT_FOUND');
  }
  if (String(event.createdBy) !== userId) {
    throw AppError.forbidden('You can only edit updates that you submitted.', 'NOT_EVENT_OWNER');
  }

  // Validate uploads before changing anything. Replacing the primary photo is
  // camera-only; untouched legacy UPLOAD photos remain valid until replaced or removed.
  let evidenceUpload: { detected: DetectedFileType; capturedAt: Date } | null = null;
  if (files.evidencePhoto) {
    requireCameraEvidence(input.evidenceSource);
    evidenceUpload = {
      detected: validateUploadedFile(files.evidencePhoto, 'evidence'),
      capturedAt: validateCaptureTimestamp(input.evidenceCapturedAt),
    };
  }

  let invitationDetected: DetectedFileType | undefined;
  if (files.invitationCard) {
    if (!input.invitationAuthorized) {
      throw AppError.badRequest(
        'Please confirm that you are allowed to share this invitation card.',
        'INVITATION_AUTHORIZATION_REQUIRED',
      );
    }
    invitationDetected = validateUploadedFile(files.invitationCard, 'invitation');
  }

  const previousType = event.eventType;
  const previousBhandara = event.bhandaraDetails;
  const previousWedding = event.weddingDetails;
  const oldRefs: StoredFileRef[] = [];
  const newRefs: StoredFileRef[] = [];

  try {
    if (input.eventName !== undefined) event.eventName = input.eventName;
    if (input.eventType !== undefined) event.eventType = input.eventType;
    if (input.venueName !== undefined) event.venueName = input.venueName;
    if (input.venueAddress !== undefined) event.venueAddress = input.venueAddress;
    if (input.eventDateTime !== undefined) event.eventDateTime = input.eventDateTime;
    if (input.accessType !== undefined) event.accessType = input.accessType;
    if (input.latitude !== undefined && input.longitude !== undefined) {
      event.location = { type: 'Point', coordinates: [input.longitude, input.latitude] };
    }

    const nextType = event.eventType;
    if (nextType === 'BHANDARA') {
      const keepPrevious = previousType === 'BHANDARA';
      const majorDishes =
        input.majorDishes !== undefined
          ? input.majorDishes
          : keepPrevious
            ? previousBhandara?.majorDishes
            : undefined;
      const approximateCrowd =
        input.approximateCrowd !== undefined
          ? input.approximateCrowd === null
            ? undefined
            : input.approximateCrowd
          : keepPrevious
            ? previousBhandara?.approximateCrowd
            : undefined;
      event.set('bhandaraDetails', compactBhandara(majorDishes, approximateCrowd));
      event.set('weddingDetails', undefined);
    } else if (WEDDING_FAMILY_TYPES.has(nextType)) {
      const keepPrevious = WEDDING_FAMILY_TYPES.has(previousType);
      const familyName =
        input.familyName !== undefined
          ? input.familyName || undefined
          : keepPrevious
            ? previousWedding?.familyName
            : undefined;
      const brideName =
        input.brideName !== undefined
          ? input.brideName || undefined
          : keepPrevious
            ? previousWedding?.brideName
            : undefined;
      const groomName =
        input.groomName !== undefined
          ? input.groomName || undefined
          : keepPrevious
            ? previousWedding?.groomName
            : undefined;
      event.set('weddingDetails', compactWedding(familyName, brideName, groomName));
      event.set('bhandaraDetails', undefined);
    } else {
      event.set('bhandaraDetails', undefined);
      event.set('weddingDetails', undefined);
    }

    // Evidence photo: replace with a live camera capture when a new file is sent,
    // clear when asked. Untouched legacy photos (including old UPLOAD ones) stay as-is.
    if (files.evidencePhoto && evidenceUpload) {
      const { photo, ref } = await uploadEvidence(
        files.evidencePhoto,
        evidenceUpload.detected,
        evidenceUpload.capturedAt,
      );
      newRefs.push(ref);
      for (const oldPhoto of event.evidencePhotos ?? []) oldRefs.push(photoRef(oldPhoto));
      event.evidencePhotos = [photo];
    } else if (input.removeEvidencePhoto) {
      for (const oldPhoto of event.evidencePhotos ?? []) oldRefs.push(photoRef(oldPhoto));
      event.evidencePhotos = [];
    }

    // Invitation card: replace when a new file is sent, clear when asked.
    if (files.invitationCard && invitationDetected) {
      const { card, ref } = await uploadInvitation(files.invitationCard, invitationDetected);
      newRefs.push(ref);
      if (event.invitationCard) oldRefs.push(cardRef(event.invitationCard));
      event.set('invitationCard', card);
    } else if (input.removeInvitationCard) {
      if (event.invitationCard) oldRefs.push(cardRef(event.invitationCard));
      event.set('invitationCard', null);
    }

    // A future-dated event that was EXPIRED (e.g. rescheduled) becomes ACTIVE again.
    if (event.status === 'EXPIRED' && event.eventDateTime.getTime() > Date.now()) {
      event.status = 'ACTIVE';
    }

    await event.save();
  } catch (error) {
    await destroyFiles(newRefs);
    throw error;
  }

  // Only remove replaced files after the database update succeeded.
  await destroyFiles(oldRefs);

  return serializeDocument(event, userId);
}

export async function removeEvent(eventId: string, userId: string): Promise<{ id: string; status: 'REMOVED' }> {
  const event = await EventModel.findById(eventId);
  if (!event || event.status === 'REMOVED') {
    throw AppError.notFound('This event could not be found. It may have already been removed.', 'EVENT_NOT_FOUND');
  }
  if (String(event.createdBy) !== userId) {
    throw AppError.forbidden('You can only delete updates that you submitted.', 'NOT_EVENT_OWNER');
  }

  event.status = 'REMOVED';
  await event.save();

  return { id: String(event._id), status: 'REMOVED' };
}
