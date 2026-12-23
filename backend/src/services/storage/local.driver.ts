import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { StorageDriver, StoreFileInput, StoredFile, StoredFileRef } from './types.js';

export interface LocalDriverOptions {
  /** Directory that will contain an `events/` sub-folder (served at /uploads). */
  uploadDir: string;
  /** Public origin of the API, e.g. http://localhost:5000 */
  publicBaseUrl: string;
}

/**
 * Development-only fallback used when Cloudinary credentials are not configured.
 * Files go to backend/uploads/events and are served from /uploads/events/<name>.
 * The production environment refuses to start without Cloudinary credentials.
 */
export function createLocalDriver(options: LocalDriverOptions): StorageDriver {
  const eventsDir = path.join(options.uploadDir, 'events');
  const baseUrl = `${options.publicBaseUrl.replace(/\/$/, '')}/uploads/events`;

  return {
    provider: 'local',

    async upload(input: StoreFileInput): Promise<StoredFile> {
      await fs.mkdir(eventsDir, { recursive: true });
      const filename = `${input.kind}-${randomUUID()}.${input.extension}`;
      await fs.writeFile(path.join(eventsDir, filename), input.buffer);
      const url = `${baseUrl}/${filename}`;
      return {
        url,
        downloadUrl: url,
        publicId: filename,
        provider: 'local',
        resourceType: input.resourceType,
        bytes: input.buffer.length,
      };
    },

    async destroy(file: StoredFileRef): Promise<void> {
      if (!file.publicId || file.provider === 'cloudinary') return;
      // basename() prevents path traversal if a bad publicId ever reached this point.
      const target = path.join(eventsDir, path.basename(file.publicId));
      try {
        await fs.unlink(target);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
          console.warn('[storage] Failed to delete local upload:', file.publicId, error);
        }
      }
    },
  };
}
