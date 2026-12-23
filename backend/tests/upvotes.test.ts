import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { EventModel } from '../src/models/Event.js';
import { EventUpvoteModel } from '../src/models/EventUpvote.js';
import {
  clearCollections,
  createEventViaApi,
  CSRF,
  registerUser,
  setupTestApp,
  teardownTestApp,
  type TestContext,
} from './helpers.js';

describe('Upvotes API', () => {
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

  it('requires authentication to upvote or remove an upvote', async () => {
    const { agent } = await registerUser(ctx.app);
    const { id } = await createEventViaApi(agent);

    expect((await request(ctx.app).post(`/api/events/${id}/upvote`).set(CSRF)).status).toBe(401);
    expect((await request(ctx.app).delete(`/api/events/${id}/upvote`).set(CSRF)).status).toBe(401);
  });

  it('adds an upvote once per user, counts correctly and exposes viewer state', async () => {
    const owner = await registerUser(ctx.app, { name: 'Owner' });
    const first = await registerUser(ctx.app, { name: 'First Voter' });
    const second = await registerUser(ctx.app, { name: 'Second Voter' });
    const { id } = await createEventViaApi(owner.agent);

    const vote1 = await first.agent.post(`/api/events/${id}/upvote`).set(CSRF);
    expect(vote1.status).toBe(201);
    expect(vote1.body.data).toEqual({ upvoted: true, upvoteCount: 1 });

    const duplicate = await first.agent.post(`/api/events/${id}/upvote`).set(CSRF);
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('ALREADY_UPVOTED');

    const vote2 = await second.agent.post(`/api/events/${id}/upvote`).set(CSRF);
    expect(vote2.status).toBe(201);
    expect(vote2.body.data).toEqual({ upvoted: true, upvoteCount: 2 });

    expect(await EventUpvoteModel.countDocuments({})).toBe(2);

    const stateAsFirst = await first.agent.get(`/api/events/${id}/upvotes`);
    expect(stateAsFirst.body.data).toEqual({ upvoted: true, upvoteCount: 2 });

    const stateAsOwner = await owner.agent.get(`/api/events/${id}/upvotes`);
    expect(stateAsOwner.body.data).toEqual({ upvoted: false, upvoteCount: 2 });

    const stateAnonymous = await request(ctx.app).get(`/api/events/${id}/upvotes`);
    expect(stateAnonymous.body.data).toEqual({ upvoted: false, upvoteCount: 2 });

    const detail = await first.agent.get(`/api/events/${id}`);
    expect(detail.body.data).toMatchObject({ upvoteCount: 2, hasUpvoted: true });
  });

  it('removes an upvote and decrements the count', async () => {
    const owner = await registerUser(ctx.app);
    const voter = await registerUser(ctx.app);
    const { id } = await createEventViaApi(owner.agent);

    await voter.agent.post(`/api/events/${id}/upvote`).set(CSRF);
    const removed = await voter.agent.delete(`/api/events/${id}/upvote`).set(CSRF);
    expect(removed.status).toBe(200);
    expect(removed.body.data).toEqual({ upvoted: false, upvoteCount: 0 });

    const again = await voter.agent.delete(`/api/events/${id}/upvote`).set(CSRF);
    expect(again.status).toBe(404);
    expect(again.body.error.code).toBe('UPVOTE_NOT_FOUND');

    // After removing, the same user may upvote again.
    const reVote = await voter.agent.post(`/api/events/${id}/upvote`).set(CSRF);
    expect(reVote.status).toBe(201);
    expect(reVote.body.data).toEqual({ upvoted: true, upvoteCount: 1 });
  });

  it('handles simultaneous duplicate upvote requests safely (exactly one succeeds)', async () => {
    const owner = await registerUser(ctx.app);
    const voter = await registerUser(ctx.app);
    const { id } = await createEventViaApi(owner.agent);

    const responses = await Promise.all(
      Array.from({ length: 6 }, () => voter.agent.post(`/api/events/${id}/upvote`).set(CSRF)),
    );
    const statuses = responses.map((response) => response.status).sort();
    expect(statuses.filter((status) => status === 201)).toHaveLength(1);
    expect(statuses.filter((status) => status === 409)).toHaveLength(5);
    expect(await EventUpvoteModel.countDocuments({})).toBe(1);

    const state = await request(ctx.app).get(`/api/events/${id}/upvotes`);
    expect(state.body.data).toEqual({ upvoted: false, upvoteCount: 1 });
  });

  it('counts simultaneous upvotes from different users correctly', async () => {
    const owner = await registerUser(ctx.app);
    const { id } = await createEventViaApi(owner.agent);
    const voters = await Promise.all(Array.from({ length: 5 }, (_, index) => registerUser(ctx.app, { name: `Voter ${index}` })));

    const responses = await Promise.all(voters.map((voter) => voter.agent.post(`/api/events/${id}/upvote`).set(CSRF)));
    expect(responses.every((response) => response.status === 201)).toBe(true);
    expect(await EventUpvoteModel.countDocuments({})).toBe(5);

    const state = await request(ctx.app).get(`/api/events/${id}/upvotes`);
    expect(state.body.data).toEqual({ upvoted: false, upvoteCount: 5 });

    // A user can only remove their own upvote.
    const outsider = await registerUser(ctx.app);
    expect((await outsider.agent.delete(`/api/events/${id}/upvote`).set(CSRF)).status).toBe(404);
    expect(await EventUpvoteModel.countDocuments({})).toBe(5);
  });

  it('rejects upvotes on expired, removed or missing events', async () => {
    const { agent, user } = await registerUser(ctx.app);
    const { id } = await createEventViaApi(agent);

    const past = await EventModel.create({
      createdBy: user.id,
      eventName: 'Past Event',
      eventType: 'BHANDARA',
      venueName: 'Old Venue',
      venueAddress: 'Old Address, Lucknow, Uttar Pradesh',
      location: { type: 'Point', coordinates: [80.9462, 26.8467] },
      eventDateTime: new Date(Date.now() - 60_000),
      accessType: 'PUBLIC',
      evidencePhotos: [],
      invitationCard: null,
      status: 'ACTIVE',
    });
    const expiredVote = await agent.post(`/api/events/${past._id}/upvote`).set(CSRF);
    expect(expiredVote.status).toBe(409);
    expect(expiredVote.body.error.code).toBe('EVENT_NOT_ACTIVE');

    await agent.delete(`/api/events/${id}`).set(CSRF);
    const removedVote = await agent.post(`/api/events/${id}/upvote`).set(CSRF);
    expect(removedVote.status).toBe(404);

    const missingVote = await agent.post('/api/events/64b7f0c2a1b2c3d4e5f60718/upvote').set(CSRF);
    expect(missingVote.status).toBe(404);

    const invalidId = await agent.post('/api/events/abc/upvote').set(CSRF);
    expect(invalidId.status).toBe(400);

    expect(await EventUpvoteModel.countDocuments({})).toBe(0);
  });

  it('enforces the unique compound index at the database level', async () => {
    const owner = await registerUser(ctx.app);
    const voter = await registerUser(ctx.app);
    const { id } = await createEventViaApi(owner.agent);

    await EventUpvoteModel.create({ userId: voter.user.id, eventId: id });
    await expect(EventUpvoteModel.create({ userId: voter.user.id, eventId: id })).rejects.toMatchObject({ code: 11000 });
  });
});
