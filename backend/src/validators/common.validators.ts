import { z } from 'zod';
import { sanitizeText } from '../utils/sanitize.js';

export const objectIdSchema = z.string().regex(/^[a-fA-F0-9]{24}$/, 'Invalid id');

/** Required text: HTML is stripped first, then length is validated. */
export const cleanString = (max: number, label: string, min = 1) => {
  const tooShort = min > 1 ? `${label} must be at least ${min} characters` : `${label} is required`;
  return z.preprocess(
    (v) => (typeof v === 'string' ? sanitizeText(v) : v),
    z.string({ error: tooShort }).min(min, tooShort).max(max, `${label} must be at most ${max} characters`),
  );
};

/** Optional text for create requests: empty strings become undefined. */
export const optionalCleanString = (max: number, label: string) =>
  z.preprocess(
    (v) => {
      if (v === undefined || v === null) return undefined;
      if (typeof v !== 'string') return v;
      const cleaned = sanitizeText(v);
      return cleaned === '' ? undefined : cleaned;
    },
    z.string({ error: `${label} must be text` }).max(max, `${label} must be at most ${max} characters`).optional(),
  );

/** Optional text for PATCH requests: undefined = unchanged, empty string = clear the field. */
export const patchCleanString = (max: number, label: string) =>
  z.preprocess(
    (v) => {
      if (v === undefined) return undefined;
      if (v === null) return '';
      if (typeof v !== 'string') return v;
      return sanitizeText(v);
    },
    z.string({ error: `${label} must be text` }).max(max, `${label} must be at most ${max} characters`).optional(),
  );

const toNumber = (v: unknown) => (typeof v === 'string' && v.trim() !== '' ? Number(v) : v);

export const requiredNumber = (min: number, max: number, label: string) =>
  z.preprocess(
    toNumber,
    z
      .number({ error: `${label} is required` })
      .min(min, `${label} must be at least ${min}`)
      .max(max, `${label} must be at most ${max}`),
  );

/** Optional number for create requests: empty string / null become undefined. */
export const optionalNumber = (min: number, max: number, label: string, opts: { int?: boolean } = {}) => {
  const base = z
    .number({ error: `${label} must be a number` })
    .min(min, `${label} must be at least ${min}`)
    .max(max, `${label} must be at most ${max}`);
  return z.preprocess(
    (v) => (v === '' || v === null ? undefined : toNumber(v)),
    (opts.int ? base.int(`${label} must be a whole number`) : base).optional(),
  );
};

/** PATCH number: undefined = unchanged, empty string / null = clear, otherwise number. */
export const patchNumber = (min: number, max: number, label: string, opts: { int?: boolean } = {}) => {
  const base = z
    .number({ error: `${label} must be a number` })
    .min(min, `${label} must be at least ${min}`)
    .max(max, `${label} must be at most ${max}`);
  return z.preprocess(
    (v) => {
      if (v === undefined) return undefined;
      if (v === '' || v === null) return null;
      return toNumber(v);
    },
    (opts.int ? base.int(`${label} must be a whole number`) : base).nullable().optional(),
  );
};

const toDate = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? new Date(v) : v);

export const requiredDate = (label: string) =>
  z.preprocess(toDate, z.date({ error: `${label} must be a valid date and time` }));

/** Optional date for create requests: empty string / null / undefined become undefined. */
export const optionalDate = (label: string) =>
  z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? undefined : toDate(v)),
    z.date({ error: `${label} must be a valid date and time` }).optional(),
  );

/** Accepts booleans, "true"/"false", "1"/"0" (multipart forms send strings). */
export const flexibleBoolean = (defaultValue: boolean) =>
  z.preprocess((v) => {
    if (v === undefined || v === null || v === '') return undefined;
    if (typeof v === 'boolean') return v;
    if (typeof v === 'string') {
      const s = v.trim().toLowerCase();
      if (['true', '1', 'yes', 'on'].includes(s)) return true;
      if (['false', '0', 'no', 'off'].includes(s)) return false;
    }
    return v;
  }, z.boolean({ error: 'Must be true or false' }).default(defaultValue));

/** Integer from a query string, with a fallback when the param is missing. */
export const intQuery = (fallback: number, min: number, max: number, label: string) =>
  z.preprocess(
    (v) => {
      if (v === '' || v === null || v === undefined) return fallback;
      return typeof v === 'string' ? Number(v) : v;
    },
    z
      .number({ error: `${label} must be a number` })
      .int(`${label} must be a whole number`)
      .min(min, `${label} must be at least ${min}`)
      .max(max, `${label} must be at most ${max}`),
  );

export const emailSchema = z.preprocess(
  (v) => (typeof v === 'string' ? v.trim().toLowerCase() : v),
  z
    .string({ error: 'Email is required' })
    .min(1, 'Email is required')
    .max(254, 'Email is too long')
    .pipe(z.email('Please enter a valid email address')),
);
