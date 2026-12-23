import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Always use the MongoDB binary cached inside backend/node_modules, regardless of the
// directory the test command was started from (so tests don't re-download it).
if (!process.env.MONGOMS_DOWNLOAD_DIR) {
  const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  process.env.MONGOMS_DOWNLOAD_DIR = path.join(backendRoot, 'node_modules', '.cache', 'mongodb-memory-server');
}

// Runs before test files import the app, so env.ts validates against test values.
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'bhandara-test-secret-key-0123456789abcdef';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/bhandara-test-placeholder';
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.SERVER_URL = 'http://localhost:5000';
process.env.BCRYPT_ROUNDS = '4';
process.env.AUTH_RATE_LIMIT_MAX = '100000';
process.env.GENERAL_RATE_LIMIT_MAX = '100000';
process.env.REPORT_RATE_LIMIT_MAX = '100000';
process.env.EVENT_CREATE_RATE_LIMIT_MAX = '100000';
process.env.UPLOAD_DIR = path.join(os.tmpdir(), `bhandara-test-uploads-${process.pid}`);
// Make sure tests never accidentally use real Cloudinary credentials from a local .env file.
process.env.CLOUDINARY_CLOUD_NAME = '';
process.env.CLOUDINARY_API_KEY = '';
process.env.CLOUDINARY_API_SECRET = '';
