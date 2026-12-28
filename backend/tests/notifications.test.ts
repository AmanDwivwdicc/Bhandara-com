import { Types } from 'mongoose';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as webpush from 'web-push';

// The transport is mocked; VAPID setup + all delivery logic run for real.
// web-push v4 is ESM with named exports only (no default export).
vi.mock('web-push', () => ({
  setVapidDetails: vi.fn(),
  sendNotification: vi.fn(),
}));

import { env } from '../src/config/env.js';
import { MAX_SUBSCRIPTION_FAILURES } from '../src/config/notifications.js';
import { EventModel } from '../src/models/Event.js';
import { PushDeliveryModel } from '../src/models/PushDelivery.js';
import { PushSubscriptionModel } from '../src/models/PushSubscription.js';
import { UserModel } from '../src/models/User.js';
import {
  notifyNearbyUsersForNewEvent,
  type NewEventForNotifications,
} from '../src/services/notification.service.js';
import {
  clearCollections,
  createEventViaApi,
  CSRF,
  eventPayload,
  futureDate,
  registerUser,
  setupTestApp,
  teardownTestApp,
  uniqueEmail,
  type TestAgent,
  type TestContext,
  type TestUser,
} from './helpers.js';

const sendNotificationMock = vi.mocked(webpush.sendNotification);

const LUCKNOW = { lat: 26.8467, lng: 80.9462 };
const DELHI = { lat: 28.6139, lng: 77.209 };
// ~0.5 km from LUCKNOW
const NEAR_EVENT = { latitude: '26.85', longitude: '80.95' };
// ~0.089 deg latitude ≈ 9.9 km; 0.1 deg ≈ 11.1 km
const JUST_OUTSIDE_LAT = '26.9467';

const originalVapid = {
  publicKey: env.VAPID_PUBLIC_KEY,
  privateKey: env.VAPID_PRIVATE_KEY,
  subject: env.VAPID_SUBJECT,
};

function configureVapid(): void {
  env.VAPID_PUBLIC_KEY = 'test-vapid-public-key';
  env.VAPID_PRIVATE_KEY = 'test-vapid-private-key';
  env.VAPID_SUBJECT = 'mailto:alerts@example.test';
}

function disableVapid(): void {
  env.VAPID_PUBLIC_KEY = undefined;
  env.VAPID_PRIVATE_KEY = undefined;
  env.VAPID_SUBJECT = undefined;
}

function pushSuccess() {
  sendNotificationMock.mockResolvedValue({ statusCode: 201, body: '', headers: {} });
}

function pushError(statusCode?: number) {
  const error = Object.assign(new Error(statusCode ? `Push failed with ${statusCode}` : 'Network down'), {
    ...(statusCode ? { statusCode } : {}),
  });
  return error;
}

function makeSubscription(endpointId: string, keys?: { p256dh?: string; auth?: string }) {
  return {
    endpoint: `https://push.example.test/send/${endpointId}`,
    keys: {
      p256dh: keys?.p256dh ?? `p256dh-key-${'A'.repeat(70)}-${endpointId}`.replace(/[^A-Za-z0-9_\-+/=]/g, '_').slice(0, 190),
      auth: keys?.auth ?? `auth-secret-${endpointId}`,
    },
  };
}

let ctx: TestContext;

async function putPreferences(agent: TestAgent, body: Record<string, unknown>) {
  return agent.put('/api/notifications/preferences').set(CSRF).send(body);
}

async function addSubscription(agent: TestAgent, body: ReturnType<typeof makeSubscription>) {
  return agent.post('/api/notifications/subscriptions').set(CSRF).send(body);
}

async function saveAlertLocation(
  agent: TestAgent,
  location: { lat: number; lng: number; label?: string; source?: 'DEVICE' | 'MANUAL' } = {
    ...LUCKNOW,
    label: 'Hazratganj, Lucknow',
    source: 'MANUAL',
  },
) {
  const response = await putPreferences(agent, { location });
  if (response.status !== 200) {
    throw new Error(`saveAlertLocation failed (${response.status}): ${JSON.stringify(response.body)}`);
  }
  return response;
}

/** Registers a user, saves an alert location, opts in and registers device subscriptions. */
async function createOptedInUser(options: {
  lat?: number;
  lng?: number;
  subscriptions?: string[];
  enable?: boolean;
} = {}): Promise<TestUser> {
  const user = await registerUser(ctx.app);
  await saveAlertLocation(user.agent, {
    lat: options.lat ?? LUCKNOW.lat,
    lng: options.lng ?? LUCKNOW.lng,
    label: 'Alert area',
    source: 'MANUAL',
  });
  if (options.enable !== false) {
    const enabled = await putPreferences(user.agent, { pushEnabled: true });
    expect(enabled.status).toBe(200);
  }
  for (const endpointId of options.subscriptions ?? [user.user.id]) {
    const subscribed = await addSubscription(user.agent, makeSubscription(endpointId));
    expect(subscribed.status).toBe(200);
  }
  return user;
}

async function newEventDoc(
  createdBy: Types.ObjectId,
  overrides: Partial<NewEventForNotifications> = {},
): Promise<NewEventForNotifications> {
  const doc = await EventModel.create({
    createdBy,
    eventName: 'Sunday Bhandara',
    eventType: 'BHANDARA',
    venueName: 'Hanuman Mandir',
    venueAddress: 'Hazratganj, Lucknow, Uttar Pradesh',
    location: { type: 'Point', coordinates: [LUCKNOW.lng, LUCKNOW.lat] },
    eventDateTime: new Date(Date.now() + 48 * 60 * 60 * 1000),
    accessType: 'PUBLIC',
    status: 'ACTIVE',
  });
  return {
    _id: doc._id as Types.ObjectId,
    createdBy: doc.createdBy,
    accessType: doc.accessType,
    status: doc.status,
    eventDateTime: doc.eventDateTime,
    location: doc.location,
    ...overrides,
  };
}

beforeAll(async () => {
  ctx = await setupTestApp();
});

afterAll(async () => {
  await teardownTestApp(ctx);
  env.VAPID_PUBLIC_KEY = originalVapid.publicKey;
  env.VAPID_PRIVATE_KEY = originalVapid.privateKey;
  env.VAPID_SUBJECT = originalVapid.subject;
});

beforeEach(async () => {
  await clearCollections();
  sendNotificationMock.mockReset();
  vi.mocked(webpush.setVapidDetails).mockClear();
  configureVapid();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('notification config endpoint', () => {
  it('reports Web Push as enabled with the VAPID public key when configured', async () => {
    const response = await request(ctx.app).get('/api/notifications/config');
    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body).toEqual({
      success: true,
      data: { enabled: true, publicKey: 'test-vapid-public-key', radiusKm: 10 },
    });
    // The private key must never leave the server.
    expect(JSON.stringify(response.body)).not.toContain('test-vapid-private-key');
  });

  it('reports Web Push as disabled when VAPID env vars are missing or the subject is invalid', async () => {
    disableVapid();
    const missing = await request(ctx.app).get('/api/notifications/config');
    expect(missing.status).toBe(200);
    expect(missing.body.data).toEqual({ enabled: false, publicKey: null, radiusKm: 10 });

    env.VAPID_PUBLIC_KEY = 'pub';
    env.VAPID_PRIVATE_KEY = 'priv';
    env.VAPID_SUBJECT = 'not-a-valid-subject';
    const invalidSubject = await request(ctx.app).get('/api/notifications/config');
    expect(invalidSubject.body.data).toEqual({ enabled: false, publicKey: null, radiusKm: 10 });
  });

  it('allows PUT in CORS preflight for preference updates', async () => {
    const response = await request(ctx.app)
      .options('/api/notifications/preferences')
      .set('Origin', 'http://localhost:5173')
      .set('Access-Control-Request-Method', 'PUT')
      .set('Access-Control-Request-Headers', 'Content-Type,X-Requested-With');
    expect(response.status).toBe(204);
    expect(response.headers['access-control-allow-methods']).toContain('PUT');
    expect(response.headers['access-control-allow-origin']).toBe('http://localhost:5173');
  });
});

describe('notification preferences API', () => {
  it('requires authentication for preferences and subscriptions (and CSRF on writes)', async () => {
    const anonymous = request(ctx.app);
    expect((await anonymous.get('/api/notifications/preferences')).status).toBe(401);
    expect((await anonymous.put('/api/notifications/preferences').send({ pushEnabled: false })).status).toBe(403);
    expect((await anonymous.put('/api/notifications/preferences').set(CSRF).send({ pushEnabled: false })).status).toBe(401);

    const subscription = makeSubscription('anon');
    expect((await anonymous.post('/api/notifications/subscriptions').send(subscription)).status).toBe(403);
    expect(
      (await anonymous.post('/api/notifications/subscriptions').set(CSRF).send(subscription)).status,
    ).toBe(401);
    expect(
      (await anonymous.delete('/api/notifications/subscriptions').set(CSRF).send({ endpoint: subscription.endpoint }))
        .status,
    ).toBe(401);

    const user = await registerUser(ctx.app);
    // Writes without the CSRF header are rejected even for logged-in users.
    expect(
      (await user.agent.post('/api/notifications/subscriptions').send(subscription)).status,
    ).toBe(403);
  });

  it('returns safe defaults for new and pre-existing accounts without storing any location', async () => {
    // Existing account created before notification fields existed.
    const legacy = await UserModel.collection.insertOne({
      name: 'Legacy User',
      email: uniqueEmail('legacy'),
      passwordHash: 'not-used',
      createdAt: new Date(),
    });

    const user = await registerUser(ctx.app);
    const response = await user.agent.get('/api/notifications/preferences');
    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body).toEqual({
      success: true,
      data: { pushEnabled: false, pushConfigured: true, radiusKm: 10, location: null },
    });

    // Defaults are not written to the database for untouched/legacy accounts.
    const rawNew = await UserModel.collection.findOne({ email: user.email });
    expect(rawNew).not.toHaveProperty('notificationLocation');
    expect(rawNew?.pushEnabled).toBe(false);
    const rawLegacy = await UserModel.collection.findOne({ _id: legacy.insertedId });
    expect(rawLegacy).not.toHaveProperty('notificationLocation');
    expect(rawLegacy).not.toHaveProperty('pushEnabled');
  });

  it('requires an alert location before opting in and refuses to enable when push is not configured', async () => {
    const user = await registerUser(ctx.app);

    const withoutLocation = await putPreferences(user.agent, { pushEnabled: true });
    expect(withoutLocation.status).toBe(400);
    expect(withoutLocation.body.error.code).toBe('LOCATION_REQUIRED');

    await saveAlertLocation(user.agent);

    disableVapid();
    const notConfigured = await putPreferences(user.agent, { pushEnabled: true });
    expect(notConfigured.status).toBe(503);
    expect(notConfigured.body.error.code).toBe('PUSH_NOT_CONFIGURED');

    const prefs = await user.agent.get('/api/notifications/preferences');
    expect(prefs.body.data.pushEnabled).toBe(false);
    expect(prefs.body.data.pushConfigured).toBe(false);
    expect(prefs.body.data.location).toMatchObject({ lat: LUCKNOW.lat, lng: LUCKNOW.lng });
  });

  it('saves one private alert location (device or manual), lets the owner update it and deletes it', async () => {
    const user = await registerUser(ctx.app);

    const created = await putPreferences(user.agent, {
      location: { lat: 26.84671234, lng: 80.94625678, label: '  Hazratganj  ', source: 'MANUAL' },
    });
    expect(created.status).toBe(200);
    expect(created.headers['cache-control']).toBe('no-store');
    expect(created.body.data.pushEnabled).toBe(false);
    expect(created.body.data.location).toMatchObject({
      lat: 26.8467,
      lng: 80.9463,
      label: 'Hazratganj',
      source: 'MANUAL',
    });
    expect(Number.isNaN(Date.parse(created.body.data.location.updatedAt))).toBe(false);

    // Stored as minimal GeoJSON on the user only (no extra collection).
    const raw = await UserModel.findById(user.user.id).select('+notificationLocation').lean();
    expect(raw?.notificationLocation?.type).toBe('Point');
    expect(raw?.notificationLocation?.coordinates).toEqual([80.9463, 26.8467]);
    expect(raw?.notificationLocation?.source).toBe('MANUAL');

    // Update from a one-off device location and opt in in the same request.
    const updated = await putPreferences(user.agent, {
      pushEnabled: true,
      location: { lat: 28.6139, lng: 77.209, source: 'DEVICE' },
    });
    expect(updated.status).toBe(200);
    expect(updated.body.data.pushEnabled).toBe(true);
    expect(updated.body.data.location).toMatchObject({
      lat: 28.6139,
      lng: 77.209,
      source: 'DEVICE',
      label: 'My current location',
    });

    const subscription = makeSubscription('delete-me');
    await addSubscription(user.agent, subscription);
    expect(await PushSubscriptionModel.countDocuments({ userId: user.user.id })).toBe(1);

    // Removing the location also turns alerts off and clears device subscriptions.
    const removed = await putPreferences(user.agent, { location: null });
    expect(removed.status).toBe(200);
    expect(removed.body.data).toEqual({
      pushEnabled: false,
      pushConfigured: true,
      radiusKm: 10,
      location: null,
    });
    expect(await PushSubscriptionModel.countDocuments({ userId: user.user.id })).toBe(0);
    const after = await UserModel.collection.findOne({ _id: new Types.ObjectId(user.user.id) });
    expect(after).not.toHaveProperty('notificationLocation');
  });

  it('validates preference payloads', async () => {
    const user = await registerUser(ctx.app);

    const empty = await putPreferences(user.agent, {});
    expect(empty.status).toBe(400);
    expect(empty.body.error.code).toBe('VALIDATION_ERROR');

    const badLat = await putPreferences(user.agent, {
      location: { lat: 95, lng: 80, source: 'MANUAL' },
    });
    expect(badLat.status).toBe(400);
    expect(badLat.body.error.code).toBe('VALIDATION_ERROR');

    const badSource = await putPreferences(user.agent, {
      location: { lat: 26.8, lng: 80.9, source: 'GPS' },
    });
    expect(badSource.status).toBe(400);

    const tooLongLabel = await putPreferences(user.agent, {
      location: { lat: 26.8, lng: 80.9, source: 'MANUAL', label: 'x'.repeat(161) },
    });
    expect(tooLongLabel.status).toBe(400);

    const extraField = await user.agent
      .put('/api/notifications/preferences')
      .set(CSRF)
      .send({ pushEnabled: false, admin: true });
    expect(extraField.status).toBe(400);

    // Nothing invalid was persisted.
    const raw = await UserModel.collection.findOne({ _id: new Types.ObjectId(user.user.id) });
    expect(raw).not.toHaveProperty('notificationLocation');
    expect(raw?.pushEnabled).toBe(false);
  });

  it('never exposes private notification fields on public or account endpoints', async () => {
    const user = await createOptedInUser({ subscriptions: ['privacy'] });

    const me = await user.agent.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.data.user).toEqual({
      id: user.user.id,
      name: user.user.name,
      email: user.email,
      createdAt: user.user.createdAt,
    });

    const leaderboard = await request(ctx.app).get('/api/leaderboard');
    expect(leaderboard.status).toBe(200);
    const serialized = JSON.stringify(leaderboard.body);
    expect(serialized).not.toContain('Alert area');
    expect(serialized).not.toContain('notificationLocation');
    expect(serialized).not.toContain('pushEnabled');

    // Another signed-in user cannot read this user's location through any public route.
    const other = await registerUser(ctx.app);
    const otherPrefs = await other.agent.get('/api/notifications/preferences');
    expect(otherPrefs.body.data.location).toBeNull();
  });
});

describe('push subscription registration API', () => {
  it('registers subscriptions without echoing endpoint or keys, and keeps one row per device', async () => {
    const user = await registerUser(ctx.app);

    const subscription = makeSubscription('device-a');
    const first = await addSubscription(user.agent, subscription);
    expect(first.status).toBe(200);
    expect(first.headers['cache-control']).toBe('no-store');
    expect(first.body).toEqual({ success: true, data: { subscribed: true } });
    expect(JSON.stringify(first.body)).not.toContain(subscription.endpoint);
    expect(JSON.stringify(first.body)).not.toContain(subscription.keys.p256dh);

    // Re-registering the same endpoint refreshes keys and does not duplicate the row.
    const refreshed = makeSubscription('device-a', { p256dh: `p256dh-${'B'.repeat(80)}`, auth: 'fresh-auth-secret' });
    expect((await addSubscription(user.agent, refreshed)).status).toBe(200);
    const rows = await PushSubscriptionModel.find({ userId: user.user.id }).lean();
    expect(rows).toHaveLength(1);
    expect(rows[0].keys).toMatchObject(refreshed.keys);
    expect(rows[0].endpoint).toBe(subscription.endpoint);

    // A second device adds a second subscription for the same user.
    expect((await addSubscription(user.agent, makeSubscription('device-b'))).status).toBe(200);
    expect(await PushSubscriptionModel.countDocuments({ userId: user.user.id })).toBe(2);

    // Another account signing in on the same browser takes over the endpoint (no duplicate row).
    const other = await registerUser(ctx.app);
    expect((await addSubscription(other.agent, makeSubscription('device-a'))).status).toBe(200);
    expect(await PushSubscriptionModel.countDocuments({ endpoint: subscription.endpoint })).toBe(1);
    const reassigned = await PushSubscriptionModel.findOne({ endpoint: subscription.endpoint }).lean();
    expect(String(reassigned?.userId)).toBe(other.user.id);
    expect(await PushSubscriptionModel.countDocuments({ userId: user.user.id })).toBe(1);
  });

  it('rejects malformed subscriptions before storing anything', async () => {
    const user = await registerUser(ctx.app);

    const cases: Array<Record<string, unknown>> = [
      { ...makeSubscription('bad-url'), endpoint: 'http://push.example.test/insecure' },
      { ...makeSubscription('bad-url'), endpoint: 'not-a-url' },
      { ...makeSubscription('bad-url'), endpoint: `https://push.example.test/${'a'.repeat(2100)}` },
      { ...makeSubscription('bad-keys'), keys: { p256dh: 'short', auth: 'auth-secret-123' } },
      { ...makeSubscription('bad-keys'), keys: { p256dh: 'A'.repeat(80), auth: 'short' } },
      { ...makeSubscription('bad-keys'), keys: { p256dh: 'A'.repeat(80), auth: 'auth secret with spaces' } },
      { ...makeSubscription('bad-keys'), keys: { p256dh: 'A'.repeat(80) } },
      { ...makeSubscription('extra'), extra: 'nope' },
    ];

    for (const body of cases) {
      const response = await user.agent.post('/api/notifications/subscriptions').set(CSRF).send(body);
      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    }
    expect(await PushSubscriptionModel.countDocuments({})).toBe(0);
  });

  it('deletes only the caller’s own subscription and treats repeats as success', async () => {
    const user = await registerUser(ctx.app);
    const other = await registerUser(ctx.app);
    const deviceA = makeSubscription('owned-device');
    const deviceB = makeSubscription('other-device');
    await addSubscription(user.agent, deviceA);
    await addSubscription(user.agent, deviceB);

    // Someone else cannot delete these subscriptions.
    const foreignDelete = await other.agent
      .delete('/api/notifications/subscriptions')
      .set(CSRF)
      .send({ endpoint: deviceA.endpoint });
    expect(foreignDelete.status).toBe(200);
    expect(foreignDelete.body.data).toEqual({ subscribed: false });
    expect(await PushSubscriptionModel.countDocuments({ userId: user.user.id })).toBe(2);

    const ownDelete = await user.agent
      .delete('/api/notifications/subscriptions')
      .set(CSRF)
      .send({ endpoint: deviceA.endpoint });
    expect(ownDelete.status).toBe(200);
    expect(ownDelete.body.data).toEqual({ subscribed: false });
    expect(await PushSubscriptionModel.countDocuments({ userId: user.user.id })).toBe(1);

    const repeatDelete = await user.agent
      .delete('/api/notifications/subscriptions')
      .set(CSRF)
      .send({ endpoint: deviceA.endpoint });
    expect(repeatDelete.status).toBe(200);
    expect(repeatDelete.body.data).toEqual({ subscribed: false });

    const missingEndpoint = await user.agent.delete('/api/notifications/subscriptions').set(CSRF).send({});
    expect(missingEndpoint.status).toBe(400);
  });

  it('opt-out disables alerts and deletes all stored device subscriptions', async () => {
    const user = await createOptedInUser({ subscriptions: ['d1', 'd2'] });
    expect(await PushSubscriptionModel.countDocuments({ userId: user.user.id })).toBe(2);

    const disabled = await putPreferences(user.agent, { pushEnabled: false });
    expect(disabled.status).toBe(200);
    expect(disabled.body.data.pushEnabled).toBe(false);
    // The saved location stays until the user deletes it.
    expect(disabled.body.data.location).not.toBeNull();
    expect(await PushSubscriptionModel.countDocuments({ userId: user.user.id })).toBe(0);
  });
});

describe('nearby alert dispatch', () => {
  it('notifies opted-in users within 10 km when a discoverable event is published', async () => {
    pushSuccess();
    const nearby = await createOptedInUser({ subscriptions: ['nearby-device'] });
    const creator = await registerUser(ctx.app);

    const { id } = await createEventViaApi(creator.agent, NEAR_EVENT);

    expect(sendNotificationMock).toHaveBeenCalledTimes(1);
    const [target, payload, options] = sendNotificationMock.mock.calls[0] as [
      { endpoint: string; keys: { p256dh: string; auth: string } },
      string,
      { TTL: number },
    ];
    expect(target.endpoint).toBe(`https://push.example.test/send/nearby-device`);
    expect(payload).toBeTypeOf('string');
    expect(JSON.parse(payload)).toEqual({
      title: 'Bhandara nearby',
      body: "You have a Bhandara nearby! Discover what's happening around you on Bhandara.com.",
      url: `/events/${id}`,
      eventId: id,
      tag: `bhandara-event-${id}`,
    });
    expect(options.TTL).toBeGreaterThan(0);

    const deliveries = await PushDeliveryModel.find({ eventId: id }).lean();
    expect(deliveries).toHaveLength(1);
    expect(deliveries[0]).toMatchObject({
      status: 'SENT',
      deviceCount: 1,
      sentCount: 1,
      failedCount: 0,
      expiredCount: 0,
      errorCode: null,
    });
    expect(String(deliveries[0].userId)).toBe(nearby.user.id);
  });

  it('does not notify opted-in users outside the 10 km radius', async () => {
    pushSuccess();
    await createOptedInUser({ subscriptions: ['far-delhi'], lat: DELHI.lat, lng: DELHI.lng });
    await createOptedInUser({
      subscriptions: ['just-outside'],
      lat: Number(JUST_OUTSIDE_LAT),
      lng: LUCKNOW.lng,
    });
    const creator = await registerUser(ctx.app);

    const { id } = await createEventViaApi(creator.agent, NEAR_EVENT);

    expect(sendNotificationMock).not.toHaveBeenCalled();
    expect(await PushDeliveryModel.countDocuments({ eventId: id })).toBe(0);
  });

  it('notifies a user just inside 10 km', async () => {
    pushSuccess();
    // 0.08 deg latitude ≈ 8.9 km north of LUCKNOW.
    await createOptedInUser({ subscriptions: ['inside-device'], lat: 26.9267, lng: LUCKNOW.lng });
    const creator = await registerUser(ctx.app);

    await createEventViaApi(creator.agent);
    expect(sendNotificationMock).toHaveBeenCalledTimes(1);
  });

  it('never notifies the event creator, even if they opted in nearby', async () => {
    pushSuccess();
    const creator = await createOptedInUser({ subscriptions: ['creator-device'] });
    const neighbour = await createOptedInUser({ subscriptions: ['neighbour-device'] });

    const { id } = await createEventViaApi(creator.agent, NEAR_EVENT);

    expect(sendNotificationMock).toHaveBeenCalledTimes(1);
    expect((sendNotificationMock.mock.calls[0]?.[0] as unknown as { endpoint: string }).endpoint).toContain(
      'neighbour-device',
    );
    const deliveries = await PushDeliveryModel.find({ eventId: id }).lean();
    expect(deliveries).toHaveLength(1);
    expect(String(deliveries[0].userId)).toBe(neighbour.user.id);
    expect(await PushDeliveryModel.exists({ eventId: id, userId: creator.user.id })).toBeNull();
  });

  it('does not notify for non-discoverable access types, removed/expired events or past dates', async () => {
    pushSuccess();
    await createOptedInUser({ subscriptions: ['nearby'] });
    const creator = await registerUser(ctx.app);

    for (const accessType of ['INVITATION_ONLY', 'UNKNOWN'] as const) {
      await createEventViaApi(creator.agent, {
        ...NEAR_EVENT,
        eventName: `Restricted ${accessType}`,
        accessType,
      });
    }
    expect(sendNotificationMock).not.toHaveBeenCalled();
    expect(await PushDeliveryModel.countDocuments({})).toBe(0);

    const creatorId = new Types.ObjectId(creator.user.id);
    const removed = await newEventDoc(creatorId, { status: 'REMOVED' });
    const expired = await newEventDoc(creatorId, { status: 'EXPIRED' });
    const pastDate = await newEventDoc(creatorId, {
      status: 'ACTIVE',
      eventDateTime: new Date(Date.now() - 60_000),
    });
    for (const candidate of [removed, expired, pastDate]) {
      const summary = await notifyNearbyUsersForNewEvent(candidate);
      expect(summary.eligibleUsers).toBe(0);
    }
    expect(sendNotificationMock).not.toHaveBeenCalled();
    expect(await PushDeliveryModel.countDocuments({})).toBe(0);
  });

  it('notifies ORGANIZER_APPROVED events as well', async () => {
    pushSuccess();
    await createOptedInUser({ subscriptions: ['approved-device'] });
    const creator = await registerUser(ctx.app);

    await createEventViaApi(creator.agent, { ...NEAR_EVENT, accessType: 'ORGANIZER_APPROVED' });
    expect(sendNotificationMock).toHaveBeenCalledTimes(1);
  });

  it('does not notify on edits to an existing event', async () => {
    pushSuccess();
    await createOptedInUser({ subscriptions: ['nearby'] });
    const creator = await registerUser(ctx.app);
    const { id } = await createEventViaApi(creator.agent, NEAR_EVENT);
    expect(sendNotificationMock).toHaveBeenCalledTimes(1);

    const updated = await creator.agent
      .patch(`/api/events/${id}`)
      .set(CSRF)
      .send({ eventName: 'Renamed Bhandara', venueName: 'New Venue', latitude: 26.86, longitude: 80.96 });
    expect(updated.status).toBe(200);
    expect(sendNotificationMock).toHaveBeenCalledTimes(1);
    expect(await PushDeliveryModel.countDocuments({ eventId: id })).toBe(1);
  });

  it('dedupes repeated and concurrent dispatch attempts per event per user', async () => {
    pushSuccess();
    await createOptedInUser({ subscriptions: ['nearby'] });
    const creator = await registerUser(ctx.app);
    const creatorId = new Types.ObjectId(creator.user.id);
    const event = await newEventDoc(creatorId);

    const summaries = await Promise.all([
      notifyNearbyUsersForNewEvent(event),
      notifyNearbyUsersForNewEvent(event),
      notifyNearbyUsersForNewEvent(event),
    ]);
    const totalEligible = summaries.reduce((sum, item) => sum + item.eligibleUsers, 0);
    expect(totalEligible).toBe(1);
    expect(sendNotificationMock).toHaveBeenCalledTimes(1);
    expect(await PushDeliveryModel.countDocuments({ eventId: event._id })).toBe(1);

    // A later re-run also skips the already-claimed delivery slot.
    const rerun = await notifyNearbyUsersForNewEvent(event);
    expect(rerun.eligibleUsers).toBe(0);
    expect(sendNotificationMock).toHaveBeenCalledTimes(1);
  });

  it('sends one alert per device for multi-device users and keeps a single delivery record', async () => {
    pushSuccess();
    const user = await createOptedInUser({ subscriptions: ['phone', 'laptop'] });
    const creator = await registerUser(ctx.app);

    const { id } = await createEventViaApi(creator.agent, NEAR_EVENT);

    expect(sendNotificationMock).toHaveBeenCalledTimes(2);
    const endpoints = sendNotificationMock.mock.calls.map(
      (call) => (call[0] as { endpoint: string }).endpoint,
    );
    expect(endpoints.sort()).toEqual([
      'https://push.example.test/send/laptop',
      'https://push.example.test/send/phone',
    ]);
    const deliveries = await PushDeliveryModel.find({ eventId: id }).lean();
    expect(deliveries).toHaveLength(1);
    expect(String(deliveries[0].userId)).toBe(user.user.id);
    expect(deliveries[0]).toMatchObject({
      status: 'SENT',
      deviceCount: 2,
      sentCount: 2,
      failedCount: 0,
      expiredCount: 0,
    });
  });

  it('removes expired (404/410) subscriptions and records partial failures', async () => {
    const user = await createOptedInUser({ subscriptions: ['good', 'gone-410', 'gone-404'] });
    const byEndpoint = (endpoint: string) => endpoint.endsWith('/good');
    sendNotificationMock.mockImplementation(async (target: { endpoint: string }) => {
      if (byEndpoint(target.endpoint)) return { statusCode: 201, body: '', headers: {} };
      if (target.endpoint.endsWith('/gone-410')) throw pushError(410);
      throw pushError(404);
    });
    const creator = await registerUser(ctx.app);

    const { id } = await createEventViaApi(creator.agent, NEAR_EVENT);

    expect(sendNotificationMock).toHaveBeenCalledTimes(3);
    const deliveries = await PushDeliveryModel.find({ eventId: id }).lean();
    expect(deliveries).toHaveLength(1);
    expect(deliveries[0]).toMatchObject({
      status: 'SENT',
      deviceCount: 3,
      sentCount: 1,
      failedCount: 2,
      expiredCount: 2,
      errorCode: null,
    });

    const remaining = await PushSubscriptionModel.find({ userId: user.user.id }).lean();
    expect(remaining).toHaveLength(1);
    expect(remaining[0].endpoint).toContain('/good');
    expect(remaining[0].failureCount).toBe(0);
    expect(remaining[0].lastSuccessAt).toBeInstanceOf(Date);
  });

  it('marks failed deliveries, counts transient failures and removes endpoints after repeated failures', async () => {
    const user = await registerUser(ctx.app);
    await saveAlertLocation(user.agent);
    await putPreferences(user.agent, { pushEnabled: true });
    const flaky = makeSubscription('flaky-device');
    await addSubscription(user.agent, flaky);
    const creator = await registerUser(ctx.app);
    const event = await newEventDoc(new Types.ObjectId(creator.user.id));

    // 9 previous failures + this 500 = 10 => subscription is cleaned up.
    await PushSubscriptionModel.updateOne({ endpoint: flaky.endpoint }, { $set: { failureCount: MAX_SUBSCRIPTION_FAILURES - 1 } });
    sendNotificationMock.mockRejectedValue(pushError(500));

    const summary = await notifyNearbyUsersForNewEvent(event);
    expect(summary).toMatchObject({ eligibleUsers: 1, sent: 0, failed: 1 });
    const delivery = await PushDeliveryModel.findOne({ eventId: event._id }).lean();
    expect(delivery).toMatchObject({
      status: 'FAILED',
      deviceCount: 1,
      sentCount: 0,
      failedCount: 1,
      expiredCount: 0,
      errorCode: 'HTTP_500',
    });
    expect(delivery?.errorCode).not.toContain(flaky.endpoint);
    expect(await PushSubscriptionModel.countDocuments({ userId: user.user.id })).toBe(0);

    // A network error (no status code) is recorded safely too.
    await putPreferences(user.agent, { pushEnabled: false });
    const other = await createOptedInUser({ subscriptions: ['net-1', 'net-2', 'net-3', 'net-4', 'net-5', 'net-6', 'net-7', 'net-8', 'net-9', 'net-10'] });
    // Each endpoint is one failure away from the cleanup threshold.
    await PushSubscriptionModel.updateMany({ userId: other.user.id }, { $set: { failureCount: MAX_SUBSCRIPTION_FAILURES - 1 } });
    const secondEvent = await newEventDoc(new Types.ObjectId(creator.user.id));
    sendNotificationMock.mockRejectedValue(pushError());
    const secondSummary = await notifyNearbyUsersForNewEvent(secondEvent);
    expect(secondSummary).toMatchObject({ eligibleUsers: 1, sent: 0, failed: 10 });
    const secondDelivery = await PushDeliveryModel.findOne({ eventId: secondEvent._id }).lean();
    expect(secondDelivery?.status).toBe('FAILED');
    expect(secondDelivery?.errorCode).toBe('NETWORK_ERROR');
    expect(await PushSubscriptionModel.countDocuments({ userId: other.user.id })).toBe(0);
    expect(JSON.stringify(secondDelivery)).not.toContain('push.example.test');
  });

  it('keeps a subscription after a single transient failure and resets its counter on the next success', async () => {
    const user = await createOptedInUser({ subscriptions: ['recover-device'] });
    const creator = await registerUser(ctx.app);
    sendNotificationMock.mockRejectedValueOnce(pushError(503));

    const first = await createEventViaApi(creator.agent, {
      ...NEAR_EVENT,
      eventName: 'First Bhandara',
      eventDateTime: futureDate(49),
    });
    expect(first.id).toBeTruthy();
    let subscription = await PushSubscriptionModel.findOne({ userId: user.user.id }).lean();
    expect(subscription).not.toBeNull();
    expect(subscription?.failureCount).toBe(1);
    expect(await PushDeliveryModel.findOne({ eventId: first.id }).lean()).toMatchObject({
      status: 'FAILED',
      errorCode: 'HTTP_503',
    });

    pushSuccess();
    const second = await createEventViaApi(creator.agent, {
      ...NEAR_EVENT,
      eventName: 'Second Bhandara',
      eventDateTime: futureDate(50),
    });
    subscription = await PushSubscriptionModel.findOne({ userId: user.user.id }).lean();
    expect(subscription?.failureCount).toBe(0);
    expect(await PushDeliveryModel.findOne({ eventId: second.id }).lean()).toMatchObject({
      status: 'SENT',
      errorCode: null,
    });
  });

  it('records SKIPPED when an opted-in nearby user has no registered devices', async () => {
    pushSuccess();
    const user = await createOptedInUser({ subscriptions: [] });
    const creator = await registerUser(ctx.app);

    const { id } = await createEventViaApi(creator.agent, NEAR_EVENT);

    expect(sendNotificationMock).not.toHaveBeenCalled();
    const delivery = await PushDeliveryModel.findOne({ eventId: id }).lean();
    expect(String(delivery?.userId)).toBe(user.user.id);
    expect(delivery).toMatchObject({
      status: 'SKIPPED',
      deviceCount: 0,
      sentCount: 0,
      failedCount: 0,
      errorCode: 'NO_SUBSCRIPTIONS',
    });
  });

  it('respects opt-out and ignores stray subscriptions for disabled users', async () => {
    pushSuccess();
    const user = await createOptedInUser({ subscriptions: ['before-opt-out'] });
    await putPreferences(user.agent, { pushEnabled: false });
    // Even if a subscription row somehow exists while opted out, nothing is sent.
    await PushSubscriptionModel.create({
      userId: new Types.ObjectId(user.user.id),
      endpoint: 'https://push.example.test/send/stray',
      keys: { p256dh: `p256dh-${'C'.repeat(80)}`, auth: 'stray-auth-secret' },
    });
    const creator = await registerUser(ctx.app);

    const { id } = await createEventViaApi(creator.agent, NEAR_EVENT);

    expect(sendNotificationMock).not.toHaveBeenCalled();
    expect(await PushDeliveryModel.countDocuments({ eventId: id })).toBe(0);
  });

  it('does nothing and sends no alerts when push is not configured', async () => {
    const user = await createOptedInUser({ subscriptions: ['nearby'] });
    const creator = await registerUser(ctx.app);
    disableVapid();

    const { id } = await createEventViaApi(creator.agent, NEAR_EVENT);

    expect(sendNotificationMock).not.toHaveBeenCalled();
    expect(await PushDeliveryModel.countDocuments({ eventId: id })).toBe(0);
    // Existing preferences/subscription remain stored for when push is configured again.
    const prefs = await user.agent.get('/api/notifications/preferences');
    expect(prefs.body.data.pushConfigured).toBe(false);
    expect(await PushSubscriptionModel.countDocuments({ userId: user.user.id })).toBe(1);
  });

  it('exposes no endpoint that lets a client trigger arbitrary notifications', async () => {
    const user = await createOptedInUser({ subscriptions: ['nearby'] });
    for (const path of [
      '/api/notifications/send',
      '/api/notifications/push',
      '/api/notifications/test',
      '/api/notifications/broadcast',
    ]) {
      const response = await user.agent.post(path).set(CSRF).send({ title: 'Spam', body: 'Spam' });
      expect(response.status).toBe(404);
      expect(response.body.error.code).toBe('ROUTE_NOT_FOUND');
    }
    expect(sendNotificationMock).not.toHaveBeenCalled();
  });

  it('note: futureDate helper stays ahead of now for long test runs', () => {
    expect(Date.parse(futureDate(48))).toBeGreaterThan(Date.now());
    expect(eventPayload().eventName).toBe('Sunday Bhandara');
  });
});
