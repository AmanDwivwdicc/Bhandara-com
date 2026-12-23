import { env } from '../../config/env.js';
import { createCloudinaryDriver } from './cloudinary.driver.js';
import { createLocalDriver } from './local.driver.js';
import type { StorageDriver } from './types.js';

let cachedDriver: StorageDriver | null = null;

/**
 * Returns the active storage driver.
 * - Cloudinary when CLOUDINARY_* credentials are configured (always required in production).
 * - Local disk fallback in development/test so the app runs without external accounts.
 */
export function getStorage(): StorageDriver {
  if (cachedDriver) return cachedDriver;

  if (env.cloudinaryConfigured) {
    cachedDriver = createCloudinaryDriver({
      cloudName: env.cloudinary.cloudName as string,
      apiKey: env.cloudinary.apiKey as string,
      apiSecret: env.cloudinary.apiSecret as string,
    });
  } else {
    if (!env.isTest) {
      console.warn(
        '[storage] Cloudinary is not configured. Using the local disk driver (development only). Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET in backend/.env to upload to Cloudinary.',
      );
    }
    cachedDriver = createLocalDriver({
      uploadDir: env.uploadDir,
      publicBaseUrl: env.serverUrl,
    });
  }

  return cachedDriver;
}

export function resetStorageForTests(): void {
  cachedDriver = null;
}

export * from './types.js';
