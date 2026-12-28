import { Schema, model, type HydratedDocument, type Model } from 'mongoose';

export const NOTIFICATION_LOCATION_SOURCES = ['DEVICE', 'MANUAL'] as const;
export type NotificationLocationSource = (typeof NOTIFICATION_LOCATION_SOURCES)[number];

/** Private alert location (GeoJSON Point). Only ever returned to the signed-in owner. */
export interface NotificationLocation {
  type: 'Point';
  /** [longitude, latitude] — GeoJSON order. */
  coordinates: [number, number];
  source: NotificationLocationSource;
  /** Human-readable label chosen/shown only to the owner. */
  label: string;
  updatedAt: Date;
}

export interface IUser {
  name: string;
  email: string;
  /** bcrypt hash. Never returned by API responses (excluded by default + toJSON transform). */
  passwordHash: string;
  /** Optional public profile image (https URL or local /uploads path). Never private. */
  profileImage?: string | null;
  /** Whether the user opted in to nearby event alerts. Absent/false on existing accounts. */
  pushEnabled?: boolean;
  /** Private alert location; absent when the user has not set one or deleted it. */
  notificationLocation?: NotificationLocation | null;
  createdAt: Date;
}

export type UserDocument = HydratedDocument<IUser>;

const notificationLocationSchema = new Schema<NotificationLocation>(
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
        message: 'Notification location must be [longitude, latitude] within valid ranges.',
      },
    },
    source: { type: String, enum: NOTIFICATION_LOCATION_SOURCES, required: true },
    label: { type: String, trim: true, maxlength: 160, default: '' },
    updatedAt: { type: Date, required: true, default: Date.now },
  },
  { _id: false },
);

const userSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 60 },
    email: { type: String, required: true, lowercase: true, trim: true, maxlength: 254 },
    passwordHash: { type: String, required: true, select: false },
    profileImage: { type: String, default: null, maxlength: 500 },
    pushEnabled: { type: Boolean, default: false },
    // No `default: null`: the field is simply absent until the user sets a location,
    // so the sparse 2dsphere index only contains real points.
    notificationLocation: { type: notificationLocationSchema, default: undefined },
    createdAt: { type: Date, default: Date.now, immutable: true },
  },
  {
    versionKey: false,
    collection: 'users',
  },
);

userSchema.index({ email: 1 }, { unique: true });
// Geospatial lookup of opted-in users within 10 km of a newly published event.
userSchema.index({ notificationLocation: '2dsphere' }, { sparse: true });

userSchema.set('toJSON', {
  transform: (_doc, ret) => {
    const safe = ret as unknown as Record<string, unknown>;
    safe.id = String(safe._id);
    delete safe._id;
    delete safe.passwordHash;
    delete safe.pushEnabled;
    delete safe.notificationLocation;
    delete safe.__v;
    return safe as unknown as typeof ret;
  },
});

export const UserModel: Model<IUser> = model<IUser>('User', userSchema);
