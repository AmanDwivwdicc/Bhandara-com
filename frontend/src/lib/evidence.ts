import type { EvidenceSource } from '@/types/api';

export interface PickedEvidence {
  file: File;
  /** Object URL for previewing the newly chosen file. */
  previewUrl: string;
  source: EvidenceSource;
  /** Only set for camera captures (ISO timestamp). Always null for device uploads. */
  capturedAt: string | null;
}

export interface PickedInvitation {
  file: File;
  previewUrl: string;
  isPdf: boolean;
}

export function createPickedEvidence(file: File, source: EvidenceSource, capturedAt: string | null): PickedEvidence {
  return {
    file,
    previewUrl: URL.createObjectURL(file),
    source,
    capturedAt: source === 'CAMERA' ? capturedAt : null,
  };
}

export function createPickedInvitation(file: File): PickedInvitation {
  const isPdf =
    file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  return { file, previewUrl: URL.createObjectURL(file), isPdf };
}

export const EVIDENCE_ACCEPT = 'image/jpeg,image/png,image/webp';
export const INVITATION_ACCEPT = 'image/jpeg,image/png,application/pdf,.jpg,.jpeg,.png,.pdf';

export function detectInvitationKind(file: File): 'pdf' | 'image' | 'unknown' {
  const name = file.name.toLowerCase();
  if (file.type === 'application/pdf' || name.endsWith('.pdf')) return 'pdf';
  if (
    file.type === 'image/jpeg' ||
    file.type === 'image/png' ||
    name.endsWith('.jpg') ||
    name.endsWith('.jpeg') ||
    name.endsWith('.png')
  ) {
    return 'image';
  }
  return 'unknown';
}

export function detectEvidenceKind(file: File): 'image' | 'unknown' {
  const name = file.name.toLowerCase();
  if (
    file.type === 'image/jpeg' ||
    file.type === 'image/png' ||
    file.type === 'image/webp' ||
    name.endsWith('.jpg') ||
    name.endsWith('.jpeg') ||
    name.endsWith('.png') ||
    name.endsWith('.webp')
  ) {
    return 'image';
  }
  return 'unknown';
}
