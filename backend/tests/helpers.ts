import fs from 'node:fs/promises';
import type { Express } from 'express';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/db.js';
import { env } from '../src/config/env.js';

export interface TestContext {
  mongod: MongoMemoryServer;
  app: Express;
}

export async function setupTestApp(): Promise<TestContext> {
  const mongod = await MongoMemoryServer.create();
  await connectDatabase(mongod.getUri());
  return { mongod, app: createApp() };
}

export async function teardownTestApp(ctx: TestContext): Promise<void> {
  await disconnectDatabase();
  await ctx.mongod.stop();
  await fs.rm(env.uploadDir, { recursive: true, force: true });
}

export async function clearCollections(): Promise<void> {
  const collections = Object.values(mongoose.connection.collections);
  await Promise.all(collections.map((collection) => collection.deleteMany({})));
}

/** Every state-changing request needs this header (CSRF guard). */
export const CSRF = { 'X-Requested-With': 'bhandara-web' } as const;

export const DEFAULT_PASSWORD = 'Bhandara@123';

let emailCounter = 0;

export function uniqueEmail(prefix = 'user'): string {
  emailCounter += 1;
  return `${prefix}.${Date.now()}.${emailCounter}@example.test`;
}

export type TestAgent = ReturnType<typeof request.agent>;

export interface TestUser {
  agent: TestAgent;
  user: { id: string; name: string; email: string; createdAt: string };
  email: string;
  password: string;
}

export async function registerUser(
  app: Express,
  overrides: Partial<{ name: string; email: string; password: string }> = {},
): Promise<TestUser> {
  const email = overrides.email ?? uniqueEmail();
  const password = overrides.password ?? DEFAULT_PASSWORD;
  const name = overrides.name ?? 'Test User';
  const agent = request.agent(app);
  const response = await agent
    .post('/api/auth/register')
    .set(CSRF)
    .send({ name, email, password, confirmPassword: password });

  if (response.status !== 201) {
    throw new Error(`registerUser failed (${response.status}): ${JSON.stringify(response.body)}`);
  }

  return { agent, user: response.body.data.user, email, password };
}

// ---------- tiny valid files for upload tests ----------

const PNG_1X1_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

export const pngBuffer = (): Buffer => Buffer.from(PNG_1X1_BASE64, 'base64');

export const jpegBuffer = (): Buffer =>
  Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('fake-jpeg-body-for-tests'), Buffer.from([0xff, 0xd9])]);

export const pdfBuffer = (): Buffer => Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n');

export const gifBuffer = (): Buffer => Buffer.from(`GIF89a${'x'.repeat(32)}`);

// ---------- event helpers ----------

export function futureDate(hoursFromNow = 48): string {
  return new Date(Date.now() + hoursFromNow * 60 * 60 * 1000).toISOString();
}

export function eventPayload(overrides: Record<string, string> = {}): Record<string, string> {
  return {
    eventName: 'Sunday Bhandara',
    eventType: 'BHANDARA',
    venueName: 'Hanuman Mandir',
    venueAddress: 'Hazratganj, Lucknow, Uttar Pradesh',
    latitude: '26.8467',
    longitude: '80.9462',
    eventDateTime: futureDate(48),
    accessType: 'PUBLIC',
    majorDishes: JSON.stringify(['Puri', 'Sabzi', 'Halwa']),
    approximateCrowd: '300',
    ...overrides,
  };
}

export async function createEventViaApi(
  agent: TestAgent,
  overrides: Record<string, string> = {},
): Promise<{ id: string; body: Record<string, unknown> }> {
  const response = await agent.post('/api/events').set(CSRF).field(eventPayload(overrides));
  if (response.status !== 201) {
    throw new Error(`createEventViaApi failed (${response.status}): ${JSON.stringify(response.body)}`);
  }
  return { id: response.body.data.id, body: response.body.data };
}
