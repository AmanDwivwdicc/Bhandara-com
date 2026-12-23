import { describe, expect, it } from 'vitest';
import {
  cn,
  fileSizeLabel,
  formatCount,
  formatDateTime,
  formatDistance,
  formatRelative,
  fromLocalDateTimeInput,
  initials,
  isFutureDateTime,
  parseDishes,
  toLocalDateTimeInput,
} from '@/lib/utils';

describe('formatDistance', () => {
  it('shows metres under 1 km, one decimal under 10 km and whole km above that', () => {
    expect(formatDistance(0.85)).toBe('850 m');
    expect(formatDistance(0.004)).toBe('10 m');
    expect(formatDistance(2.4)).toBe('2.4 km');
    expect(formatDistance(9.94)).toBe('9.9 km');
    expect(formatDistance(12.6)).toBe('13 km');
  });

  it('returns an empty string when the distance is unknown', () => {
    expect(formatDistance(null)).toBe('');
    expect(formatDistance(undefined)).toBe('');
    expect(formatDistance(Number.NaN)).toBe('');
  });
});

describe('formatRelative', () => {
  const now = new Date('2026-12-23T10:00:00.000Z');

  it('describes minutes, hours and days in both directions', () => {
    expect(formatRelative(new Date(now.getTime() + 20_000), now)).toBe('just now');
    expect(formatRelative(new Date(now.getTime() + 30 * 60_000), now)).toBe('in 30 min');
    expect(formatRelative(new Date(now.getTime() - 30 * 60_000), now)).toBe('30 min ago');
    expect(formatRelative(new Date(now.getTime() + 60 * 60_000), now)).toBe('in 1 hr');
    expect(formatRelative(new Date(now.getTime() - 3 * 60 * 60_000), now)).toBe('3 hrs ago');
    expect(formatRelative(new Date(now.getTime() + 24 * 60 * 60_000), now)).toBe('in 1 day');
    expect(formatRelative(new Date(now.getTime() - 2 * 24 * 60 * 60_000), now)).toBe('2 days ago');
  });

  it('falls back to a calendar date after 30 days and handles bad input', () => {
    const result = formatRelative(new Date('2027-03-15T10:00:00.000Z'), now);
    expect(result).toMatch(/2027/);
    expect(formatRelative('not-a-date', now)).toBe('');
  });
});

describe('parseDishes', () => {
  it('splits on commas and newlines, trims and de-duplicates case-insensitively', () => {
    expect(parseDishes('Puri, Sabzi\nHalwa, puri ,, KHEER')).toEqual(['Puri', 'Sabzi', 'Halwa', 'KHEER']);
    expect(parseDishes('   ')).toEqual([]);
  });
});

describe('date helpers', () => {
  it('round-trips a local datetime input value', () => {
    const local = '2027-01-15T12:30';
    const iso = fromLocalDateTimeInput(local);
    expect(iso).toMatch(/^2027-01-15T/);
    expect(toLocalDateTimeInput(iso)).toBe(local);
  });

  it('formats invalid dates gracefully', () => {
    expect(formatDateTime('not-a-date')).toBe('Date to be announced');
  });

  it('knows whether a datetime is in the future', () => {
    expect(isFutureDateTime(new Date(Date.now() + 60 * 60_000).toISOString())).toBe(true);
    expect(isFutureDateTime(new Date(Date.now() - 60 * 60_000).toISOString())).toBe(false);
    expect(isFutureDateTime('nonsense')).toBe(false);
  });
});

describe('small helpers', () => {
  it('builds initials from the first and last name', () => {
    expect(initials('Asha Verma')).toBe('AV');
    expect(initials('madonna')).toBe('M');
    expect(initials('  ')).toBe('?');
  });

  it('formats file sizes and counts', () => {
    expect(fileSizeLabel(512)).toBe('512 B');
    expect(fileSizeLabel(2048)).toBe('2 KB');
    expect(fileSizeLabel(5 * 1024 * 1024)).toBe('5.0 MB');
    expect(formatCount(1234567)).toMatch(/12,34,567|1,234,567/);
  });

  it('merges Tailwind classes with tailwind-merge', () => {
    expect(cn('px-2 py-1', 'px-4', undefined, null)).toBe('py-1 px-4');
  });
});
