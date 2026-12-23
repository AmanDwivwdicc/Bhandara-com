import { EventModel } from '../models/Event.js';

/**
 * Flips ACTIVE events whose scheduled time has passed to EXPIRED.
 * Discovery queries also filter by eventDateTime > now, so expired events
 * disappear immediately even between cleanup runs.
 */
export async function expirePastEvents(now: Date = new Date()): Promise<number> {
  const result = await EventModel.updateMany(
    { status: 'ACTIVE', eventDateTime: { $lte: now } },
    { $set: { status: 'EXPIRED' } },
  );
  return result.modifiedCount;
}
