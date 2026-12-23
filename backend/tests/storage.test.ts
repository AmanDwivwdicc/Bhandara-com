import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { env } from '../src/config/env.js';
import {
  buildAttachmentUrl,
  createCloudinaryDriver,
  type CloudinaryLike,
} from '../src/services/storage/cloudinary.driver.js';
import { createLocalDriver } from '../src/services/storage/local.driver.js';
import { AppError } from '../src/utils/AppError.js';
import {
  detectFileType,
  validateUploadedFile,
} from '../src/utils/fileType.js';
import { jpegBuffer, pdfBuffer, pngBuffer } from './helpers.js';

function fakeCloudinary(options: { failUpload?: boolean } = {}) {
  const calls = {
    config: [] as Array<Record<string, unknown>>,
    uploads: [] as Array<{ options: Record<string, unknown>; buffer: Buffer }>,
    destroys: [] as Array<{ publicId: string; options?: Record<string, unknown> }>,
  };

  const client: CloudinaryLike = {
    config(opts) {
      calls.config.push(opts);
      return opts;
    },
    uploader: {
      upload_stream(uploadOptions, callback) {
        return {
          end(buffer: Buffer) {
            calls.uploads.push({ options: uploadOptions, buffer });
            if (options.failUpload) {
              callback(new Error('simulated network failure'), undefined);
              return;
            }
            const isRaw = uploadOptions.resource_type === 'raw';
            const resourceType = isRaw ? 'raw' : 'image';
            const extension = isRaw ? 'pdf' : 'png';
            const folder = String(uploadOptions.folder);
            callback(undefined, {
              secure_url: `https://res.cloudinary.com/demo/${resourceType}/upload/v1700000000/${folder}/file.${extension}`,
              public_id: `${folder}/file`,
              bytes: buffer.length,
            } as never);
          },
        };
      },
      async destroy(publicId, destroyOptions) {
        calls.destroys.push({ publicId, options: destroyOptions });
        return { result: 'ok' };
      },
    },
  };

  return { client, calls };
}

const tempDirs: string[] = [];

async function makeTempDir(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bhandara-storage-test-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all(tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

describe('File signature detection and validation', () => {
  it('detects supported file types from their magic bytes', () => {
    expect(detectFileType(pngBuffer())).toEqual({ mimeType: 'image/png', extension: 'png', resourceType: 'image' });
    expect(detectFileType(jpegBuffer())).toEqual({ mimeType: 'image/jpeg', extension: 'jpg', resourceType: 'image' });
    expect(detectFileType(pdfBuffer())).toEqual({ mimeType: 'application/pdf', extension: 'pdf', resourceType: 'raw' });

    const webp = Buffer.concat([Buffer.from('RIFF'), Buffer.from([0x24, 0, 0, 0]), Buffer.from('WEBP'), Buffer.from('VP8 ')]);
    expect(detectFileType(webp)).toEqual({ mimeType: 'image/webp', extension: 'webp', resourceType: 'image' });

    expect(detectFileType(Buffer.from('GIF89a-not-allowed'))).toBeNull();
    expect(detectFileType(Buffer.from('tiny'))).toBeNull();
  });

  it('accepts valid uploads and rejects wrong types, disguised files, empty files and oversize files', () => {
    const file = (buffer: Buffer, mimetype: string, size = buffer.length) =>
      ({ buffer, mimetype, size, originalname: 'upload', fieldname: 'evidencePhoto' }) as unknown as Express.Multer.File;

    expect(validateUploadedFile(file(pngBuffer(), 'image/png'), 'evidence').mimeType).toBe('image/png');
    expect(validateUploadedFile(file(jpegBuffer(), 'image/jpg'), 'evidence').mimeType).toBe('image/jpeg');
    expect(validateUploadedFile(file(pdfBuffer(), 'application/pdf'), 'invitation').mimeType).toBe('application/pdf');

    expect(() => validateUploadedFile(file(Buffer.alloc(0), 'image/png', 0), 'evidence')).toThrowError(
      expect.objectContaining({ code: 'EMPTY_FILE', statusCode: 400 }),
    );
    expect(() => validateUploadedFile(file(pdfBuffer(), 'application/pdf'), 'evidence')).toThrowError(
      expect.objectContaining({ code: 'UNSUPPORTED_FILE_TYPE', statusCode: 415 }),
    );
    expect(() => validateUploadedFile(file(Buffer.from('plain text pretending'), 'image/png'), 'evidence')).toThrowError(
      expect.objectContaining({ code: 'INVALID_FILE_CONTENT', statusCode: 415 }),
    );
    expect(() => validateUploadedFile(file(pdfBuffer(), 'image/jpeg'), 'invitation')).toThrowError(
      expect.objectContaining({ code: 'FILE_TYPE_MISMATCH', statusCode: 415 }),
    );

    const oversize = env.MAX_EVIDENCE_PHOTO_MB * 1024 * 1024 + 1;
    expect(() => validateUploadedFile(file(pngBuffer(), 'image/png', oversize), 'evidence')).toThrowError(
      expect.objectContaining({ code: 'FILE_TOO_LARGE', statusCode: 413 }),
    );
  });
});

describe('Cloudinary storage driver', () => {
  it('builds forced-download URLs with the fl_attachment flag', () => {
    expect(buildAttachmentUrl('https://res.cloudinary.com/demo/image/upload/v1/folder/a.jpg')).toBe(
      'https://res.cloudinary.com/demo/image/upload/fl_attachment/v1/folder/a.jpg',
    );
    expect(buildAttachmentUrl('https://res.cloudinary.com/demo/raw/upload/v1/folder/a.pdf')).toBe(
      'https://res.cloudinary.com/demo/raw/upload/fl_attachment/v1/folder/a.pdf',
    );
    expect(buildAttachmentUrl('https://example.com/no-flag')).toBe('https://example.com/no-flag');
  });

  it('uploads evidence photos as images into the evidence folder with size-limiting transformation', async () => {
    const { client, calls } = fakeCloudinary();
    const driver = createCloudinaryDriver({ cloudName: 'demo', apiKey: 'key', apiSecret: 'secret' }, client);

    expect(driver.provider).toBe('cloudinary');
    expect(calls.config[0]).toMatchObject({ cloud_name: 'demo', api_key: 'key', api_secret: 'secret', secure: true });

    const stored = await driver.upload({
      buffer: pngBuffer(),
      mimeType: 'image/png',
      extension: 'png',
      resourceType: 'image',
      kind: 'evidence',
      originalName: 'capture.png',
    });

    expect(calls.uploads[0]?.options).toMatchObject({
      folder: 'bhandara/events/evidence',
      resource_type: 'image',
    });
    expect(calls.uploads[0]?.options.transformation).toEqual([{ width: 1600, crop: 'limit', quality: 'auto' }]);
    expect(stored).toMatchObject({
      provider: 'cloudinary',
      resourceType: 'image',
      publicId: 'bhandara/events/evidence/file',
      url: 'https://res.cloudinary.com/demo/image/upload/v1700000000/bhandara/events/evidence/file.png',
      downloadUrl: 'https://res.cloudinary.com/demo/image/upload/fl_attachment/v1700000000/bhandara/events/evidence/file.png',
    });
  });

  it('uploads PDF invitation cards as raw files into the invitations folder', async () => {
    const { client, calls } = fakeCloudinary();
    const driver = createCloudinaryDriver({ cloudName: 'demo', apiKey: 'key', apiSecret: 'secret' }, client);

    const stored = await driver.upload({
      buffer: pdfBuffer(),
      mimeType: 'application/pdf',
      extension: 'pdf',
      resourceType: 'raw',
      kind: 'invitation',
      originalName: 'invite.pdf',
    });

    expect(calls.uploads[0]?.options).toMatchObject({ folder: 'bhandara/events/invitations', resource_type: 'raw' });
    expect(calls.uploads[0]?.options.transformation).toBeUndefined();
    expect(stored.downloadUrl).toContain('/raw/upload/fl_attachment/');
    expect(stored.resourceType).toBe('raw');
  });

  it('deletes assets with the correct resource type and ignores empty references', async () => {
    const { client, calls } = fakeCloudinary();
    const driver = createCloudinaryDriver({ cloudName: 'demo', apiKey: 'key', apiSecret: 'secret' }, client);

    await driver.destroy({ publicId: 'bhandara/events/evidence/file', resourceType: 'image' });
    await driver.destroy({ publicId: 'bhandara/events/invitations/file', resourceType: 'raw' });
    await driver.destroy({ publicId: null });

    expect(calls.destroys).toHaveLength(2);
    expect(calls.destroys[0]).toEqual({
      publicId: 'bhandara/events/evidence/file',
      options: { resource_type: 'image', invalidate: true },
    });
    expect(calls.destroys[1]).toEqual({
      publicId: 'bhandara/events/invitations/file',
      options: { resource_type: 'raw', invalidate: true },
    });
  });

  it('wraps Cloudinary failures in a retryable 502 AppError', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { client } = fakeCloudinary({ failUpload: true });
    const driver = createCloudinaryDriver({ cloudName: 'demo', apiKey: 'key', apiSecret: 'secret' }, client);

    await expect(
      driver.upload({
        buffer: pngBuffer(),
        mimeType: 'image/png',
        extension: 'png',
        resourceType: 'image',
        kind: 'evidence',
      }),
    ).rejects.toSatisfy((error: unknown) => error instanceof AppError && error.statusCode === 502 && error.code === 'FILE_STORAGE_FAILED');
  });
});

describe('Local development storage driver', () => {
  it('writes uploads to disk, returns public URLs and removes files safely', async () => {
    const uploadDir = await makeTempDir();
    const driver = createLocalDriver({ uploadDir, publicBaseUrl: 'http://localhost:5000/' });

    const stored = await driver.upload({
      buffer: pngBuffer(),
      mimeType: 'image/png',
      extension: 'png',
      resourceType: 'image',
      kind: 'evidence',
      originalName: 'photo.png',
    });

    expect(driver.provider).toBe('local');
    expect(stored.provider).toBe('local');
    expect(stored.url).toMatch(/^http:\/\/localhost:5000\/uploads\/events\/evidence-[0-9a-f-]+\.png$/);
    expect(stored.downloadUrl).toBe(stored.url);

    const filePath = path.join(uploadDir, 'events', stored.publicId);
    await expect(fs.readFile(filePath)).resolves.toEqual(pngBuffer());

    await driver.destroy({ publicId: stored.publicId, provider: 'local' });
    await expect(fs.stat(filePath)).rejects.toMatchObject({ code: 'ENOENT' });

    // Deleting again (or a path traversal attempt) never throws or escapes the upload folder.
    await driver.destroy({ publicId: stored.publicId, provider: 'local' });
    await driver.destroy({ publicId: '../../etc/passwd', provider: 'local' });
    await driver.destroy({ publicId: 'cloud-asset', provider: 'cloudinary' });
  });
});
