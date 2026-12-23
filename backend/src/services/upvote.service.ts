import { Types } from 'mongoose';
import { EventModel } from '../models/Event.js';
import { EventUpvoteModel } from '../models/EventUpvote.js';
import { AppError } from '../utils/AppError.js';
import { isDuplicateKeyError } from '../utils/mongo.js';

export interface UpvoteState {
  upvoted: boolean;
  upvoteCount: number;
}

async function assertEventExists(eventId: string): Promise<void> {
  const event = await EventModel.findById(eventId).select('status').lean();
  if (!event || event.status === 'REMOVED') {
    throw AppError.notFound('This event could not be found. It may have been removed.', 'EVENT_NOT_FOUND');
  }
}

export async function addUpvote(eventId: string, userId: string): Promise<UpvoteState> {
  const event = await EventModel.findById(eventId).select('status eventDateTime').lean();
  if (!event || event.status === 'REMOVED') {
    throw AppError.notFound('This event could not be found. It may have been removed.', 'EVENT_NOT_FOUND');
  }
  if (event.status !== 'ACTIVE' || event.eventDateTime.getTime() <= Date.now()) {
    throw AppError.conflict('Only upcoming active events can be upvoted.', 'EVENT_NOT_ACTIVE');
  }

  const eventObjectId = new Types.ObjectId(eventId);

  try {
    await EventUpvoteModel.create({
      userId: new Types.ObjectId(userId),
      eventId: eventObjectId,
    });
  } catch (error) {
    // The unique { userId, eventId } index rejects duplicates, including simultaneous requests.
    if (isDuplicateKeyError(error)) {
      throw AppError.conflict('You have already upvoted this event.', 'ALREADY_UPVOTED');
    }
    throw error;
  }

  const upvoteCount = await EventUpvoteModel.countDocuments({ eventId: eventObjectId });
  return { upvoted: true, upvoteCount };
}

export async function removeUpvote(eventId: string, userId: string): Promise<UpvoteState> {
  await assertEventExists(eventId);

  const eventObjectId = new Types.ObjectId(eventId);
  const result = await EventUpvoteModel.deleteOne({
    eventId: eventObjectId,
    userId: new Types.ObjectId(userId),
  });

  if (result.deletedCount === 0) {
    throw AppError.notFound('You have not upvoted this event.', 'UPVOTE_NOT_FOUND');
  }

  const upvoteCount = await EventUpvoteModel.countDocuments({ eventId: eventObjectId });
  return { upvoted: false, upvoteCount };
}

export async function getUpvoteState(eventId: string, viewerId?: string | null): Promise<UpvoteState> {
  await assertEventExists(eventId);

  const eventObjectId = new Types.ObjectId(eventId);
  const [upvoteCount, hasUpvoted] = await Promise.all([
    EventUpvoteModel.countDocuments({ eventId: eventObjectId }),
    viewerId && Types.ObjectId.isValid(viewerId)
      ? EventUpvoteModel.exists({ eventId: eventObjectId, userId: new Types.ObjectId(viewerId) }).then(Boolean)
      : Promise.resolve(false),
  ]);

  return { upvoted: Boolean(hasUpvoted), upvoteCount };
}
