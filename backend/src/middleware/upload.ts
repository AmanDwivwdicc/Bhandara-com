import type { Request } from 'express';
import multer from 'multer';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';
import { getAllowedMimeTypes, normalizeMimeType, type UploadKind } from '../utils/fileType.js';

const maxUploadBytes = Math.ceil(Math.max(env.MAX_EVIDENCE_PHOTO_MB, env.MAX_INVITATION_MB) * 1024 * 1024);

/**
 * Multer keeps files in memory only long enough for validation + upload to the
 * storage driver (Cloudinary in production, local disk in development).
 * Nothing is ever written to MongoDB as a binary.
 */
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: maxUploadBytes,
    files: 2,
    fields: 25,
    fieldSize: 64 * 1024,
    parts: 30,
  },
  fileFilter: (_req, file, cb) => {
    if (file.fieldname !== 'evidencePhoto' && file.fieldname !== 'invitationCard') {
      cb(AppError.badRequest(`Unexpected file field "${file.fieldname}".`, 'UNEXPECTED_FILE'));
      return;
    }

    const kind: UploadKind = file.fieldname === 'evidencePhoto' ? 'evidence' : 'invitation';
    const allowed = getAllowedMimeTypes(kind);
    if (!allowed.includes(normalizeMimeType(file.mimetype))) {
      cb(
        AppError.unsupportedMediaType(
          kind === 'evidence'
            ? 'Evidence photos must be JPG, PNG or WebP images.'
            : 'Invitation cards must be JPG, PNG or PDF files.',
        ),
      );
      return;
    }

    cb(null, true);
  },
});

export const eventUpload = upload.fields([
  { name: 'evidencePhoto', maxCount: 1 },
  { name: 'invitationCard', maxCount: 1 },
]);

export type UploadFieldName = 'evidencePhoto' | 'invitationCard';

export function getUploadedFile(req: Request, field: UploadFieldName): Express.Multer.File | undefined {
  const files = req.files;
  if (!files || Array.isArray(files)) return undefined;
  return files[field]?.[0];
}
