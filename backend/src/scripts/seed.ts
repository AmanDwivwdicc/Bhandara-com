/**
 * Development seed script.
 *
 * Adds a demo account and clearly-labelled SAMPLE events around Lucknow so you can
 * try Explore / radius / upvotes without waiting for real submissions.
 *
 * Run with:  npm run seed   (from backend/)
 * Refuses to run when NODE_ENV=production.
 */
import bcrypt from 'bcryptjs';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { env } from '../config/env.js';
import { EventModel, type AccessType, type EventType } from '../models/Event.js';
import { UserModel } from '../models/User.js';

const SAMPLE_EMAIL = 'demo@bhandara.test';
const SAMPLE_PASSWORD = 'Bhandara@123';
const SAMPLE_NAME = 'Bhandara Demo Team';
const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

// Lucknow city centre. Offsets are in degrees so every sample lands at a known distance.
const CENTER = { lat: 26.8467, lng: 80.9462 };

interface SampleEvent {
  key: string;
  eventName: string;
  eventType: EventType;
  venueName: string;
  venueAddress: string;
  offsetLat: number;
  offsetLng: number;
  inDays: number;
  extraHours: number;
  accessType: AccessType;
  bhandaraDetails?: { majorDishes?: string[]; approximateCrowd?: number };
  weddingDetails?: { familyName?: string; brideName?: string; groomName?: string };
}

const SAMPLE_EVENTS: SampleEvent[] = [
  {
    key: 'sample-bhandara-sunday',
    eventName: 'Sample: Sunday Bhandara at Hanuman Mandir',
    eventType: 'BHANDARA',
    venueName: 'Hanuman Mandir (Sample)',
    venueAddress: 'Sample Road, Hazratganj, Lucknow, Uttar Pradesh',
    offsetLat: 0.008,
    offsetLng: 0.004,
    inDays: 2,
    extraHours: 3,
    accessType: 'PUBLIC',
    bhandaraDetails: { majorDishes: ['Puri', 'Sabzi', 'Halwa'], approximateCrowd: 300 },
  },
  {
    key: 'sample-wedding-sangeet',
    eventName: 'Sample: Sangeet Night — Aggarwal Family',
    eventType: 'SANGEET',
    venueName: 'Shri Ram Marriage Lawn (Sample)',
    venueAddress: 'Sample Nagar, Gomti Nagar, Lucknow, Uttar Pradesh',
    offsetLat: -0.014,
    offsetLng: 0.018,
    inDays: 4,
    extraHours: 9,
    accessType: 'ORGANIZER_APPROVED',
    weddingDetails: { familyName: 'Aggarwal Family', brideName: 'Poonam', groomName: 'Yash' },
  },
  {
    key: 'sample-wedding-reception',
    eventName: 'Sample: Sharma–Verma Wedding Reception',
    eventType: 'RECEPTION',
    venueName: 'Awadh Community Hall (Sample)',
    venueAddress: 'Sample Chauraha, Aliganj, Lucknow, Uttar Pradesh',
    offsetLat: 0.024,
    offsetLng: -0.022,
    inDays: 6,
    extraHours: 10,
    accessType: 'PUBLIC',
    weddingDetails: { familyName: 'Sharma & Verma Families', brideName: 'Ananya', groomName: 'Rohan' },
  },
  {
    key: 'sample-bhandara-invite-only',
    eventName: 'Sample: Invitation-Only Bhandara (restricted listing)',
    eventType: 'BHANDARA',
    venueName: 'Private Farmhouse (Sample)',
    venueAddress: 'Sample Village Road, Sitapur Road, Lucknow, Uttar Pradesh',
    offsetLat: 0.012,
    offsetLng: 0.011,
    inDays: 3,
    extraHours: 4,
    accessType: 'INVITATION_ONLY',
    bhandaraDetails: { majorDishes: ['Kheer', 'Poori', 'Aloo Sabzi'], approximateCrowd: 150 },
  },
  {
    key: 'sample-bhandara-far',
    eventName: 'Sample: Bhandara at Kanpur Community Ground',
    eventType: 'BHANDARA',
    venueName: 'Community Ground (Sample)',
    venueAddress: 'Sample Bypass Road, Kanpur, Uttar Pradesh',
    offsetLat: 0.23,
    offsetLng: 0.03,
    inDays: 5,
    extraHours: 2,
    accessType: 'PUBLIC',
    bhandaraDetails: { majorDishes: ['Puri', 'Chole', 'Boondi'], approximateCrowd: 500 },
  },
];

async function seed(): Promise<void> {
  if (env.isProduction) {
    console.error('Refusing to seed sample data while NODE_ENV=production. Seed is for local development only.');
    process.exit(1);
  }

  await connectDatabase(env.MONGODB_URI);

  let user = await UserModel.findOne({ email: SAMPLE_EMAIL });
  if (!user) {
    const passwordHash = await bcrypt.hash(SAMPLE_PASSWORD, env.BCRYPT_ROUNDS);
    user = await UserModel.create({ name: SAMPLE_NAME, email: SAMPLE_EMAIL, passwordHash });
    console.log(`Created demo user ${SAMPLE_EMAIL}`);
  } else {
    console.log(`Demo user ${SAMPLE_EMAIL} already exists — reusing it.`);
  }

  const now = Date.now();
  let created = 0;
  let skipped = 0;

  for (const sample of SAMPLE_EVENTS) {
    const existing = await EventModel.exists({
      createdBy: user._id,
      eventName: sample.eventName,
      status: { $ne: 'REMOVED' },
    });
    if (existing) {
      skipped += 1;
      continue;
    }

    await EventModel.create({
      createdBy: user._id,
      eventName: sample.eventName,
      eventType: sample.eventType,
      venueName: sample.venueName,
      venueAddress: sample.venueAddress,
      location: {
        type: 'Point',
        coordinates: [CENTER.lng + sample.offsetLng, CENTER.lat + sample.offsetLat],
      },
      eventDateTime: new Date(now + sample.inDays * DAY_MS + sample.extraHours * HOUR_MS),
      accessType: sample.accessType,
      ...(sample.bhandaraDetails ? { bhandaraDetails: sample.bhandaraDetails } : {}),
      ...(sample.weddingDetails ? { weddingDetails: sample.weddingDetails } : {}),
      evidencePhotos: [],
      invitationCard: null,
      status: 'ACTIVE',
    });
    created += 1;
  }

  console.log(`\nSeed complete: ${created} sample event(s) created, ${skipped} already present.`);
  console.log('All events are prefixed with "Sample:" and located around Lucknow (26.8467, 80.9462).');
  console.log(`Demo login: ${SAMPLE_EMAIL} / ${SAMPLE_PASSWORD}`);
  console.log('Explore tip: allow location near Lucknow or choose Lucknow manually, then pick a 5-10 km radius.');

  await disconnectDatabase();
}

seed().catch(async (error) => {
  console.error('Seed failed:', error);
  await disconnectDatabase().catch(() => undefined);
  process.exit(1);
});
