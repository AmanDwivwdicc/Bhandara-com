import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { EventModel } from '../src/models/Event.js';
import {
  clearCollections,
  createEventViaApi,
  CSRF,
  futureDate,
  registerUser,
  setupTestApp,
  teardownTestApp,
  type TestContext,
} from './helpers.js';

const CENTER = { lat: 26.8467, lng: 80.9462 };
const KM_PER_DEG_LAT = 111.32;
const KM_PER_DEG_LNG = 111.32 * Math.cos((CENTER.lat * Math.PI) / 180);

/** Returns lat/lng strings for a point `kmNorth` and `kmEast` from the Lucknow centre. */
function pointAt(kmNorth: number, kmEast = 0): { latitude: string; longitude: string } {
  return {
    latitude: (CENTER.lat + kmNorth / KM_PER_DEG_LAT).toFixed(6),
    longitude: (CENTER.lng + kmEast / KM_PER_DEG_LNG).toFixed(6),
  };
}

interface Scenario {
  ids: Record<string, string>;
  agent: Awaited<ReturnType<typeof registerUser>>['agent'];
  userId: string;
  email: string;
}

async function seedScenario(app: TestContext['app']): Promise<Scenario> {
  const organizer = await registerUser(app, { name: 'Scenario Organizer' });
  const ids: Record<string, string> = {};

  const add = async (
    key: string,
    km: number,
    overrides: Record<string, string>,
  ): Promise<void> => {
    const { id } = await createEventViaApi(organizer.agent, {
      eventName: `Event ${key}`,
      ...pointAt(km),
      ...overrides,
    });
    ids[key] = id;
  };

  await add('near_090', 0.9, { eventDateTime: futureDate(48), accessType: 'PUBLIC', eventType: 'BHANDARA' });
  await add('near_110', 1.1, { eventDateTime: futureDate(12), accessType: 'PUBLIC', eventType: 'BHANDARA' });
  await add('near_120', 1.2, { eventDateTime: futureDate(120), accessType: 'PUBLIC', eventType: 'BHANDARA' });
  await add('invite_only', 1.5, { eventDateTime: futureDate(72), accessType: 'INVITATION_ONLY', eventType: 'WEDDING' });
  await add('unknown_access', 2.0, { eventDateTime: futureDate(60), accessType: 'UNKNOWN', eventType: 'OTHER' });
  await add('approved_250', 2.5, {
    eventDateTime: futureDate(24),
    accessType: 'ORGANIZER_APPROVED',
    eventType: 'SANGEET',
  });
  await add('bhandara_320', 3.2, { eventDateTime: futureDate(20), accessType: 'PUBLIC', eventType: 'BHANDARA' });
  await add('wedding_800', 8, { eventDateTime: futureDate(24), accessType: 'PUBLIC', eventType: 'WEDDING' });
  await add('far_2500', 25, { eventDateTime: futureDate(24), accessType: 'PUBLIC', eventType: 'BHANDARA' });

  // Events that must never appear in discovery: past date (even with ACTIVE status) and REMOVED.
  await EventModel.create({
    createdBy: organizer.user.id,
    eventName: 'Event expired_past',
    eventType: 'BHANDARA',
    venueName: 'Past Venue',
    venueAddress: 'Past Road, Lucknow, Uttar Pradesh',
    location: { type: 'Point', coordinates: [CENTER.lng, CENTER.lat + 0.5 / KM_PER_DEG_LAT] },
    eventDateTime: new Date(Date.now() - 60 * 60 * 1000),
    accessType: 'PUBLIC',
    evidencePhotos: [],
    invitationCard: null,
    status: 'ACTIVE',
  });
  await EventModel.create({
    createdBy: organizer.user.id,
    eventName: 'Event removed_one',
    eventType: 'BHANDARA',
    venueName: 'Removed Venue',
    venueAddress: 'Removed Road, Lucknow, Uttar Pradesh',
    location: { type: 'Point', coordinates: [CENTER.lng, CENTER.lat + 0.5 / KM_PER_DEG_LAT] },
    eventDateTime: new Date(Date.now() + 24 * 60 * 60 * 1000),
    accessType: 'PUBLIC',
    evidencePhotos: [],
    invitationCard: null,
    status: 'REMOVED',
  });

  return { ids, agent: organizer.agent, userId: organizer.user.id, email: organizer.email };
}

describe('Nearby discovery API (geospatial)', () => {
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

  it('returns only discoverable, active, upcoming events within the radius sorted by distance', async () => {
    const { ids, email } = await seedScenario(ctx.app);

    const response = await request(ctx.app)
      .get('/api/events/nearby')
      .query({ lat: CENTER.lat, lng: CENTER.lng, radiusKm: 3 });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.map((event: { id: string }) => event.id)).toEqual([
      ids.near_090,
      ids.near_110,
      ids.near_120,
      ids.approved_250,
    ]);
    expect(response.body.meta).toMatchObject({ page: 1, total: 4, totalPages: 1, radiusKm: 3 });

    const distances = response.body.data.map((event: { distanceKm: number }) => event.distanceKm);
    expect(distances[0]).toBeCloseTo(0.9, 1);
    expect(distances[1]).toBeCloseTo(1.1, 1);
    expect(distances[2]).toBeCloseTo(1.2, 1);
    expect(distances[3]).toBeCloseTo(2.5, 1);
    expect([...distances].sort((a: number, b: number) => a - b)).toEqual(distances);

    // Invitation-only, unknown, expired, removed and out-of-radius events are excluded.
    const returnedIds = response.body.data.map((event: { id: string }) => event.id);
    expect(returnedIds).not.toContain(ids.invite_only);
    expect(returnedIds).not.toContain(ids.unknown_access);
    expect(returnedIds).not.toContain(ids.wedding_800);
    expect(returnedIds).not.toContain(ids.far_2500);

    // Public payload never leaks private organizer information.
    const raw = JSON.stringify(response.body);
    expect(raw).not.toContain(email);
    expect(raw).not.toContain('passwordHash');
    expect(raw).not.toContain('publicId');
    expect(response.body.data[0].organizer).toEqual({
      name: 'Scenario Organizer',
      karma: 0,
      badge: { key: 'BACHELOR_I', label: 'Bachelor', minKarma: 0 },
    });
    expect(response.body.data[0].isOwner).toBe(false);
  });

  it('converts kilometres to metres correctly (1 km radius includes 0.9 km but not 1.1 km)', async () => {
    const { ids } = await seedScenario(ctx.app);

    const oneKm = await request(ctx.app)
      .get('/api/events/nearby')
      .query({ lat: CENTER.lat, lng: CENTER.lng, radiusKm: 1 });
    expect(oneKm.status).toBe(200);
    expect(oneKm.body.data.map((event: { id: string }) => event.id)).toEqual([ids.near_090]);

    const twoKm = await request(ctx.app)
      .get('/api/events/nearby')
      .query({ lat: CENTER.lat, lng: CENTER.lng, radiusKm: 2 });
    expect(twoKm.body.data.map((event: { id: string }) => event.id)).toEqual([
      ids.near_090,
      ids.near_110,
      ids.near_120,
    ]);

    const tenKm = await request(ctx.app)
      .get('/api/events/nearby')
      .query({ lat: CENTER.lat, lng: CENTER.lng, radiusKm: 10 });
    expect(tenKm.body.meta.total).toBe(6);

    const thirtyKm = await request(ctx.app)
      .get('/api/events/nearby')
      .query({ lat: CENTER.lat, lng: CENTER.lng, radiusKm: 30 });
    expect(thirtyKm.body.meta.total).toBe(7);
    expect(thirtyKm.body.data.map((event: { id: string }) => event.id)).toContain(ids.far_2500);
  });

  it('includes restricted access listings only when includeRestricted=true', async () => {
    const { ids } = await seedScenario(ctx.app);

    const restricted = await request(ctx.app)
      .get('/api/events/nearby')
      .query({ lat: CENTER.lat, lng: CENTER.lng, radiusKm: 3, includeRestricted: 'true' });

    expect(restricted.status).toBe(200);
    expect(restricted.body.meta.total).toBe(6);
    expect(restricted.body.data.map((event: { id: string }) => event.id)).toEqual([
      ids.near_090,
      ids.near_110,
      ids.near_120,
      ids.invite_only,
      ids.unknown_access,
      ids.approved_250,
    ]);
    const accessTypes = restricted.body.data.map((event: { accessType: string }) => event.accessType);
    expect(accessTypes).toContain('INVITATION_ONLY');
    expect(accessTypes).toContain('UNKNOWN');
  });

  it('filters by event category', async () => {
    const { ids } = await seedScenario(ctx.app);

    const bhandaras = await request(ctx.app)
      .get('/api/events/nearby')
      .query({ lat: CENTER.lat, lng: CENTER.lng, radiusKm: 10, eventType: 'BHANDARA' });
    expect(bhandaras.status).toBe(200);
    expect(bhandaras.body.data.map((event: { id: string }) => event.id)).toEqual([
      ids.near_090,
      ids.near_110,
      ids.near_120,
      ids.bhandara_320,
    ]);

    const weddings = await request(ctx.app)
      .get('/api/events/nearby')
      .query({ lat: CENTER.lat, lng: CENTER.lng, radiusKm: 10, eventType: 'WEDDING' });
    expect(weddings.body.data.map((event: { id: string }) => event.id)).toEqual([ids.wedding_800]);
  });

  it('paginates without duplicates or gaps', async () => {
    const { ids } = await seedScenario(ctx.app);

    const page1 = await request(ctx.app)
      .get('/api/events/nearby')
      .query({ lat: CENTER.lat, lng: CENTER.lng, radiusKm: 10, page: 1, limit: 2 });
    expect(page1.status).toBe(200);
    expect(page1.body.data).toHaveLength(2);
    expect(page1.body.meta).toMatchObject({ page: 1, limit: 2, total: 6, totalPages: 3 });

    const page2 = await request(ctx.app)
      .get('/api/events/nearby')
      .query({ lat: CENTER.lat, lng: CENTER.lng, radiusKm: 10, page: 2, limit: 2 });
    const page3 = await request(ctx.app)
      .get('/api/events/nearby')
      .query({ lat: CENTER.lat, lng: CENTER.lng, radiusKm: 10, page: 3, limit: 2 });
    const page4 = await request(ctx.app)
      .get('/api/events/nearby')
      .query({ lat: CENTER.lat, lng: CENTER.lng, radiusKm: 10, page: 4, limit: 2 });

    const allIds = [...page1.body.data, ...page2.body.data, ...page3.body.data].map((e: { id: string }) => e.id);
    expect(allIds).toHaveLength(6);
    expect(new Set(allIds).size).toBe(6);
    expect(page4.body.data).toHaveLength(0);
    expect(page4.body.meta.total).toBe(6);

    // Expected full ordering by distance: 0.9, 1.1, 1.2, 3.2, 8 (approved_250 is at 2.5, wedding_800 at 8).
    expect(allIds).toEqual([
      ids.near_090,
      ids.near_110,
      ids.near_120,
      ids.approved_250,
      ids.bhandara_320,
      ids.wedding_800,
    ]);
  });

  it('orders events at the same location by the soonest date first', async () => {
    const { agent } = await registerUser(ctx.app);
    const location = pointAt(1.0, 0);

    const later = await createEventViaApi(agent, {
      eventName: 'Tie Later Event',
      ...location,
      eventDateTime: futureDate(72),
    });
    const sooner = await createEventViaApi(agent, {
      eventName: 'Tie Sooner Event',
      ...location,
      eventDateTime: futureDate(12),
    });

    const response = await request(ctx.app)
      .get('/api/events/nearby')
      .query({ lat: CENTER.lat, lng: CENTER.lng, radiusKm: 2 });
    expect(response.body.data.map((event: { id: string }) => event.id)).toEqual([sooner.id, later.id]);
  });

  it('reflects the viewer upvote state when authenticated', async () => {
    const { ids, agent } = await seedScenario(ctx.app);
    const upvote = await agent.post(`/api/events/${ids.near_090}/upvote`).set(CSRF);
    expect(upvote.status).toBe(201);

    const asViewer = await agent
      .get('/api/events/nearby')
      .query({ lat: CENTER.lat, lng: CENTER.lng, radiusKm: 3 });
    const first = asViewer.body.data[0];
    expect(first.id).toBe(ids.near_090);
    expect(first.hasUpvoted).toBe(true);
    expect(first.upvoteCount).toBe(1);
    expect(first.isOwner).toBe(true);
    expect(asViewer.body.data[1].hasUpvoted).toBe(false);
    expect(asViewer.body.data[1].upvoteCount).toBe(0);

    const anonymous = await request(ctx.app)
      .get('/api/events/nearby')
      .query({ lat: CENTER.lat, lng: CENTER.lng, radiusKm: 3 });
    expect(anonymous.body.data[0].hasUpvoted).toBe(false);
    expect(anonymous.body.data[0].upvoteCount).toBe(1);
    expect(anonymous.body.data[0].isOwner).toBe(false);
  });

  it('validates geospatial query parameters', async () => {
    const missingCoords = await request(ctx.app).get('/api/events/nearby');
    expect(missingCoords.status).toBe(400);
    const fields = (missingCoords.body.error.details as Array<{ field: string }>).map((d) => d.field);
    expect(fields).toEqual(expect.arrayContaining(['lat', 'lng']));

    const badLat = await request(ctx.app).get('/api/events/nearby').query({ lat: 120, lng: 80.9, radiusKm: 5 });
    expect(badLat.status).toBe(400);

    const badRadius = await request(ctx.app).get('/api/events/nearby').query({ lat: 26.8, lng: 80.9, radiusKm: 500 });
    expect(badRadius.status).toBe(400);
    expect(badRadius.body.error.details).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'radiusKm' })]));

    const badPage = await request(ctx.app).get('/api/events/nearby').query({ lat: 26.8, lng: 80.9, page: 0 });
    expect(badPage.status).toBe(400);

    const badType = await request(ctx.app)
      .get('/api/events/nearby')
      .query({ lat: 26.8, lng: 80.9, eventType: 'FESTIVAL' });
    expect(badType.status).toBe(400);

    const repeatedParam = await request(ctx.app).get('/api/events/nearby?lat=26.8&lat=27.0&lng=80.9');
    expect(repeatedParam.status).toBe(400);
  });

  it('returns an empty list when nothing is within the radius', async () => {
    await seedScenario(ctx.app);
    const response = await request(ctx.app)
      .get('/api/events/nearby')
      .query({ lat: 19.076, lng: 72.8777, radiusKm: 5 }); // Mumbai
    expect(response.status).toBe(200);
    expect(response.body.data).toEqual([]);
    expect(response.body.meta.total).toBe(0);
    expect(response.body.meta.totalPages).toBe(0);
  });
});
