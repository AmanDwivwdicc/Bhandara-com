import { Schema, model, type HydratedDocument, type Model, type Types } from 'mongoose';

export const EVENT_TYPES = ['BHANDARA', 'WEDDING', 'RECEPTION', 'SANGEET', 'OTHER'] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export const ACCESS_TYPES = ['PUBLIC', 'ORGANIZER_APPROVED', 'INVITATION_ONLY', 'UNKNOWN'] as const;
export type AccessType = (typeof ACCESS_TYPES)[number];

/** Only these access types are shown in default public discovery. */
export const DISCOVERABLE_ACCESS_TYPES: AccessType[] = ['PUBLIC', 'ORGANIZER_APPROVED'];

export const EVENT_STATUSES = ['ACTIVE', 'EXPIRED', 'REMOVED'] as const;
export type EventStatus = (typeof EVENT_STATUSES)[number];

/** Primary evidence is camera-only. UPLOAD is kept only to read legacy photos created before that rule. */
export const EVIDENCE_SOURCES = ['CAMERA', 'UPLOAD'] as const;
export type EvidenceSource = (typeof EVIDENCE_SOURCES)[number];

export const STORAGE_PROVIDERS = ['cloudinary', 'local'] as const;
export type StorageProvider = (typeof STORAGE_PROVIDERS)[number];

export interface GeoPoint {
  type: 'Point';
  /** [longitude, latitude] — GeoJSON order. */
  coordinates: [number, number];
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
  publicId?: string;
  provider: StorageProvider;
  resourceType?: string;
  /** Device-reported capture time for camera photos (untrusted metadata); null for legacy device uploads. */
  capturedAt?: Date | null;
  uploadedAt: Date;
  source: EvidenceSource;
}

export interface InvitationCard {
  fileUrl: string;
  downloadUrl: string;
  publicId?: string;
  provider: StorageProvider;
  resourceType?: string;
  fileType: string;
  fileName?: string;
  uploadedAt: Date;
}

export interface EventAttrs {
  createdBy: Types.ObjectId;
  eventName: string;
  eventType: EventType;
  venueName: string;
  venueAddress: string;
  location: GeoPoint;
  eventDateTime: Date;
  accessType: AccessType;
  bhandaraDetails?: BhandaraDetails;
  weddingDetails?: WeddingDetails;
  evidencePhotos: EvidencePhoto[];
  invitationCard?: InvitationCard | null;
  status: EventStatus;
  createdAt?: Date;
  updatedAt?: Date;
}

export type EventDocument = HydratedDocument<EventAttrs>;

const geoPointSchema = new Schema<GeoPoint>(
  {
    type: { type: String, enum: ['Point'], required: true, default: 'Point' },
    coordinates: {
      type: [Number],
      required: true,
      validate: {
        validator: (value: number[]) =>
          Array.isArray(value) &&
          value.length === 2 &&
          Number.isFinite(value[0]) &&
          Number.isFinite(value[1]) &&
          (value[0] as number) >= -180 &&
          (value[0] as number) <= 180 &&
          (value[1] as number) >= -90 &&
          (value[1] as number) <= 90,
        message: 'Location must be [longitude, latitude] within valid ranges.',
      },
    },
  },
  { _id: false },
);

const bhandaraDetailsSchema = new Schema<BhandaraDetails>(
  {
    majorDishes: { type: [String], default: undefined },
    approximateCrowd: { type: Number, min: 0, max: 1_000_000 },
  },
  { _id: false },
);

const weddingDetailsSchema = new Schema<WeddingDetails>(
  {
    familyName: { type: String, trim: true, maxlength: 80 },
    brideName: { type: String, trim: true, maxlength: 80 },
    groomName: { type: String, trim: true, maxlength: 80 },
  },
  { _id: false },
);

const evidencePhotoSchema = new Schema<EvidencePhoto>(
  {
    imageUrl: { type: String, required: true },
    publicId: { type: String },
    provider: { type: String, enum: STORAGE_PROVIDERS, required: true },
    resourceType: { type: String },
    capturedAt: { type: Date, default: null },
    uploadedAt: { type: Date, required: true },
    source: { type: String, enum: EVIDENCE_SOURCES, required: true, default: 'UPLOAD' },
  },
  { _id: false },
);

const invitationCardSchema = new Schema<InvitationCard>(
  {
    fileUrl: { type: String, required: true },
    downloadUrl: { type: String, required: true },
    publicId: { type: String },
    provider: { type: String, enum: STORAGE_PROVIDERS, required: true },
    resourceType: { type: String },
    fileType: { type: String, required: true },
    fileName: { type: String },
    uploadedAt: { type: Date, required: true },
  },
  { _id: false },
);

const eventSchema = new Schema<EventAttrs>(
  {
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    eventName: { type: String, required: true, trim: true, minlength: 3, maxlength: 120 },
    eventType: { type: String, enum: EVENT_TYPES, required: true },
    venueName: { type: String, required: true, trim: true, minlength: 2, maxlength: 150 },
    venueAddress: { type: String, required: true, trim: true, minlength: 5, maxlength: 300 },
    location: { type: geoPointSchema, required: true },
    eventDateTime: { type: Date, required: true },
    accessType: { type: String, enum: ACCESS_TYPES, required: true },
    bhandaraDetails: { type: bhandaraDetailsSchema, default: undefined },
    weddingDetails: { type: weddingDetailsSchema, default: undefined },
    evidencePhotos: { type: [evidencePhotoSchema], default: [] },
    invitationCard: { type: invitationCardSchema, default: null },
    status: { type: String, enum: EVENT_STATUSES, required: true, default: 'ACTIVE' },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: 'events',
  },
);

// Geospatial index used by GET /api/events/nearby ($geoNear).
eventSchema.index({ location: '2dsphere' });
// Supports discovery filters and the expiry job.
eventSchema.index({ status: 1, eventDateTime: 1, accessType: 1 });
// Supports "My Events" and duplicate-submission checks.
eventSchema.index({ createdBy: 1, createdAt: -1 });

export const EventModel: Model<EventAttrs> = model<EventAttrs>('Event', eventSchema);
