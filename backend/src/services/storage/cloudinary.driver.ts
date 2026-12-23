import { v2 as cloudinarySdk, type UploadApiResponse } from 'cloudinary';
import { AppError } from '../../utils/AppError.js';
import type { StorageDriver, StoreFileInput, StoredFile, StoredFileRef } from './types.js';

export interface CloudinaryConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

type UploadStreamCallback = (error: Error | undefined, result: UploadApiResponse | undefined) => void;

/** Minimal surface of the Cloudinary SDK we use. Makes the driver easy to unit test with a fake. */
export interface CloudinaryLike {
  config(options: Record<string, unknown>): unknown;
  uploader: {
    upload_stream(options: Record<string, unknown>, callback: UploadStreamCallback): { end(buffer: Buffer): void };
    destroy(publicId: string, options?: Record<string, unknown>): Promise<unknown>;
  };
}

/**
 * Cloudinary can force a browser download by adding the `fl_attachment` flag
 * right after `/upload/` in the delivery URL. Works for images and raw (PDF) files.
 */
export function buildAttachmentUrl(secureUrl: string): string {
  return secureUrl.includes('/upload/') ? secureUrl.replace('/upload/', '/upload/fl_attachment/') : secureUrl;
}

export function createCloudinaryDriver(config: CloudinaryConfig, client?: CloudinaryLike): StorageDriver {
  const sdk: CloudinaryLike = client ?? (cloudinarySdk as unknown as CloudinaryLike);
  sdk.config({
    cloud_name: config.cloudName,
    api_key: config.apiKey,
    api_secret: config.apiSecret,
    secure: true,
  });

  return {
    provider: 'cloudinary',

    async upload(input: StoreFileInput): Promise<StoredFile> {
      const folder = input.kind === 'evidence' ? 'bhandara/events/evidence' : 'bhandara/events/invitations';
      const options: Record<string, unknown> = {
        folder,
        resource_type: input.resourceType,
      };

      if (input.resourceType === 'image') {
        // Keep photos sharp but reasonably sized. Evidence photos are never edited or cropped.
        options.transformation = [{ width: 1600, crop: 'limit', quality: 'auto' }];
      }

      let result: UploadApiResponse;
      try {
        result = await new Promise<UploadApiResponse>((resolve, reject) => {
          const stream = sdk.uploader.upload_stream(options, (error, response) => {
            if (error || !response) {
              reject(error ?? new Error('Cloudinary returned an empty response'));
              return;
            }
            resolve(response);
          });
          stream.end(input.buffer);
        });
      } catch (error) {
        console.error('[storage] Cloudinary upload failed:', error);
        throw new AppError(502, 'FILE_STORAGE_FAILED', 'We could not store your file right now. Please try again.');
      }

      return {
        url: result.secure_url,
        downloadUrl: buildAttachmentUrl(result.secure_url),
        publicId: result.public_id,
        provider: 'cloudinary',
        resourceType: input.resourceType,
        bytes: result.bytes ?? input.buffer.length,
      };
    },

    async destroy(file: StoredFileRef): Promise<void> {
      if (!file.publicId) return;
      try {
        await sdk.uploader.destroy(file.publicId, {
          resource_type: file.resourceType === 'raw' ? 'raw' : 'image',
          invalidate: true,
        });
      } catch (error) {
        // Deleting an old asset is best-effort; the database update already succeeded.
        console.warn('[storage] Failed to delete Cloudinary asset:', file.publicId, error);
      }
    },
  };
}
