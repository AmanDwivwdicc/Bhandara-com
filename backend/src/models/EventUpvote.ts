import { Schema, model, type HydratedDocument, type Model, type Types } from 'mongoose';

export interface IEventUpvote {
  userId: Types.ObjectId;
  eventId: Types.ObjectId;
  createdAt: Date;
}

export type EventUpvoteDocument = HydratedDocument<IEventUpvote>;

const eventUpvoteSchema = new Schema<IEventUpvote>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    eventId: { type: Schema.Types.ObjectId, ref: 'Event', required: true },
    createdAt: { type: Date, default: Date.now, immutable: true },
  },
  {
    versionKey: false,
    collection: 'event_upvotes',
  },
);

// One user can upvote an event only once. The unique index also makes
// simultaneous requests safe: MongoDB rejects the second insert atomically.
eventUpvoteSchema.index({ userId: 1, eventId: 1 }, { unique: true });
eventUpvoteSchema.index({ eventId: 1 });

export const EventUpvoteModel: Model<IEventUpvote> = model<IEventUpvote>('EventUpvote', eventUpvoteSchema);
