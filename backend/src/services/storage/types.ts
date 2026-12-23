export type StorageProviderName = 'cloudinary' | 'local';
export type StorageKind = 'evidence' | 'invitation';

export interface StoreFileInput {
  buffer: Buffer;
  mimeType: string;
  extension: string;
  resourceType: 'image' | 'raw';
  kind: StorageKind;
  originalName?: string;
}

export interface StoredFile {
  url: string;
  downloadUrl: string;
  publicId: string;
  provider: StorageProviderName;
  resourceType: 'image' | 'raw';
  bytes: number;
}

export interface StoredFileRef {
  publicId?: string | null;
  provider?: string | null;
  resourceType?: string | null;
}

/** A storage driver saves uploads somewhere outside MongoDB and can delete them again. */
export interface StorageDriver {
  readonly provider: StorageProviderName;
  upload(input: StoreFileInput): Promise<StoredFile>;
  destroy(file: StoredFileRef): Promise<void>;
}
