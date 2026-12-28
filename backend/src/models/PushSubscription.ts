import { Schema, model, type HydratedDocument, type Model, type Types } from 'mongoose';

export interface PushSubscriptionKeys {
  p256dh: string;
  auth: string;
}

export interface IPushSubscription {
  userId: Types.ObjectId;
  /** Push service endpoint URL. Unique across devices; reassigned on account switch. Treat as a secret. */
  endpoint: string;
  keys: PushSubscriptionKeys;
  failureCount: number;
  lastFailureAt?: Date | null;
  lastSuccessAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export type PushSubscriptionDocument = HydratedDocument<IPushSubscription>;

const keysSchema = new Schema<PushSubscriptionKeys>(
  {
    p256dh: { type: String, required: true, maxlength: 200 },
    auth: { type: String, required: true, maxlength: 100 },
  },
  { _id: false },
);

const pushSubscriptionSchema = new Schema<IPushSubscription>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    endpoint: { type: String, required: true, unique: true, maxlength: 2048 },
    keys: { type: keysSchema, required: true },
    failureCount: { type: Number, default: 0, min: 0 },
    lastFailureAt: { type: Date, default: null },
    lastSuccessAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: 'push_subscriptions',
  },
);

// One browser/device endpoint = one row. Supports per-user subscription lookups and cleanup.
pushSubscriptionSchema.index({ userId: 1 });

export const PushSubscriptionModel: Model<IPushSubscription> = model<IPushSubscription>(
  'PushSubscription',
  pushSubscriptionSchema,
);
