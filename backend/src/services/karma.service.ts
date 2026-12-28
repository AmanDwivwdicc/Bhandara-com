import { Types, type PipelineStage } from 'mongoose';
import { getKarmaBadge, getNextKarmaBadge, type KarmaBadge } from '../config/karma.js';
import { EventModel } from '../models/Event.js';
import { EventUpvoteModel } from '../models/EventUpvote.js';

export interface KarmaSummary {
  karma: number;
  updatesCount: number;
}

export interface LeaderboardEntry {
  rank: number;
  id: string;
  name: string;
  profileImage: string | null;
  karma: number;
  updatesCount: number;
  badge: KarmaBadge;
  isViewer: boolean;
}

export interface LeaderboardMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface LeaderboardResult {
  items: LeaderboardEntry[];
  meta: LeaderboardMeta;
}

export interface MyKarma {
  karma: number;
  updatesCount: number;
  rank: number | null;
  totalRanked: number;
  badge: KarmaBadge;
  nextBadge: KarmaBadge | null;
}

/**
 * Only https URLs and local development /uploads paths are accepted as profile
 * images. Anything else (javascript:, data:, other hosts) becomes null.
 */
export function safeProfileImage(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/^\/uploads\/[A-Za-z0-9._/-]+$/.test(trimmed) && !trimmed.includes('..')) return trimmed;
  try {
    const url = new URL(trimmed);
    if (url.protocol === 'https:') return url.toString();
    if (url.protocol === 'http:' && (url.hostname === 'localhost' || url.hostname === '127.0.0.1')) {
      return url.toString();
    }
  } catch {
    // Not a valid URL.
  }
  return null;
}

/**
 * Karma is always derived from valid upvotes: an upvote row on an event that
 * still exists (not REMOVED), where the voter is not the event's creator.
 * Nothing is cached or incremented, so retries/duplicates/concurrent requests
 * can never award points twice and removing an upvote or event reverses them.
 */
export async function getUserKarmaSummary(userId: string): Promise<KarmaSummary> {
  if (!Types.ObjectId.isValid(userId)) return { karma: 0, updatesCount: 0 };
  const ownerId = new Types.ObjectId(userId);

  const events = await EventModel.find({ createdBy: ownerId, status: { $ne: 'REMOVED' } })
    .select('_id')
    .lean();
  if (events.length === 0) return { karma: 0, updatesCount: 0 };

  const eventIds = events.map((event) => event._id);
  const karma = await EventUpvoteModel.countDocuments({
    eventId: { $in: eventIds },
    userId: { $ne: ownerId },
  });
  return { karma, updatesCount: events.length };
}

/** Batched karma summaries for event lists (organizer karma on cards). */
export async function getKarmaSummaries(userIds: Array<string | Types.ObjectId>): Promise<Map<string, KarmaSummary>> {
  const summaries = new Map<string, KarmaSummary>();
  const uniqueIds: Types.ObjectId[] = [];
  const seen = new Set<string>();

  for (const raw of userIds) {
    const id = String(raw);
    if (seen.has(id) || !Types.ObjectId.isValid(id)) continue;
    seen.add(id);
    uniqueIds.push(new Types.ObjectId(id));
  }
  if (uniqueIds.length === 0) return summaries;

  const [updateRows, karmaRows] = await Promise.all([
    EventModel.aggregate<{ _id: Types.ObjectId; updatesCount: number }>([
      { $match: { createdBy: { $in: uniqueIds }, status: { $ne: 'REMOVED' } } },
      { $group: { _id: '$createdBy', updatesCount: { $sum: 1 } } },
    ]),
    EventUpvoteModel.aggregate<{ _id: Types.ObjectId; karma: number }>([
      { $lookup: { from: 'events', localField: 'eventId', foreignField: '_id', as: 'event' } },
      { $unwind: '$event' },
      { $match: { 'event.status': { $ne: 'REMOVED' }, 'event.createdBy': { $in: uniqueIds } } },
      { $match: { $expr: { $ne: ['$userId', '$event.createdBy'] } } },
      { $group: { _id: '$event.createdBy', karma: { $sum: 1 } } },
    ]),
  ]);

  for (const id of uniqueIds) {
    summaries.set(String(id), { karma: 0, updatesCount: 0 });
  }
  for (const row of updateRows) {
    const current = summaries.get(String(row._id));
    if (current) current.updatesCount = row.updatesCount;
  }
  for (const row of karmaRows) {
    const current = summaries.get(String(row._id));
    if (current) current.karma = row.karma;
  }
  return summaries;
}

interface RankedUserRow {
  _id: Types.ObjectId;
  name: string;
  profileImage?: string | null;
  karma: number;
  updatesCount: number;
}

/**
 * Ranked contributor list: karma desc, then updates contributed desc, then the
 * earlier account (createdAt asc, _id asc) so ties are deterministic on every
 * page and between requests. Users with zero karma never enter the list.
 */
const RANKED_USERS_PIPELINE: PipelineStage[] = [
  { $lookup: { from: 'events', localField: 'eventId', foreignField: '_id', as: 'event' } },
  { $unwind: '$event' },
  { $match: { 'event.status': { $ne: 'REMOVED' } } },
  { $match: { $expr: { $ne: ['$userId', '$event.createdBy'] } } },
  { $group: { _id: '$event.createdBy', karma: { $sum: 1 } } },
  { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'user' } },
  { $unwind: '$user' },
  {
    $lookup: {
      from: 'events',
      let: { ownerId: '$_id' },
      pipeline: [
        {
          $match: {
            $expr: {
              $and: [{ $eq: ['$createdBy', '$$ownerId'] }, { $ne: ['$status', 'REMOVED'] }],
            },
          },
        },
        { $count: 'count' },
      ],
      as: 'eventStats',
    },
  },
  {
    $addFields: {
      updatesCount: { $ifNull: [{ $arrayElemAt: ['$eventStats.count', 0] }, 0] },
    },
  },
  {
    $project: {
      karma: 1,
      updatesCount: 1,
      name: '$user.name',
      profileImage: '$user.profileImage',
      userCreatedAt: '$user.createdAt',
    },
  },
  { $sort: { karma: -1, updatesCount: -1, userCreatedAt: 1, _id: 1 } },
];

export async function getLeaderboard(
  query: { page: number; limit: number },
  viewerId?: string | null,
): Promise<LeaderboardResult> {
  const skip = (query.page - 1) * query.limit;

  const [facet] = await EventUpvoteModel.aggregate<{
    items: RankedUserRow[];
    totalCount: Array<{ count: number }>;
  }>([
    ...RANKED_USERS_PIPELINE,
    {
      $facet: {
        items: [{ $skip: skip }, { $limit: query.limit }],
        totalCount: [{ $count: 'count' }],
      },
    },
  ]);

  const rows = facet?.items ?? [];
  const total = facet?.totalCount[0]?.count ?? 0;

  const items: LeaderboardEntry[] = rows.map((row, index) => ({
    rank: skip + index + 1,
    id: String(row._id),
    name: row.name,
    profileImage: safeProfileImage(row.profileImage),
    karma: row.karma,
    updatesCount: row.updatesCount,
    badge: getKarmaBadge(row.karma),
    isViewer: Boolean(viewerId && String(row._id) === viewerId),
  }));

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

export async function getMyKarma(userId: string): Promise<MyKarma> {
  const [summary, rankedIds] = await Promise.all([
    getUserKarmaSummary(userId),
    EventUpvoteModel.aggregate<{ _id: Types.ObjectId }>([
      ...RANKED_USERS_PIPELINE,
      { $project: { _id: 1 } },
    ]),
  ]);

  const index = rankedIds.findIndex((row) => String(row._id) === userId);

  return {
    karma: summary.karma,
    updatesCount: summary.updatesCount,
    rank: index >= 0 ? index + 1 : null,
    totalRanked: rankedIds.length,
    badge: getKarmaBadge(summary.karma),
    nextBadge: getNextKarmaBadge(summary.karma),
  };
}
