import mongoose from 'mongoose';
import { EventModel } from '../models/Event.js';
import { EventReportModel } from '../models/EventReport.js';
import { EventUpvoteModel } from '../models/EventUpvote.js';
import { PushDeliveryModel } from '../models/PushDelivery.js';
import { PushSubscriptionModel } from '../models/PushSubscription.js';
import { UserModel } from '../models/User.js';
import dns from "node:dns";

dns.setDefaultResultOrder("ipv4first");

/**
 * Connects to MongoDB and makes sure every model's indexes exist.
 * `init()` is important: it builds the 2dsphere index and the unique
 * upvote index before the API starts serving traffic.
 */
export async function connectDatabase(uri: string): Promise<typeof mongoose> {
  mongoose.set('strictQuery', true);
  const connection = await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 15_000,
  });

  await Promise.all([
    UserModel.init(),
    EventModel.init(),
    EventUpvoteModel.init(),
    EventReportModel.init(),
    PushSubscriptionModel.init(),
    PushDeliveryModel.init(),
  ]);

  return connection;
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
