import fs from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { env } from '../src/config/env.js';
import { EventModel } from '../src/models/Event.js';
import { EventUpvoteModel } from '../src/models/EventUpvote.js';
import { expirePastEvents } from '../src/services/expiry.service.js';
import {
  clearCollections,
  createEventViaApi,
  CSRF,
  eventPayload,
  gifBuffer,
  jpegBuffer,
  pdfBuffer,
  pngBuffer,
  registerUser,
  setupTestApp,
  teardownTestApp,
  type TestContext,
} from './helpers.js';

function fileNameFromUrl(url: string): string {
  return path.basename(new URL(url).pathname);
}

describe('Events API', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await setupTestApp();
  });

  afterAll(async () => {
    await teardownTestApp(ctx);
  });

  beforeEach(async () => {
    await clearCollections();
    await fs.rm(env.uploadDir, { recursive: true, force: true });
  });

  it('rejects unauthenticated event creation', async () => {
    const response = await request(ctx.app).post('/api/events').set(CSRF).field(eventPayload());
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('creates a bhandara event with camera evidence and a PDF invitation card', async () => {
    const { agent, user } = await registerUser(ctx.app);
    const capturedAt = new Date().toISOString();

    const response = await agent
      .post('/api/events')
      .set(CSRF)
      .field(eventPayload({ eventName: '  Sunday <b>Bhandara</b>  ' }))
      .attach('evidencePhoto', pngBuffer(), { filename: 'live-capture.png', contentType: 'image/png' })
      .attach('invitationCard', pdfBuffer(), { filename: 'invite.pdf', contentType: 'application/pdf' })
      .field('evidenceSource', 'CAMERA')
      .field('evidenceCapturedAt', capturedAt)
      .field('invitationAuthorized', 'true');

    expect(response.status).toBe(201);
    const event = response.body.data;

    expect(event).toMatchObject({
      eventName: 'Sunday Bhandara',
      eventType: 'BHANDARA',
      venueName: 'Hanuman Mandir',
      accessType: 'PUBLIC',
      status: 'ACTIVE',
      upvoteCount: 0,
      hasUpvoted: false,
      isOwner: true,
      organizer: {
        name: user.name,
        karma: 0,
        badge: { key: 'BACHELOR_I', label: 'Bachelor', minKarma: 0 },
      },
      bhandaraDetails: { majorDishes: ['Puri', 'Sabzi', 'Halwa'], approximateCrowd: 300 },
    });
    expect(event.location).toEqual({ type: 'Point', coordinates: [80.9462, 26.8467] });
    expect(event.weddingDetails).toBeUndefined();
    expect(event.evidencePhotos).toHaveLength(1);
    expect(event.evidencePhotos[0]).toMatchObject({ source: 'CAMERA', capturedAt });
    expect(event.invitationCard).toMatchObject({
      fileType: 'application/pdf',
      fileName: 'invite.pdf',
    });
    // Internal storage details are never exposed.
    expect(event.evidencePhotos[0].publicId).toBeUndefined();
    expect(event.invitationCard.publicId).toBeUndefined();
    expect(JSON.stringify(response.body)).not.toContain('passwordHash');
    expect(JSON.stringify(response.body)).not.toContain(user.email);

    // Files were stored outside MongoDB and are reachable over HTTP.
    const photoName = fileNameFromUrl(event.evidencePhotos[0].imageUrl);
    const cardName = fileNameFromUrl(event.invitationCard.fileUrl);
    await expect(fs.stat(path.join(env.uploadDir, 'events', photoName))).resolves.toBeTruthy();
    await expect(fs.stat(path.join(env.uploadDir, 'events', cardName))).resolves.toBeTruthy();
    const fileResponse = await request(ctx.app).get(`/uploads/events/${photoName}`);
    expect(fileResponse.status).toBe(200);
    expect(fileResponse.headers['content-type']).toContain('image/png');

    // The database document references the creator and holds only metadata.
    const stored = await EventModel.findById(event.id).lean();
    expect(String(stored?.createdBy)).toBe(user.id);
    expect(stored?.evidencePhotos[0]).toMatchObject({ provider: 'local', source: 'CAMERA' });
    expect(stored?.invitationCard).toMatchObject({ fileType: 'application/pdf', provider: 'local' });
    expect(stored?.location).toEqual({ type: 'Point', coordinates: [80.9462, 26.8467] });

    // The event is retrievable publicly by id.
    const publicView = await request(ctx.app).get(`/api/events/${event.id}`);
    expect(publicView.status).toBe(200);
    expect(publicView.body.data.isOwner).toBe(false);
    expect(publicView.body.data.organizer).toEqual({
      name: user.name,
      karma: 0,
      badge: { key: 'BACHELOR_I', label: 'Bachelor', minKarma: 0 },
    });
  });

  it('rejects device-uploaded primary evidence on create and stores nothing', async () => {
    const { agent } = await registerUser(ctx.app);

    const uploaded = await agent
      .post('/api/events')
      .set(CSRF)
      .field(eventPayload({ eventName: 'Uploaded Photo Bhandara' }))
      .attach('evidencePhoto', jpegBuffer(), { filename: 'old-photo.jpg', contentType: 'image/jpeg' })
      .field('evidenceSource', 'UPLOAD')
      .field('evidenceCapturedAt', new Date().toISOString());
    expect(uploaded.status).toBe(400);
    expect(uploaded.body.error.code).toBe('EVIDENCE_CAMERA_REQUIRED');

    // Omitting the source entirely must not fall back to a device upload.
    const missingSource = await agent
      .post('/api/events')
      .set(CSRF)
      .field(eventPayload({ eventName: 'No Source Bhandara' }))
      .attach('evidencePhoto', jpegBuffer(), { filename: 'no-source.jpg', contentType: 'image/jpeg' })
      .field('evidenceCapturedAt', new Date().toISOString());
    expect(missingSource.status).toBe(400);
    expect(missingSource.body.error.code).toBe('EVIDENCE_CAMERA_REQUIRED');

    expect(await EventModel.countDocuments()).toBe(0);
    const leftovers = await fs.readdir(path.join(env.uploadDir, 'events')).catch(() => []);
    expect(leftovers).toHaveLength(0);
  });

  it('requires a fresh capture timestamp for camera photos', async () => {
    const { agent } = await registerUser(ctx.app);

    const missing = await agent
      .post('/api/events')
      .set(CSRF)
      .field(eventPayload({ eventName: 'Camera Missing Timestamp' }))
      .attach('evidencePhoto', pngBuffer(), { filename: 'capture.png', contentType: 'image/png' })
      .field('evidenceSource', 'CAMERA');
    expect(missing.status).toBe(400);
    expect(missing.body.error.code).toBe('CAPTURE_TIMESTAMP_REQUIRED');

    const old = await agent
      .post('/api/events')
      .set(CSRF)
      .field(eventPayload({ eventName: 'Camera Old Timestamp' }))
      .attach('evidencePhoto', pngBuffer(), { filename: 'capture.png', contentType: 'image/png' })
      .field('evidenceSource', 'CAMERA')
      .field('evidenceCapturedAt', new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString());
    expect(old.status).toBe(400);
    expect(old.body.error.code).toBe('INVALID_CAPTURE_TIMESTAMP');

    const future = await agent
      .post('/api/events')
      .set(CSRF)
      .field(eventPayload({ eventName: 'Camera Future Timestamp' }))
      .attach('evidencePhoto', pngBuffer(), { filename: 'capture.png', contentType: 'image/png' })
      .field('evidenceSource', 'CAMERA')
      .field('evidenceCapturedAt', new Date(Date.now() + 10 * 60 * 1000).toISOString());
    expect(future.status).toBe(400);
    expect(future.body.error.code).toBe('INVALID_CAPTURE_TIMESTAMP');

    // Nothing should have been stored for the failed attempts.
    expect(await EventModel.countDocuments()).toBe(0);
  });

  it('creates wedding-family events with weddingDetails only and OTHER events with no category details', async () => {
    const { agent } = await registerUser(ctx.app);

    const wedding = await agent
      .post('/api/events')
      .set(CSRF)
      .field(
        eventPayload({
          eventName: 'Aggarwal Sangeet',
          eventType: 'SANGEET',
          familyName: 'Aggarwal Family',
          brideName: 'Poonam',
          groomName: 'Yash',
          // Sent by mistake: must be ignored for non-bhandara categories.
          majorDishes: JSON.stringify(['Halwa']),
        }),
      )
      .attach('invitationCard', pngBuffer(), { filename: 'invite.png', contentType: 'image/png' })
      .field('invitationAuthorized', 'true');

    expect(wedding.status).toBe(201);
    expect(wedding.body.data.weddingDetails).toEqual({
      familyName: 'Aggarwal Family',
      brideName: 'Poonam',
      groomName: 'Yash',
    });
    expect(wedding.body.data.bhandaraDetails).toBeUndefined();
    expect(wedding.body.data.invitationCard).toMatchObject({ fileType: 'image/png', fileName: 'invite.png' });

    const other = await agent
      .post('/api/events')
      .set(CSRF)
      .field(
        eventPayload({
          eventName: 'Community Cleanup Drive',
          eventType: 'OTHER',
          familyName: 'Should Be Ignored',
          approximateCrowd: '50',
        }),
      );

    expect(other.status).toBe(201);
    expect(other.body.data.bhandaraDetails).toBeUndefined();
    expect(other.body.data.weddingDetails).toBeUndefined();
  });

  it('requires explicit authorization before accepting an invitation card', async () => {
    const { agent } = await registerUser(ctx.app);

    const response = await agent
      .post('/api/events')
      .set(CSRF)
      .field(eventPayload({ eventName: 'Invite Without Permission' }))
      .attach('invitationCard', pngBuffer(), { filename: 'invite.png', contentType: 'image/png' });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('INVITATION_AUTHORIZATION_REQUIRED');
    expect(await EventModel.countDocuments()).toBe(0);
  });

  it('validates mandatory fields, coordinates and future dates', async () => {
    const { agent } = await registerUser(ctx.app);

    const missing = await agent.post('/api/events').set(CSRF).field({ eventType: 'BHANDARA' });
    expect(missing.status).toBe(400);
    expect(missing.body.error.code).toBe('VALIDATION_ERROR');
    const fields = (missing.body.error.details as Array<{ field: string }>).map((d) => d.field);
    expect(fields).toEqual(
      expect.arrayContaining([
        'eventName',
        'venueName',
        'venueAddress',
        'latitude',
        'longitude',
        'eventDateTime',
        'accessType',
      ]),
    );

    const badCategory = await agent.post('/api/events').set(CSRF).field(eventPayload({ eventType: 'FESTIVAL' }));
    expect(badCategory.status).toBe(400);

    const badAccess = await agent.post('/api/events').set(CSRF).field(eventPayload({ accessType: 'OPEN' }));
    expect(badAccess.status).toBe(400);

    const badCoords = await agent.post('/api/events').set(CSRF).field(eventPayload({ latitude: '95' }));
    expect(badCoords.status).toBe(400);
    expect(badCoords.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'latitude' })]),
    );

    const pastDate = await agent
      .post('/api/events')
      .set(CSRF)
      .field(eventPayload({ eventDateTime: new Date(Date.now() - 60_000).toISOString() }));
    expect(pastDate.status).toBe(400);
    expect(pastDate.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'eventDateTime' })]),
    );

    const badCrowd = await agent.post('/api/events').set(CSRF).field(eventPayload({ approximateCrowd: '-5' }));
    expect(badCrowd.status).toBe(400);

    expect(await EventModel.countDocuments()).toBe(0);
  });

  it('sanitizes HTML/script input before storing', async () => {
    const { agent } = await registerUser(ctx.app);
    const { id } = await createEventViaApi(agent, {
      eventName: '<script>alert("xss")</script>Clean Bhandara',
      venueName: '<b>Shri</b> Mandir',
      venueAddress: 'Sector <i>18</i>, Noida, Uttar Pradesh',
      familyName: '',
    });

    const stored = await EventModel.findById(id).lean();
    expect(stored?.eventName).toBe('Clean Bhandara');
    expect(stored?.venueName).toBe('Shri Mandir');
    expect(stored?.venueAddress).toBe('Sector 18, Noida, Uttar Pradesh');
    expect(stored?.eventName).not.toContain('<');
  });

  it('prevents accidental duplicate submissions of the same event', async () => {
    const { agent } = await registerUser(ctx.app);
    const payload = eventPayload({ eventName: 'Duplicate Check Bhandara' });
    const first = await agent.post('/api/events').set(CSRF).field(payload);
    expect(first.status).toBe(201);
    const firstId = first.body.data.id as string;

    const second = await agent.post('/api/events').set(CSRF).field(payload);
    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe('DUPLICATE_EVENT');
    expect(second.body.error.details.existingEventId).toBe(firstId);
    expect(await EventModel.countDocuments()).toBe(1);
  });

  it('validates file type, real file content, declared type and size', async () => {
    const { agent } = await registerUser(ctx.app);

    // GIF is not an allowed evidence format (rejected by Multer's filter).
    const gif = await agent
      .post('/api/events')
      .set(CSRF)
      .field(eventPayload({ eventName: 'GIF Evidence' }))
      .field('evidenceSource', 'CAMERA')
      .field('evidenceCapturedAt', new Date().toISOString())
      .attach('evidencePhoto', gifBuffer(), { filename: 'anim.gif', contentType: 'image/gif' });
    expect(gif.status).toBe(415);
    expect(gif.body.error.code).toBe('UNSUPPORTED_FILE_TYPE');

    // A text file pretending to be a PNG is caught by magic-byte inspection.
    const fakePng = await agent
      .post('/api/events')
      .set(CSRF)
      .field(eventPayload({ eventName: 'Fake PNG' }))
      .field('evidenceSource', 'CAMERA')
      .field('evidenceCapturedAt', new Date().toISOString())
      .attach('evidencePhoto', Buffer.from('this is definitely not a png file'), {
        filename: 'fake.png',
        contentType: 'image/png',
      });
    expect(fakePng.status).toBe(415);
    expect(fakePng.body.error.code).toBe('INVALID_FILE_CONTENT');

    // PDF bytes declared as JPEG (type mismatch).
    const mismatch = await agent
      .post('/api/events')
      .set(CSRF)
      .field(eventPayload({ eventName: 'Mismatch Card' }))
      .attach('invitationCard', pdfBuffer(), { filename: 'invite.jpg', contentType: 'image/jpeg' })
      .field('invitationAuthorized', 'true');
    expect(mismatch.status).toBe(415);
    expect(mismatch.body.error.code).toBe('FILE_TYPE_MISMATCH');

    // PDF is not allowed as evidence.
    const pdfEvidence = await agent
      .post('/api/events')
      .set(CSRF)
      .field(eventPayload({ eventName: 'PDF Evidence' }))
      .field('evidenceSource', 'CAMERA')
      .field('evidenceCapturedAt', new Date().toISOString())
      .attach('evidencePhoto', pdfBuffer(), { filename: 'doc.pdf', contentType: 'application/pdf' });
    expect(pdfEvidence.status).toBe(415);

    // Oversized evidence (> 5 MB default) is rejected with 413.
    const big = Buffer.concat([pngBuffer(), Buffer.alloc(Math.ceil(env.MAX_EVIDENCE_PHOTO_MB * 1024 * 1024) + 1024)]);
    const tooBig = await agent
      .post('/api/events')
      .set(CSRF)
      .field(eventPayload({ eventName: 'Too Big Evidence' }))
      .field('evidenceSource', 'CAMERA')
      .field('evidenceCapturedAt', new Date().toISOString())
      .attach('evidencePhoto', big, { filename: 'big.png', contentType: 'image/png' });
    expect(tooBig.status).toBe(413);
    expect(tooBig.body.error.code).toBe('FILE_TOO_LARGE');

    expect(await EventModel.countDocuments()).toBe(0);
    const uploadsDir = path.join(env.uploadDir, 'events');
    const leftovers = await fs.readdir(uploadsDir).catch(() => []);
    expect(leftovers).toHaveLength(0);
  });

  it('returns 400 for malformed ids and 404 for unknown events', async () => {
    const invalid = await request(ctx.app).get('/api/events/not-an-id');
    expect(invalid.status).toBe(400);

    const unknown = await request(ctx.app).get('/api/events/64b7f0c2a1b2c3d4e5f60718');
    expect(unknown.status).toBe(404);
    expect(unknown.body.error.code).toBe('EVENT_NOT_FOUND');
  });

  it('enforces ownership for edits and deletes', async () => {
    const owner = await registerUser(ctx.app, { name: 'Owner User' });
    const stranger = await registerUser(ctx.app, { name: 'Stranger User' });
    const { id } = await createEventViaApi(owner.agent, { eventName: 'Owned Bhandara' });

    const patchAsStranger = await stranger.agent.patch(`/api/events/${id}`).set(CSRF).field('eventName', 'Hijacked');
    expect(patchAsStranger.status).toBe(403);
    expect(patchAsStranger.body.error.code).toBe('NOT_EVENT_OWNER');

    const deleteAsStranger = await stranger.agent.delete(`/api/events/${id}`).set(CSRF);
    expect(deleteAsStranger.status).toBe(403);
    expect(deleteAsStranger.body.error.code).toBe('NOT_EVENT_OWNER');

    const stillThere = await request(ctx.app).get(`/api/events/${id}`);
    expect(stillThere.status).toBe(200);
    expect(stillThere.body.data.eventName).toBe('Owned Bhandara');

    const unauthPatch = await request(ctx.app).patch(`/api/events/${id}`).set(CSRF).field('eventName', 'Nope');
    expect(unauthPatch.status).toBe(401);
  });

  it('lets the owner edit fields, switch category and replace/remove camera photos', async () => {
    const { agent } = await registerUser(ctx.app);
    const firstCapturedAt = new Date().toISOString();
    const created = await agent
      .post('/api/events')
      .set(CSRF)
      .field(eventPayload({ eventName: 'Editable Bhandara' }))
      .attach('evidencePhoto', pngBuffer(), { filename: 'first.png', contentType: 'image/png' })
      .attach('invitationCard', pdfBuffer(), { filename: 'invite.pdf', contentType: 'application/pdf' })
      .field('evidenceSource', 'CAMERA')
      .field('evidenceCapturedAt', firstCapturedAt)
      .field('invitationAuthorized', 'true');
    expect(created.status).toBe(201);
    expect(created.body.data.evidencePhotos[0]).toMatchObject({ source: 'CAMERA', capturedAt: firstCapturedAt });

    const id = created.body.data.id as string;
    const oldPhotoName = fileNameFromUrl(created.body.data.evidencePhotos[0].imageUrl);
    const oldCardName = fileNameFromUrl(created.body.data.invitationCard.fileUrl);

    // Replacing the primary photo with a device upload is rejected and changes nothing.
    const uploadReplacement = await agent
      .patch(`/api/events/${id}`)
      .set(CSRF)
      .field('eventName', 'Should Not Save')
      .attach('evidencePhoto', jpegBuffer(), { filename: 'uploaded.jpg', contentType: 'image/jpeg' })
      .field('evidenceSource', 'UPLOAD')
      .field('evidenceCapturedAt', new Date().toISOString());
    expect(uploadReplacement.status).toBe(400);
    expect(uploadReplacement.body.error.code).toBe('EVIDENCE_CAMERA_REQUIRED');
    expect(await EventModel.countDocuments({ eventName: 'Should Not Save' })).toBe(0);

    // Switch to a wedding-family event, update text, replace the photo with a camera capture, remove the invitation.
    const secondCapturedAt = new Date().toISOString();
    const updated = await agent
      .patch(`/api/events/${id}`)
      .set(CSRF)
      .field('eventName', 'Renamed Sangeet')
      .field('eventType', 'SANGEET')
      .field('familyName', 'Gupta Family')
      .field('brideName', 'Riya')
      .field('groomName', 'Arjun')
      .field('majorDishes', '')
      .field('removeInvitationCard', 'true')
      .attach('evidencePhoto', jpegBuffer(), { filename: 'second.jpg', contentType: 'image/jpeg' })
      .field('evidenceSource', 'CAMERA')
      .field('evidenceCapturedAt', secondCapturedAt);

    expect(updated.status).toBe(200);
    expect(updated.body.data).toMatchObject({
      eventName: 'Renamed Sangeet',
      eventType: 'SANGEET',
      weddingDetails: { familyName: 'Gupta Family', brideName: 'Riya', groomName: 'Arjun' },
      invitationCard: null,
    });
    expect(updated.body.data.bhandaraDetails).toBeUndefined();
    expect(updated.body.data.evidencePhotos[0].source).toBe('CAMERA');
    expect(updated.body.data.evidencePhotos[0].capturedAt).toBe(secondCapturedAt);

    const newPhotoName = fileNameFromUrl(updated.body.data.evidencePhotos[0].imageUrl);
    expect(newPhotoName).not.toBe(oldPhotoName);

    // Old files are cleaned up; the new one exists.
    const remaining = await fs.readdir(path.join(env.uploadDir, 'events'));
    expect(remaining).toContain(newPhotoName);
    expect(remaining).not.toContain(oldPhotoName);
    expect(remaining).not.toContain(oldCardName);
  });

  it('keeps legacy uploaded evidence readable and editable until it is replaced with a camera capture or removed', async () => {
    const { agent, user } = await registerUser(ctx.app);
    const legacyUploadedAt = new Date('2025-01-15T10:00:00.000Z');
    const legacy = await EventModel.create({
      createdBy: user.id,
      eventName: 'Legacy Uploaded Bhandara',
      eventType: 'BHANDARA',
      venueName: 'Purana Mandir',
      venueAddress: 'Chowk, Lucknow, Uttar Pradesh',
      location: { type: 'Point', coordinates: [80.9462, 26.8467] },
      eventDateTime: new Date(Date.now() + 48 * 60 * 60 * 1000),
      accessType: 'PUBLIC',
      evidencePhotos: [
        {
          imageUrl: '/uploads/events/legacy-photo.png',
          provider: 'local',
          resourceType: 'image',
          source: 'UPLOAD',
          capturedAt: null,
          uploadedAt: legacyUploadedAt,
        },
      ],
      invitationCard: null,
      status: 'ACTIVE',
    });
    const id = String(legacy._id);

    // Legacy photos stay visible on public details.
    const detail = await request(ctx.app).get(`/api/events/${id}`);
    expect(detail.status).toBe(200);
    expect(detail.body.data.evidencePhotos[0]).toMatchObject({
      source: 'UPLOAD',
      capturedAt: null,
      imageUrl: '/uploads/events/legacy-photo.png',
    });

    // Editing other fields leaves the legacy photo untouched (no re-upload needed).
    const renamed = await agent.patch(`/api/events/${id}`).set(CSRF).field('eventName', 'Legacy Bhandara Renamed');
    expect(renamed.status).toBe(200);
    expect(renamed.body.data.evidencePhotos[0]).toMatchObject({
      source: 'UPLOAD',
      imageUrl: '/uploads/events/legacy-photo.png',
    });

    // Trying to replace it with another device upload is rejected and leaves it intact.
    const uploadReplace = await agent
      .patch(`/api/events/${id}`)
      .set(CSRF)
      .attach('evidencePhoto', jpegBuffer(), { filename: 'new-upload.jpg', contentType: 'image/jpeg' })
      .field('evidenceSource', 'UPLOAD');
    expect(uploadReplace.status).toBe(400);
    expect(uploadReplace.body.error.code).toBe('EVIDENCE_CAMERA_REQUIRED');
    expect((await EventModel.findById(id).lean())?.evidencePhotos[0]?.source).toBe('UPLOAD');

    // Replacing it with a live camera capture is allowed.
    const replacementCapturedAt = new Date().toISOString();
    const replaced = await agent
      .patch(`/api/events/${id}`)
      .set(CSRF)
      .attach('evidencePhoto', pngBuffer(), { filename: 'camera.png', contentType: 'image/png' })
      .field('evidenceSource', 'CAMERA')
      .field('evidenceCapturedAt', replacementCapturedAt);
    expect(replaced.status).toBe(200);
    expect(replaced.body.data.evidencePhotos[0]).toMatchObject({
      source: 'CAMERA',
      capturedAt: replacementCapturedAt,
    });
    expect(replaced.body.data.evidencePhotos[0].imageUrl).not.toBe('/uploads/events/legacy-photo.png');

    // Removing the primary photo is still allowed without any upload.
    const removed = await agent.patch(`/api/events/${id}`).set(CSRF).field('removeEvidencePhoto', 'true');
    expect(removed.status).toBe(200);
    expect(removed.body.data.evidencePhotos).toEqual([]);
  });

  it('clears bhandara dishes and crowd size with empty values and leaves omitted fields unchanged', async () => {
    const { agent } = await registerUser(ctx.app);
    const { id } = await createEventViaApi(agent, {
      eventName: 'Clearable Bhandara',
      majorDishes: JSON.stringify(['Puri', 'Sabzi', 'Halwa']),
      approximateCrowd: '300',
    });

    // Omitted fields stay untouched; '[]' clears dishes and '' clears the crowd size.
    const cleared = await agent
      .patch(`/api/events/${id}`)
      .set(CSRF)
      .field('majorDishes', '[]')
      .field('approximateCrowd', '');
    expect(cleared.status).toBe(200);
    expect(cleared.body.data.eventName).toBe('Clearable Bhandara');
    expect(cleared.body.data.bhandaraDetails).toBeUndefined();

    // A comma-separated list is accepted on update too.
    const refilled = await agent
      .patch(`/api/events/${id}`)
      .set(CSRF)
      .field('majorDishes', 'Kheer, Puri, kheer')
      .field('approximateCrowd', '150');
    expect(refilled.status).toBe(200);
    expect(refilled.body.data.bhandaraDetails).toEqual({
      majorDishes: ['Kheer', 'Puri'],
      approximateCrowd: 150,
    });

    // Sending only the crowd size keeps the existing dishes.
    const crowdOnly = await agent.patch(`/api/events/${id}`).set(CSRF).field('approximateCrowd', '200');
    expect(crowdOnly.status).toBe(200);
    expect(crowdOnly.body.data.bhandaraDetails).toEqual({
      majorDishes: ['Kheer', 'Puri'],
      approximateCrowd: 200,
    });
  });

  it('deletes an event softly (REMOVED) and hides it from public APIs', async () => {
    const { agent } = await registerUser(ctx.app);
    const { id } = await createEventViaApi(agent, { eventName: 'To Be Removed' });

    const removed = await agent.delete(`/api/events/${id}`).set(CSRF);
    expect(removed.status).toBe(200);
    expect(removed.body.data).toEqual({ id, status: 'REMOVED' });

    expect((await request(ctx.app).get(`/api/events/${id}`)).status).toBe(404);

    const nearby = await request(ctx.app).get('/api/events/nearby').query({ lat: 26.8467, lng: 80.9462, radiusKm: 5 });
    expect(nearby.status).toBe(200);
    expect(nearby.body.data).toHaveLength(0);

    // Owners still see it in My Events, clearly labelled REMOVED.
    const mine = await agent.get('/api/events/my-events');
    expect(mine.status).toBe(200);
    expect(mine.body.data).toHaveLength(1);
    expect(mine.body.data[0].status).toBe('REMOVED');

    // Deleting again gives 404.
    expect((await agent.delete(`/api/events/${id}`).set(CSRF)).status).toBe(404);
  });

  it('lists only the current user events with pagination (My Events)', async () => {
    const alice = await registerUser(ctx.app, { name: 'Alice' });
    const bob = await registerUser(ctx.app, { name: 'Bob' });

    await createEventViaApi(alice.agent, { eventName: 'Alice Event One' });
    await createEventViaApi(alice.agent, { eventName: 'Alice Event Two' });
    await createEventViaApi(alice.agent, { eventName: 'Alice Event Three' });
    await createEventViaApi(bob.agent, { eventName: 'Bob Event' });

    expect((await request(ctx.app).get('/api/events/my-events')).status).toBe(401);

    const page1 = await alice.agent.get('/api/events/my-events').query({ page: 1, limit: 2 });
    expect(page1.status).toBe(200);
    expect(page1.body.data).toHaveLength(2);
    expect(page1.body.meta).toMatchObject({ page: 1, limit: 2, total: 3, totalPages: 2 });
    expect(page1.body.data.every((event: { organizer: { name: string } }) => event.organizer.name === 'Alice')).toBe(true);

    const page2 = await alice.agent.get('/api/events/my-events').query({ page: 2, limit: 2 });
    expect(page2.body.data).toHaveLength(1);
    const ids = [...page1.body.data, ...page2.body.data].map((event: { id: string }) => event.id);
    expect(new Set(ids).size).toBe(3);
  });

  it('expires events automatically once their date has passed', async () => {
    const { agent, user } = await registerUser(ctx.app);
    const { id } = await createEventViaApi(agent, { eventName: 'Upcoming First' });

    // Insert a past ACTIVE event directly to simulate time passing.
    const past = await EventModel.create({
      createdBy: user.id,
      eventName: 'Yesterday Bhandara',
      eventType: 'BHANDARA',
      venueName: 'Old Mandir',
      venueAddress: 'Old Chowk, Lucknow, Uttar Pradesh',
      location: { type: 'Point', coordinates: [80.9462, 26.8467] },
      eventDateTime: new Date(Date.now() - 60 * 60 * 1000),
      accessType: 'PUBLIC',
      evidencePhotos: [],
      invitationCard: null,
      status: 'ACTIVE',
    });

    const detail = await request(ctx.app).get(`/api/events/${past._id}`);
    expect(detail.status).toBe(200);
    expect(detail.body.data.status).toBe('EXPIRED');
    expect((await EventModel.findById(past._id).lean())?.status).toBe('EXPIRED');

    const nearby = await request(ctx.app).get('/api/events/nearby').query({ lat: 26.8467, lng: 80.9462, radiusKm: 5 });
    expect(nearby.body.data.map((e: { id: string }) => e.id)).toEqual([id]);

    // The sweep job expires any remaining past ACTIVE events.
    const another = await EventModel.create({
      ...past.toObject(),
      _id: undefined,
      eventName: 'Another Old Bhandara',
      status: 'ACTIVE',
    });
    const modified = await expirePastEvents();
    expect(modified).toBe(1);
    expect((await EventModel.findById(another._id).lean())?.status).toBe('EXPIRED');
  });

  it('keeps the geospatial and unique indexes in place', async () => {
    const eventIndexes = await EventModel.collection.indexes();
    const geoIndex = eventIndexes.find((index) => index.key && (index.key as Record<string, unknown>).location === '2dsphere');
    expect(geoIndex).toBeDefined();

    const userIndexes = await (await import('../src/models/User.js')).UserModel.collection.indexes();
    const emailIndex = userIndexes.find((index) => index.unique && (index.key as Record<string, unknown>).email === 1);
    expect(emailIndex).toBeDefined();

    const upvoteIndexes = await EventUpvoteModel.collection.indexes();
    const upvoteIndex = upvoteIndexes.find(
      (index) =>
        index.unique &&
        (index.key as Record<string, unknown>).userId === 1 &&
        (index.key as Record<string, unknown>).eventId === 1,
    );
    expect(upvoteIndex).toBeDefined();
  });
});
