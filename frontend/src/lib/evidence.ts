export interface PickedEvidence {
  file: File;
  /** Object URL for previewing the newly captured photo. */
  previewUrl: string;
  /** Primary evidence is camera-only; UPLOAD exists only on legacy stored photos. */
  source: 'CAMERA';
  /** Device-reported capture timestamp (ISO). Untrusted metadata, never proof of capture. */
  capturedAt: string;
}

export interface PickedInvitation {
  file: File;
  previewUrl: string;
  isPdf: boolean;
}

export function createPickedEvidence(file: File, capturedAt: string): PickedEvidence {
  return {
    file,
    previewUrl: URL.createObjectURL(file),
    source: 'CAMERA',
    capturedAt,
  };
}

export function createPickedInvitation(file: File): PickedInvitation {
  const isPdf =
    file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  return { file, previewUrl: URL.createObjectURL(file), isPdf };
}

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
