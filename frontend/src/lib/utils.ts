import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat('en-IN', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});

const DATE_FORMATTER = new Intl.DateTimeFormat('en-IN', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

const SHORT_DATE_TIME_FORMATTER = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});

const TIME_FORMATTER = new Intl.DateTimeFormat('en-IN', {
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});

function toDate(value: string | Date): Date | null {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** "Sat, 27 Dec 2026, 12:30 pm" */
export function formatDateTime(value: string | Date): string {
  const date = toDate(value);
  return date ? DATE_TIME_FORMATTER.format(date) : 'Date to be announced';
}

/** "Sat, 27 Dec 2026" */
export function formatDate(value: string | Date): string {
  const date = toDate(value);
  return date ? DATE_FORMATTER.format(date) : '—';
}

/** "27 Dec, 12:30 pm" */
export function formatShortDateTime(value: string | Date): string {
  const date = toDate(value);
  return date ? SHORT_DATE_TIME_FORMATTER.format(date) : '—';
}

export function formatTime(value: string | Date): string {
  const date = toDate(value);
  return date ? TIME_FORMATTER.format(date) : '—';
}

/** Human-friendly "in 2 days" / "in 5 hours" / "happening now" / "3 days ago". */
export function formatRelative(value: string | Date, now: Date = new Date()): string {
  const date = toDate(value);
  if (!date) return '';
  const diffMs = date.getTime() - now.getTime();
  const absMinutes = Math.round(Math.abs(diffMs) / 60_000);

  if (absMinutes < 1) return 'just now';
  if (absMinutes < 60) {
    const mins = absMinutes;
    return diffMs > 0 ? `in ${mins} min` : `${mins} min ago`;
  }
  const absHours = Math.round(absMinutes / 60);
  if (absHours < 24) {
    return diffMs > 0 ? `in ${absHours} hr${absHours === 1 ? '' : 's'}` : `${absHours} hr${absHours === 1 ? '' : 's'} ago`;
  }
  const absDays = Math.round(absHours / 24);
  if (absDays < 30) {
    return diffMs > 0 ? `in ${absDays} day${absDays === 1 ? '' : 's'}` : `${absDays} day${absDays === 1 ? '' : 's'} ago`;
  }
  return formatDate(date);
}

/** Distance in km → "850 m" or "2.4 km". */
export function formatDistance(km: number | null | undefined): string {
  if (km === null || km === undefined || Number.isNaN(km)) return '';
  if (km < 1) return `${Math.max(10, Math.round((km * 1000) / 10) * 10)} m`;
  if (km < 10) return `${km.toFixed(1)} km`;
  return `${Math.round(km)} km`;
}

export function formatCount(value: number): string {
  return new Intl.NumberFormat('en-IN').format(value);
}

/** ISO string → value usable by <input type="datetime-local"> in the visitor's local timezone. */
export function toLocalDateTimeInput(value: string | Date): string {
  const date = toDate(value);
  if (!date) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Value from <input type="datetime-local"> (local time) → ISO UTC string. */
export function fromLocalDateTimeInput(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString();
}

/** Default event date for new forms: tomorrow at 12:00 local time, formatted for datetime-local. */
export function defaultEventDateTime(now: Date = new Date()): string {
  const date = new Date(now);
  date.setDate(date.getDate() + 1);
  date.setHours(12, 0, 0, 0);
  return toLocalDateTimeInput(date);
}

export function isFutureDateTime(value: string): boolean {
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date.getTime() > Date.now();
}

export function fileSizeLabel(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  return `${parts[0]![0] ?? ''}${parts.length > 1 ? (parts[parts.length - 1]![0] ?? '') : ''}`.toUpperCase();
}

/** Split a comma / newline separated dish string into a clean unique list. */
export function parseDishes(value: string): string[] {
  const seen = new Set<string>();
  const dishes: string[] = [];
  for (const raw of value.split(/[,\n]/)) {
    const dish = raw.trim();
    if (!dish) continue;
    const key = dish.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    dishes.push(dish);
  }
  return dishes;
}
