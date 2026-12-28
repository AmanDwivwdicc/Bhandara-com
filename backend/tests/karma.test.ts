import { Types } from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { getKarmaBadge, getNextKarmaBadge } from '../src/config/karma.js';
import { EventModel } from '../src/models/Event.js';
import { EventUpvoteModel } from '../src/models/EventUpvote.js';
import { UserModel } from '../src/models/User.js';
import { safeProfileImage } from '../src/services/karma.service.js';
import {
  clearCollections,
  createEventViaApi,
  CSRF,
  registerUser,
  setupTestApp,
  teardownTestApp,
  type TestAgent,
  type TestContext,
} from './helpers.js';

async function upvote(agent: TestAgent, eventId: string) {
  return agent.post(`/api/events/${eventId}/upvote`).set(CSRF);
}

describe('karma rank configuration', () => {
  it('maps karma totals to the centralized rank table', () => {
    const cases: Array<[number, string, string, number]> = [
      [0, 'BACHELOR_I', 'Bachelor', 0],
      [9, 'BACHELOR_I', 'Bachelor', 0],
      [10, 'BACHELOR_II', 'Bachelor', 10],
      [49, 'BACHELOR_II', 'Bachelor', 10],
      [50, 'SADHU', 'Sadhu', 50],
      [149, 'SADHU', 'Sadhu', 50],
      [150, 'DEVTA', 'Devta', 150],
      [499, 'DEVTA', 'Devta', 150],
      [500, 'BHOJ_RAJ', 'Bhoj Raj', 500],
      [10_000, 'BHOJ_RAJ', 'Bhoj Raj', 500],
    ];

    for (const [karma, key, label, minKarma] of cases) {
      expect(getKarmaBadge(karma)).toEqual({ key, label, minKarma });
    }
    // Negative or non-numeric values fall back to the first tier.
    expect(getKarmaBadge(-5)).toEqual({ key: 'BACHELOR_I', label: 'Bachelor', minKarma: 0 });
    expect(getKarmaBadge(Number.NaN)).toEqual({ key: 'BACHELOR_I', label: 'Bachelor', minKarma: 0 });

    expect(getNextKarmaBadge(0)).toEqual({ key: 'BACHELOR_II', label: 'Bachelor', minKarma: 10 });
    expect(getNextKarmaBadge(9)).toEqual({ key: 'BACHELOR_II', label: 'Bachelor', minKarma: 10 });
    expect(getNextKarmaBadge(10)).toEqual({ key: 'SADHU', label: 'Sadhu', minKarma: 50 });
    expect(getNextKarmaBadge(49)).toEqual({ key: 'SADHU', label: 'Sadhu', minKarma: 50 });
    expect(getNextKarmaBadge(50)).toEqual({ key: 'DEVTA', label: 'Devta', minKarma: 150 });
    expect(getNextKarmaBadge(150)).toEqual({ key: 'BHOJ_RAJ', label: 'Bhoj Raj', minKarma: 500 });
    expect(getNextKarmaBadge(499)).toEqual({ key: 'BHOJ_RAJ', label: 'Bhoj Raj', minKarma: 500 });
    expect(getNextKarmaBadge(500)).toBeNull();
  });
});

describe('safeProfileImage', () => {
  it('accepts https and local upload paths only', () => {
    expect(safeProfileImage('https://cdn.example.com/a.jpg')).toBe('https://cdn.example.com/a.jpg');
    expect(safeProfileImage('/uploads/avatars/a.png')).toBe('/uploads/avatars/a.png');
    expect(safeProfileImage('http://localhost:5000/uploads/a.png')).toBe('http://localhost:5000/uploads/a.png');
    expect(safeProfileImage('javascript:alert(1)')).toBeNull();
    expect(safeProfileImage('data:image/svg+xml,<svg/>')).toBeNull();
    expect(safeProfileImage('/uploads/../secret')).toBeNull();
    expect(safeProfileImage('http://evil.example.com/a.jpg')).toBeNull();
    expect(safeProfileImage(null)).toBeNull();
    expect(safeProfileImage(42)).toBeNull();
  });
});

describe('Karma & Leaderboard API', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await setupTestApp();
  });

  afterAll(async () => {
    await teardownTestApp(ctx);
  });

  beforeEach(async () => {
    await clearCollections();
  });

  it('awards 1 karma point per valid upvote on leaderboard, account summary and event cards', async () => {
    const owner = await registerUser(ctx.app, { name: 'Asha Verma' });
    const voter1 = await registerUser(ctx.app, { name: 'Voter One' });
    const voter2 = await registerUser(ctx.app, { name: 'Voter Two' });
    const { id } = await createEventViaApi(owner.agent);

    expect((await upvote(voter1.agent, id)).status).toBe(201);
    expect((await upvote(voter2.agent, id)).status).toBe(201);

    // Public event payload includes the organizer's derived karma + badge.
    const detail = await request(ctx.app).get(`/api/events/${id}`);
    expect(detail.status).toBe(200);
    expect(detail.body.data.organizer).toEqual({
      name: 'Asha Verma',
      karma: 2,
      badge: { key: 'BACHELOR_I', label: 'Bachelor', minKarma: 0 },
    });

    // Leaderboard works logged out.
    const publicBoard = await request(ctx.app).get('/api/leaderboard');
    expect(publicBoard.status).toBe(200);
    expect(publicBoard.body.meta).toEqual({ page: 1, limit: 10, total: 1, totalPages: 1 });
    expect(publicBoard.body.data).toEqual([
      {
        rank: 1,
        id: owner.user.id,
        name: 'Asha Verma',
        profileImage: null,
        karma: 2,
        updatesCount: 1,
        badge: { key: 'BACHELOR_I', label: 'Bachelor', minKarma: 0 },
        isViewer: false,
      },
    ]);

    // A logged-in user sees whether a row is theirs, without affecting ranking.
    const viewerBoard = await voter1.agent.get('/api/leaderboard');
    expect(viewerBoard.body.data).toHaveLength(1);
    expect(viewerBoard.body.data[0].isViewer).toBe(false);

    const ownerBoard = await owner.agent.get('/api/leaderboard');
    expect(ownerBoard.body.data[0].isViewer).toBe(true);

    const mine = await owner.agent.get('/api/leaderboard/me');
    expect(mine.status).toBe(200);
    expect(mine.headers['cache-control']).toBe('no-store');
    expect(mine.body.data).toEqual({
      karma: 2,
      updatesCount: 1,
      rank: 1,
      totalRanked: 1,
      badge: { key: 'BACHELOR_I', label: 'Bachelor', minKarma: 0 },
      nextBadge: { key: 'BACHELOR_II', label: 'Bachelor', minKarma: 10 },
    });

    // Voters did not receive karma for giving upvotes.
    const voterMine = await voter1.agent.get('/api/leaderboard/me');
    expect(voterMine.body.data).toMatchObject({
      karma: 0,
      updatesCount: 0,
      rank: null,
      totalRanked: 1,
      badge: { key: 'BACHELOR_I', label: 'Bachelor', minKarma: 0 },
    });

    // Leaderboard "me" requires authentication.
    expect((await request(ctx.app).get('/api/leaderboard/me')).status).toBe(401);
  });

  it('never awards karma for self-upvotes', async () => {
    const owner = await registerUser(ctx.app, { name: 'Self Voter' });
    const other = await registerUser(ctx.app, { name: 'Other Voter' });
    const { id } = await createEventViaApi(owner.agent);

    const selfVote = await upvote(owner.agent, id);
    expect(selfVote.status).toBe(201);
    expect(selfVote.body.data).toEqual({ upvoted: true, upvoteCount: 1 });

    const mine = await owner.agent.get('/api/leaderboard/me');
    expect(mine.body.data).toMatchObject({ karma: 0, updatesCount: 1, rank: null, totalRanked: 0 });

    const board = await request(ctx.app).get('/api/leaderboard');
    expect(board.body.data).toEqual([]);
    expect(board.body.meta).toEqual({ page: 1, limit: 10, total: 0, totalPages: 0 });

    const detail = await request(ctx.app).get(`/api/events/${id}`);
    expect(detail.body.data.upvoteCount).toBe(1);
    expect(detail.body.data.organizer.karma).toBe(0);

    // A genuine upvote from someone else still counts.
    expect((await upvote(other.agent, id)).status).toBe(201);
    const after = await owner.agent.get('/api/leaderboard/me');
    expect(after.body.data).toMatchObject({ karma: 1, rank: 1, totalRanked: 1 });
  });

  it('never awards duplicate points from repeated or concurrent duplicate upvotes', async () => {
    const owner = await registerUser(ctx.app);
    const voter1 = await registerUser(ctx.app, { name: 'Repeat Voter' });
    const voter2 = await registerUser(ctx.app, { name: 'Burst Voter' });
    const { id } = await createEventViaApi(owner.agent);

    expect((await upvote(voter1.agent, id)).status).toBe(201);
    const duplicate = await upvote(voter1.agent, id);
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('ALREADY_UPVOTED');

    let mine = await owner.agent.get('/api/leaderboard/me');
    expect(mine.body.data.karma).toBe(1);

    // Six simultaneous requests from the same voter: exactly one succeeds.
    const burst = await Promise.all(Array.from({ length: 6 }, () => upvote(voter2.agent, id)));
    expect(burst.filter((response) => response.status === 201)).toHaveLength(1);
    expect(burst.filter((response) => response.status === 409)).toHaveLength(5);

    mine = await owner.agent.get('/api/leaderboard/me');
    expect(mine.body.data.karma).toBe(2);
    expect(await EventUpvoteModel.countDocuments({ eventId: id })).toBe(2);
  });

  it('reverses the karma point when an upvote is removed and re-awards it on a new upvote', async () => {
    const owner = await registerUser(ctx.app);
    const voter = await registerUser(ctx.app);
    const { id } = await createEventViaApi(owner.agent);

    await upvote(voter.agent, id);
    expect((await owner.agent.get('/api/leaderboard/me')).body.data.karma).toBe(1);

    const removed = await voter.agent.delete(`/api/events/${id}/upvote`).set(CSRF);
    expect(removed.status).toBe(200);
    expect((await owner.agent.get('/api/leaderboard/me')).body.data).toMatchObject({ karma: 0, rank: null });

    const board = await request(ctx.app).get('/api/leaderboard');
    expect(board.body.data).toEqual([]);

    await upvote(voter.agent, id);
    expect((await owner.agent.get('/api/leaderboard/me')).body.data).toMatchObject({ karma: 1, rank: 1 });
  });

  it('reverses karma from a removed event and ignores its leftover upvote rows', async () => {
    const owner = await registerUser(ctx.app, { name: 'Event Owner' });
    const voter1 = await registerUser(ctx.app, { name: 'Voter A' });
    const voter2 = await registerUser(ctx.app, { name: 'Voter B' });

    const first = await createEventViaApi(owner.agent, { eventName: 'First Bhandara' });
    const second = await createEventViaApi(owner.agent, { eventName: 'Second Bhandara' });

    await upvote(voter1.agent, first.id);
    await upvote(voter2.agent, first.id);
    await upvote(voter1.agent, second.id);

    let mine = await owner.agent.get('/api/leaderboard/me');
    expect(mine.body.data).toMatchObject({ karma: 3, updatesCount: 2, rank: 1 });

    const removed = await owner.agent.delete(`/api/events/${first.id}`).set(CSRF);
    expect(removed.status).toBe(200);

    mine = await owner.agent.get('/api/leaderboard/me');
    expect(mine.body.data).toMatchObject({ karma: 1, updatesCount: 1, rank: 1 });

    // The delete is a soft status change, so the upvote rows still exist but no longer earn karma.
    expect(await EventUpvoteModel.countDocuments({ eventId: first.id })).toBe(2);
    expect(await EventModel.countDocuments({ _id: first.id, status: 'REMOVED' })).toBe(1);

    // Upvoting a removed event is still rejected.
    const third = await registerUser(ctx.app);
    expect((await upvote(third.agent, first.id)).status).toBe(404);

    await owner.agent.delete(`/api/events/${second.id}`).set(CSRF);
    mine = await owner.agent.get('/api/leaderboard/me');
    expect(mine.body.data).toMatchObject({ karma: 0, updatesCount: 0, rank: null, totalRanked: 0 });

    const board = await request(ctx.app).get('/api/leaderboard');
    expect(board.body.data).toEqual([]);
    expect(board.body.meta).toEqual({ page: 1, limit: 10, total: 0, totalPages: 0 });
  });

  it('keeps karma consistent under concurrent upvotes from different users', async () => {
    const owner = await registerUser(ctx.app);
    const { id } = await createEventViaApi(owner.agent);
    const voters = await Promise.all(
      Array.from({ length: 8 }, (_, index) => registerUser(ctx.app, { name: `Burst Voter ${index}` })),
    );

    // Each voter sends two simultaneous requests; only one per voter may count.
    const responses = await Promise.all(
      voters.flatMap((voter) => [upvote(voter.agent, id), upvote(voter.agent, id)]),
    );
    expect(responses.filter((response) => response.status === 201)).toHaveLength(8);
    expect(responses.filter((response) => response.status === 409)).toHaveLength(8);

    const mine = await owner.agent.get('/api/leaderboard/me');
    expect(mine.body.data).toMatchObject({ karma: 8, updatesCount: 1, rank: 1, totalRanked: 1 });
    expect((await request(ctx.app).get(`/api/events/${id}`)).body.data.upvoteCount).toBe(8);
  });

  it('orders the leaderboard deterministically with tie-breakers and server-side pagination', async () => {
    // Registration order also fixes createdAt/_id order for ties.
    const alice = await registerUser(ctx.app, { name: 'Alice' });
    const bob = await registerUser(ctx.app, { name: 'Bob' });
    const carol = await registerUser(ctx.app, { name: 'Carol' });
    const dave = await registerUser(ctx.app, { name: 'Dave' });
    const erin = await registerUser(ctx.app, { name: 'Erin' });

    const alice1 = await createEventViaApi(alice.agent, { eventName: 'Alice Event 1' });
    const alice2 = await createEventViaApi(alice.agent, { eventName: 'Alice Event 2' });
    const bob1 = await createEventViaApi(bob.agent, { eventName: 'Bob Event 1' });
    const carol1 = await createEventViaApi(carol.agent, { eventName: 'Carol Event 1' });
    const carol2 = await createEventViaApi(carol.agent, { eventName: 'Carol Event 2' });
    const dave1 = await createEventViaApi(dave.agent, { eventName: 'Dave Event 1' });
    // Erin: one update, zero upvotes -> not ranked.
    await createEventViaApi(erin.agent, { eventName: 'Erin Event 1' });

    // Alice: 6 valid upvotes across 2 updates. A self-upvote must not count.
    for (const voter of [bob, carol, dave]) {
      await upvote(voter.agent, alice1.id);
      await upvote(voter.agent, alice2.id);
    }
    // Alice's self-upvote is ignored for karma but still appears in the event's upvote count.
    expect((await upvote(alice.agent, alice1.id)).status).toBe(201);
    // Bob: 3 valid upvotes across 1 update.
    for (const voter of [alice, carol, dave]) await upvote(voter.agent, bob1.id);
    // Carol: 6 valid upvotes across 2 updates (ties Alice on karma + updates; Alice registered first).
    for (const voter of [alice, bob, dave]) {
      await upvote(voter.agent, carol1.id);
      await upvote(voter.agent, carol2.id);
    }
    // Dave: 3 valid upvotes across 1 update (ties Bob; Bob registered first).
    for (const voter of [alice, bob, carol]) await upvote(voter.agent, dave1.id);

    const expectedOrder = [
      { name: 'Alice', karma: 6, updatesCount: 2 },
      { name: 'Carol', karma: 6, updatesCount: 2 },
      { name: 'Bob', karma: 3, updatesCount: 1 },
      { name: 'Dave', karma: 3, updatesCount: 1 },
    ];

    const full = await request(ctx.app).get('/api/leaderboard');
    expect(full.status).toBe(200);
    expect(full.body.meta).toEqual({ page: 1, limit: 10, total: 4, totalPages: 1 });
    expect(full.body.data.map((row: { name: string }) => row.name)).toEqual(expectedOrder.map((row) => row.name));
    expect(
      full.body.data.map((row: { karma: number; updatesCount: number }) => ({
        karma: row.karma,
        updatesCount: row.updatesCount,
      })),
    ).toEqual(expectedOrder.map(({ karma, updatesCount }) => ({ karma, updatesCount })));
    expect(full.body.data.map((row: { rank: number }) => row.rank)).toEqual([1, 2, 3, 4]);
    expect(full.body.data.some((row: { name: string }) => row.name === 'Erin')).toBe(false);

    // Repeated requests return the same order.
    const repeated = await request(ctx.app).get('/api/leaderboard');
    expect(repeated.body.data).toEqual(full.body.data);

    // Server-side pagination keeps ranks continuous and never duplicates rows.
    const page1 = await request(ctx.app).get('/api/leaderboard').query({ page: 1, limit: 2 });
    expect(page1.status).toBe(200);
    expect(page1.body.meta).toEqual({ page: 1, limit: 2, total: 4, totalPages: 2 });
    expect(page1.body.data.map((row: { rank: number; name: string }) => [row.rank, row.name])).toEqual([
      [1, 'Alice'],
      [2, 'Carol'],
    ]);

    const page2 = await request(ctx.app).get('/api/leaderboard').query({ page: 2, limit: 2 });
    expect(page2.body.meta).toEqual({ page: 2, limit: 2, total: 4, totalPages: 2 });
    expect(page2.body.data.map((row: { rank: number; name: string }) => [row.rank, row.name])).toEqual([
      [3, 'Bob'],
      [4, 'Dave'],
    ]);

    const beyond = await request(ctx.app).get('/api/leaderboard').query({ page: 3, limit: 2 });
    expect(beyond.body.data).toEqual([]);
    expect(beyond.body.meta).toEqual({ page: 3, limit: 2, total: 4, totalPages: 2 });

    // "me" uses the exact same ordering for rank.
    const bobMe = await bob.agent.get('/api/leaderboard/me');
    expect(bobMe.body.data).toMatchObject({ karma: 3, updatesCount: 1, rank: 3, totalRanked: 4 });
    const erinMe = await erin.agent.get('/api/leaderboard/me');
    expect(erinMe.body.data).toMatchObject({ karma: 0, updatesCount: 1, rank: null, totalRanked: 4 });
  });

  it('updates badge tiers as karma accumulates and uses safe profile images', async () => {
    const owner = await registerUser(ctx.app, { name: 'Tier Climber' });
    const voters = await Promise.all(
      Array.from({ length: 10 }, (_, index) => registerUser(ctx.app, { name: `Tier Voter ${index}` })),
    );

    await UserModel.updateOne({ _id: owner.user.id }, { $set: { profileImage: 'https://cdn.example.com/owner.jpg' } });

    const first = await createEventViaApi(owner.agent, { eventName: 'Tier Event 1' });
    for (const voter of voters.slice(0, 9)) await upvote(voter.agent, first.id);

    let mine = await owner.agent.get('/api/leaderboard/me');
    expect(mine.body.data).toMatchObject({
      karma: 9,
      rank: 1,
      badge: { key: 'BACHELOR_I', label: 'Bachelor', minKarma: 0 },
      nextBadge: { key: 'BACHELOR_II', label: 'Bachelor', minKarma: 10 },
    });

    // Tenth valid upvote moves the owner into the 10-49 Bachelor tier.
    await upvote(voters[9]!.agent, first.id);
    mine = await owner.agent.get('/api/leaderboard/me');
    expect(mine.body.data).toMatchObject({
      karma: 10,
      rank: 1,
      badge: { key: 'BACHELOR_II', label: 'Bachelor', minKarma: 10 },
      nextBadge: { key: 'SADHU', label: 'Sadhu', minKarma: 50 },
    });

    const board = await request(ctx.app).get('/api/leaderboard');
    const entry = board.body.data.find((row: { id: string }) => row.id === owner.user.id);
    expect(entry).toMatchObject({
      name: 'Tier Climber',
      profileImage: 'https://cdn.example.com/owner.jpg',
      karma: 10,
      badge: { key: 'BACHELOR_II', label: 'Bachelor', minKarma: 10 },
    });
  });

  it('never exposes emails, password hashes or location data in leaderboard responses', async () => {
    const owner = await registerUser(ctx.app, { name: 'Privacy Owner' });
    const voter = await registerUser(ctx.app, { name: 'Privacy Voter' });
    const { id } = await createEventViaApi(owner.agent);
    await upvote(voter.agent, id);

    // Even if unsafe values are stored directly in the database, they are sanitized or omitted.
    await UserModel.collection.updateOne(
      { _id: new Types.ObjectId(owner.user.id) },
      { $set: { profileImage: 'data:image/svg+xml,<svg onload=alert(1)>' } },
    );

    const board = await request(ctx.app).get('/api/leaderboard');
    expect(board.status).toBe(200);
    expect(board.body.data).toHaveLength(1);
    expect(Object.keys(board.body.data[0]).sort()).toEqual(
      ['badge', 'id', 'isViewer', 'karma', 'name', 'profileImage', 'rank', 'updatesCount'].sort(),
    );
    expect(board.body.data[0].profileImage).toBeNull();

    const mine = await owner.agent.get('/api/leaderboard/me');
    expect(Object.keys(mine.body.data).sort()).toEqual(
      ['badge', 'karma', 'nextBadge', 'rank', 'totalRanked', 'updatesCount'].sort(),
    );

    const raw = `${JSON.stringify(board.body)}${JSON.stringify(mine.body)}`;
    expect(raw).not.toContain(owner.email);
    expect(raw).not.toContain(voter.email);
    expect(raw).not.toContain('passwordHash');
    expect(raw).not.toContain('email');
    expect(raw).not.toContain('location');
    expect(raw).not.toContain('coordinates');
  });

  it('validates leaderboard pagination parameters', async () => {
    expect((await request(ctx.app).get('/api/leaderboard').query({ page: 0 })).status).toBe(400);
    expect((await request(ctx.app).get('/api/leaderboard').query({ limit: 51 })).status).toBe(400);
    expect((await request(ctx.app).get('/api/leaderboard').query({ limit: 'abc' })).status).toBe(400);
    expect((await request(ctx.app).get('/api/leaderboard').query({ page: '1.5' })).status).toBe(400);

    const valid = await request(ctx.app).get('/api/leaderboard').query({ page: 1, limit: 50 });
    expect(valid.status).toBe(200);
    expect(valid.body.meta).toEqual({ page: 1, limit: 50, total: 0, totalPages: 0 });
  });
});
