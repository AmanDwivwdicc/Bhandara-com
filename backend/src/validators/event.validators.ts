import { z } from 'zod';
import { ACCESS_TYPES, EVENT_TYPES, EVIDENCE_SOURCES } from '../models/Event.js';
import { REPORT_REASONS } from '../models/EventReport.js';
import {
  cleanString,
  flexibleBoolean,
  intQuery,
  objectIdSchema,
  optionalCleanString,
  optionalDate,
  optionalNumber,
  patchCleanString,
  patchNumber,
  requiredDate,
  requiredNumber,
} from './common.validators.js';

const dishItemSchema = z.preprocess(
  (item) => (typeof item === 'string' ? item.trim() : item),
  z
    .string({ error: 'Each dish must be text' })
    .min(1, 'Dish names cannot be empty')
    .max(60, 'Each dish name must be at most 60 characters'),
);

const dishesArraySchema = z
  .array(dishItemSchema)
  .max(20, 'Please list at most 20 dishes')
  .transform((items) => {
    const seen = new Set<string>();
    const unique: string[] = [];
    for (const item of items) {
      const key = item.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        unique.push(item);
      }
    }
    return unique.length > 0 ? unique : undefined;
  });

function parseDishesInput(v: unknown): unknown {
  if (v === undefined || v === null || v === '') return undefined;
  if (Array.isArray(v)) return v;
  if (typeof v === 'string') {
    const trimmed = v.trim();
    if (trimmed.startsWith('[')) {
      try {
        const parsed: unknown = JSON.parse(trimmed);
        if (Array.isArray(parsed)) return parsed;
      } catch {
        // fall through to comma-separated parsing
      }
    }
    return trimmed.split(',');
  }
  return v;
}

/** Accepts a JSON array string, a comma-separated string or a real array. Empty means "not provided". */
export const dishesSchema = z.preprocess(parseDishesInput, dishesArraySchema.optional());

/**
 * PATCH version: undefined = unchanged, empty string / empty array = clear all dishes.
 * Returns [] when cleared so the service can tell "clear" apart from "not sent".
 */
export const patchDishesSchema = z.preprocess((v) => {
  if (v === undefined) return undefined;
  if (v === null || v === '') return [];
  const parsed = parseDishesInput(v);
  if (Array.isArray(parsed)) {
    return parsed
      .filter((item) => !(typeof item === 'string' && item.trim() === ''))
      .map((item) => (typeof item === 'string' ? item.trim() : item));
  }
  return parsed;
}, z.array(dishItemSchema).max(20, 'Please list at most 20 dishes').transform((items) => {
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const item of items) {
    const key = item.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(item);
    }
  }
  return unique;
}).optional());

const createFields = {
  eventName: cleanString(120, 'Event name', 3),
  eventType: z.enum(EVENT_TYPES, { error: 'Please select a valid event category' }),
  venueName: cleanString(150, 'Venue name', 2),
  venueAddress: cleanString(300, 'Venue address', 5),
  latitude: requiredNumber(-90, 90, 'Latitude'),
  longitude: requiredNumber(-180, 180, 'Longitude'),
  eventDateTime: requiredDate('Event date and time'),
  accessType: z.enum(ACCESS_TYPES, { error: 'Please select an access classification' }),
  majorDishes: dishesSchema,
  approximateCrowd: optionalNumber(0, 1_000_000, 'Approximate crowd', { int: true }),
  familyName: optionalCleanString(80, 'Family name'),
  brideName: optionalCleanString(80, 'Bride name'),
  groomName: optionalCleanString(80, 'Groom name'),
  evidenceSource: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? 'UPLOAD' : v),
    z.enum(EVIDENCE_SOURCES, { error: 'Invalid evidence source' }),
  ),
  evidenceCapturedAt: optionalDate('Captured timestamp'),
  invitationAuthorized: flexibleBoolean(false),
};

export const createEventSchema = z.object(createFields).superRefine((data, ctx) => {
  if (data.eventDateTime.getTime() <= Date.now()) {
    ctx.addIssue({
      code: 'custom',
      path: ['eventDateTime'],
      message: 'Event date and time must be in the future',
    });
  }
});

export type CreateEventInput = z.infer<typeof createEventSchema>;

const updateFields = {
  eventName: cleanString(120, 'Event name', 3).optional(),
  eventType: z.enum(EVENT_TYPES, { error: 'Please select a valid event category' }).optional(),
  venueName: cleanString(150, 'Venue name', 2).optional(),
  venueAddress: cleanString(300, 'Venue address', 5).optional(),
  latitude: requiredNumber(-90, 90, 'Latitude').optional(),
  longitude: requiredNumber(-180, 180, 'Longitude').optional(),
  eventDateTime: requiredDate('Event date and time').optional(),
  accessType: z.enum(ACCESS_TYPES, { error: 'Please select an access classification' }).optional(),
  majorDishes: patchDishesSchema,
  approximateCrowd: patchNumber(0, 1_000_000, 'Approximate crowd', { int: true }),
  familyName: patchCleanString(80, 'Family name'),
  brideName: patchCleanString(80, 'Bride name'),
  groomName: patchCleanString(80, 'Groom name'),
  evidenceSource: z.preprocess(
    (v) => (v === '' || v === null ? undefined : v),
    z.enum(EVIDENCE_SOURCES, { error: 'Invalid evidence source' }).optional(),
  ),
  evidenceCapturedAt: optionalDate('Captured timestamp'),
  invitationAuthorized: flexibleBoolean(false),
  removeEvidencePhoto: flexibleBoolean(false),
  removeInvitationCard: flexibleBoolean(false),
};

export const updateEventSchema = z.object(updateFields).superRefine((data, ctx) => {
  const hasLat = data.latitude !== undefined;
  const hasLng = data.longitude !== undefined;
  if (hasLat !== hasLng) {
    ctx.addIssue({
      code: 'custom',
      path: [hasLat ? 'longitude' : 'latitude'],
      message: 'Latitude and longitude must be updated together',
    });
  }
  if (data.eventDateTime && data.eventDateTime.getTime() <= Date.now()) {
    ctx.addIssue({
      code: 'custom',
      path: ['eventDateTime'],
      message: 'Event date and time must be in the future',
    });
  }
});

export type UpdateEventInput = z.infer<typeof updateEventSchema>;

export const eventIdParamsSchema = z.object({
  id: objectIdSchema,
});

export type EventIdParams = z.infer<typeof eventIdParamsSchema>;

export const nearbyQuerySchema = z.object({
  lat: requiredNumber(-90, 90, 'Latitude'),
  lng: requiredNumber(-180, 180, 'Longitude'),
  radiusKm: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? 5 : typeof v === 'string' ? Number(v) : v),
    z
      .number({ error: 'Radius must be a number' })
      .min(0.5, 'Radius must be at least 0.5 km')
      .max(40, 'Radius must be at most 40 km'),
  ),
  page: intQuery(1, 1, 100_000, 'Page'),
  limit: intQuery(12, 1, 50, 'Limit'),
  includeRestricted: flexibleBoolean(false),
  eventType: z.preprocess(
    (v) => (v === '' || v === null ? undefined : v),
    z.enum(EVENT_TYPES, { error: 'Invalid event category filter' }).optional(),
  ),
});

export type NearbyQuery = z.infer<typeof nearbyQuerySchema>;

export const myEventsQuerySchema = z.object({
  page: intQuery(1, 1, 100_000, 'Page'),
  limit: intQuery(9, 1, 50, 'Limit'),
});

export type MyEventsQuery = z.infer<typeof myEventsQuerySchema>;

export const reportBodySchema = z.object({
  reason: z.enum(REPORT_REASONS, { error: 'Please choose a reason for reporting' }),
  details: optionalCleanString(500, 'Details'),
});

export type ReportBody = z.infer<typeof reportBodySchema>;
