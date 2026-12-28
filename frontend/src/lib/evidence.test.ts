import { describe, expect, it } from 'vitest';
import {
  INVITATION_ACCEPT,
  createPickedEvidence,
  createPickedInvitation,
  detectInvitationKind,
} from '@/lib/evidence';

describe('evidence helpers', () => {
  it('creates camera-only picked evidence with a device-reported capture timestamp', () => {
    const file = new File(['fake-jpeg'], 'camera-capture-1.jpg', { type: 'image/jpeg' });
    const capturedAt = '2026-12-26T10:15:00.000Z';
    const picked = createPickedEvidence(file, capturedAt);

    expect(picked.file).toBe(file);
    expect(picked.source).toBe('CAMERA');
    expect(picked.capturedAt).toBe(capturedAt);
    expect(picked.previewUrl).toMatch(/^blob:/);
  });

  it('keeps invitation card helpers available for PDFs and images', () => {
    const pdf = new File(['%PDF-1.4'], 'invite.pdf', { type: 'application/pdf' });
    const image = new File(['png'], 'invite.png', { type: 'image/png' });
    const text = new File(['hello'], 'note.txt', { type: 'text/plain' });

    expect(createPickedInvitation(pdf).isPdf).toBe(true);
    expect(createPickedInvitation(image).isPdf).toBe(false);
    expect(detectInvitationKind(pdf)).toBe('pdf');
    expect(detectInvitationKind(image)).toBe('image');
    expect(detectInvitationKind(text)).toBe('unknown');
    expect(INVITATION_ACCEPT).toContain('application/pdf');
  });
});
