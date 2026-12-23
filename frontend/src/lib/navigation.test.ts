import { describe, expect, it } from 'vitest';
import { safeNextPath } from '@/lib/navigation';

describe('safeNextPath', () => {
  it('keeps same-site relative paths (including their query string)', () => {
    expect(safeNextPath('/events/abc123?tab=details')).toBe('/events/abc123?tab=details');
    expect(safeNextPath('/add')).toBe('/add');
    expect(safeNextPath(encodeURIComponent('/my-events?page=2'))).toBe('/my-events?page=2');
  });

  it('falls back for missing, external or protocol-relative targets', () => {
    expect(safeNextPath(null)).toBe('/explore');
    expect(safeNextPath('')).toBe('/explore');
    expect(safeNextPath('https://evil.example/phish')).toBe('/explore');
    expect(safeNextPath('//evil.example/phish')).toBe('/explore');
    expect(safeNextPath('/\\evil.example')).toBe('/explore');
    expect(safeNextPath(encodeURIComponent('//evil.example'))).toBe('/explore');
    expect(safeNextPath('javascript:alert(1)')).toBe('/explore');
    expect(safeNextPath('/explore\nLocation: https://evil.example')).toBe('/explore');
  });

  it('does not bounce back to the auth pages', () => {
    expect(safeNextPath('/login')).toBe('/explore');
    expect(safeNextPath('/register?next=/add')).toBe('/explore');
    expect(safeNextPath('/login', '/')).toBe('/');
  });
});
