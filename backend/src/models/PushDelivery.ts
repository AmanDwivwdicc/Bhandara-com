import { Schema, model, type HydratedDocument, type Model, type Types } from 'mongoose';

export const PUSH_DELIVERY_STATUSES = ['PENDING', 'SENT', 'FAILED', 'SKIPPED'] as const;
export type PushDeliveryStatus = (typeof PUSH_DELIVERY_STATUSES)[number];

export interface IPushDelivery {
  eventId: Types.ObjectId;
  userId: Types.ObjectId;
  status: PushDeliveryStatus;
  /** Number of device subscriptions considered for this user. */
  deviceCount: number;
  sentCount: number;
  failedCount: number;
  /** How many failed subscriptions were removed as expired/invalid (404/410). */
  expiredCount: number;
  /** Safe, secret-free failure code (e.g. HTTP_410, NETWORK_ERROR). Null when delivered or not applicable. */
  errorCode?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export type PushDeliveryDocument = HydratedDocument<IPushDelivery>;

const pushDeliverySchema = new Schema<IPushDelivery>(
  {
    eventId: { type: Schema.Types.ObjectId, ref: 'Event', required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    status: { type: String, enum: PUSH_DELIVERY_STATUSES, required: true, default: 'PENDING' },
    deviceCount: { type: Number, default: 0, min: 0 },
    sentCount: { type: Number, default: 0, min: 0 },
    failedCount: { type: Number, default: 0, min: 0 },
    expiredCount: { type: Number, default: 0, min: 0 },
    errorCode: { type: String, default: null, maxlength: 60 },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: 'push_deliveries',
  },
);

// One delivery record per event per user: safe dedupe even if dispatch is triggered twice.
pushDeliverySchema.index({ eventId: 1, userId: 1 }, { unique: true });
pushDeliverySchema.index({ eventId: 1 });

export const PushDeliveryModel: Model<IPushDelivery> = model<IPushDelivery>('PushDelivery', pushDeliverySchema);
