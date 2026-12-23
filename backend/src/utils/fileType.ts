import { env } from '../config/env.js';
import { AppError } from './AppError.js';

export const EVIDENCE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const INVITATION_MIME_TYPES = ['image/jpeg', 'image/png', 'application/pdf'] as const;

export type UploadKind = 'evidence' | 'invitation';

export interface DetectedFileType {
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf';
  extension: 'jpg' | 'png' | 'webp' | 'pdf';
  resourceType: 'image' | 'raw';
}

export function normalizeMimeType(mimeType: string): string {
  const normalized = mimeType.toLowerCase().split(';')[0]?.trim() ?? '';
  return normalized === 'image/jpg' || normalized === 'image/pjpeg' ? 'image/jpeg' : normalized;
}

/** Checks the real file signature ("magic bytes") instead of trusting the client's MIME type. */
export function detectFileType(buffer: Buffer): DetectedFileType | null {
  if (!Buffer.isBuffer(buffer) || buffer.length < 5) {
    return null;
  }

  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mimeType: 'image/jpeg', extension: 'jpg', resourceType: 'image' };
  }

  const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(pngSignature)) {
    return { mimeType: 'image/png', extension: 'png', resourceType: 'image' };
  }

  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mimeType: 'image/webp', extension: 'webp', resourceType: 'image' };
  }

  if (buffer.subarray(0, 5).toString('ascii') === '%PDF-') {
    return { mimeType: 'application/pdf', extension: 'pdf', resourceType: 'raw' };
  }

  return null;
}

export function getAllowedMimeTypes(kind: UploadKind): readonly string[] {
  return kind === 'evidence' ? EVIDENCE_MIME_TYPES : INVITATION_MIME_TYPES;
}

export function getMaxFileSizeBytes(kind: UploadKind): number {
  const mb = kind === 'evidence' ? env.MAX_EVIDENCE_PHOTO_MB : env.MAX_INVITATION_MB;
  return Math.floor(mb * 1024 * 1024);
}

export function getMaxFileSizeMb(kind: UploadKind): number {
  return kind === 'evidence' ? env.MAX_EVIDENCE_PHOTO_MB : env.MAX_INVITATION_MB;
}

/**
 * Validates an uploaded file's declared MIME type, its real signature and its size.
 * Throws AppError with a helpful message when anything is off.
 */
export function validateUploadedFile(file: Express.Multer.File, kind: UploadKind): DetectedFileType {
  const label = kind === 'evidence' ? 'Evidence photo' : 'Invitation card';
  const allowed = getAllowedMimeTypes(kind);
  const maxBytes = getMaxFileSizeBytes(kind);
  const maxMb = getMaxFileSizeMb(kind);

  if (!file.buffer || file.buffer.length === 0) {
    throw AppError.badRequest(`${label} is empty. Please choose the file again.`, 'EMPTY_FILE');
  }

  if (file.size > maxBytes) {
    throw AppError.payloadTooLarge(`${label} must be ${maxMb} MB or smaller.`);
  }

  const declared = normalizeMimeType(file.mimetype);
  if (!allowed.includes(declared)) {
    throw AppError.unsupportedMediaType(
      kind === 'evidence'
        ? 'Evidence photos must be JPG, PNG or WebP images.'
        : 'Invitation cards must be JPG, PNG or PDF files.',
    );
  }

  const detected = detectFileType(file.buffer);
  if (!detected) {
    throw AppError.unsupportedMediaType(`${label} does not look like a valid image or PDF file.`, 'INVALID_FILE_CONTENT');
  }

  if (!allowed.includes(detected.mimeType)) {
    throw AppError.unsupportedMediaType(
      kind === 'evidence'
        ? 'Evidence photos must be JPG, PNG or WebP images.'
        : 'Invitation cards must be JPG, PNG or PDF files.',
    );
  }

  // The bytes must match what the browser claimed. This stops disguised executables/scripts.
  if (declared !== detected.mimeType) {
    throw AppError.unsupportedMediaType(
      `The file content does not match its declared type (${declared}).`,
      'FILE_TYPE_MISMATCH',
    );
  }

  return detected;
}
