import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { EventModel } from '../src/models/Event.js';
import { EventReportModel } from '../src/models/EventReport.js';
import {
  clearCollections,
  createEventViaApi,
  CSRF,
  registerUser,
  setupTestApp,
  teardownTestApp,
  type TestContext,
} from './helpers.js';

describe('Event reports API', () => {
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

  it('requires login to report an event', async () => {
    const { agent } = await registerUser(ctx.app);
    const { id } = await createEventViaApi(agent);

    const response = await request(ctx.app)
      .post(`/api/events/${id}/report`)
      .set(CSRF)
      .send({ reason: 'FAKE_OR_SCAM', details: 'Looks fake' });
    expect(response.status).toBe(401);
  });

  it('stores a report, sanitizes details and rejects duplicate reports from the same user', async () => {
    const owner = await registerUser(ctx.app);
    const reporter = await registerUser(ctx.app);
    const { id } = await createEventViaApi(owner.agent);

    const created = await reporter.agent
      .post(`/api/events/${id}/report`)
      .set(CSRF)
      .send({ reason: 'MISLEADING_ACCESS', details: '  It says <b>public</b> but it is <script>bad()</script>private  ' });

    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({
      eventId: id,
      reason: 'MISLEADING_ACCESS',
      status: 'OPEN',
    });
    expect(created.body.data.id).toBeDefined();

    const stored = await EventReportModel.findById(created.body.data.id).lean();
    expect(stored?.details).toBe('It says public but it is private');
    expect(String(stored?.reportedBy)).toBe(reporter.user.id);

    const duplicate = await reporter.agent
      .post(`/api/events/${id}/report`)
      .set(CSRF)
      .send({ reason: 'FAKE_OR_SCAM' });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('ALREADY_REPORTED');
    expect(await EventReportModel.countDocuments()).toBe(1);

    // Another user can still report the same event.
    const otherReporter = await registerUser(ctx.app);
    const second = await otherReporter.agent
      .post(`/api/events/${id}/report`)
      .set(CSRF)
      .send({ reason: 'WRONG_LOCATION' });
    expect(second.status).toBe(201);
    expect(await EventReportModel.countDocuments()).toBe(2);
  });

  it('validates the report reason and details length', async () => {
    const owner = await registerUser(ctx.app);
    const reporter = await registerUser(ctx.app);
    const { id } = await createEventViaApi(owner.agent);

    const badReason = await reporter.agent
      .post(`/api/events/${id}/report`)
      .set(CSRF)
      .send({ reason: 'BECAUSE_I_SAID_SO' });
    expect(badReason.status).toBe(400);
    expect(badReason.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'reason' })]),
    );

    const tooLong = await reporter.agent
      .post(`/api/events/${id}/report`)
      .set(CSRF)
      .send({ reason: 'OTHER', details: 'x'.repeat(501) });
    expect(tooLong.status).toBe(400);
    expect(tooLong.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'details' })]),
    );

    const missingReason = await reporter.agent.post(`/api/events/${id}/report`).set(CSRF).send({});
    expect(missingReason.status).toBe(400);

    expect(await EventReportModel.countDocuments()).toBe(0);
  });

  it('rejects reports for removed, expired or missing events', async () => {
    const { agent, user } = await registerUser(ctx.app);
    const { id } = await createEventViaApi(agent);

    const past = await EventModel.create({
      createdBy: user.id,
      eventName: 'Past Reportable Event',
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
    const expired = await agent.post(`/api/events/${past._id}/report`).set(CSRF).send({ reason: 'OTHER' });
    expect(expired.status).toBe(409);
    expect(expired.body.error.code).toBe('EVENT_NOT_ACTIVE');

    await agent.delete(`/api/events/${id}`).set(CSRF);
    const removed = await agent.post(`/api/events/${id}/report`).set(CSRF).send({ reason: 'OTHER' });
    expect(removed.status).toBe(404);

    const missing = await agent
      .post('/api/events/64b7f0c2a1b2c3d4e5f60718/report')
      .set(CSRF)
      .send({ reason: 'OTHER' });
    expect(missing.status).toBe(404);
  });
});
