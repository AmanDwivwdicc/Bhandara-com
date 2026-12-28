import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/error.js';
import { generalApiLimiter } from './middleware/rateLimit.js';
import { apiRouter } from './routes/index.js';
import { AppError } from './utils/AppError.js';

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * CSRF defence for cookie-based auth: every state-changing API request must carry
 * `X-Requested-With: bhandara-web`. Browsers cannot attach custom headers to a
 * cross-site request without a CORS preflight, and our CORS allowlist rejects other origins.
 */
function csrfHeaderGuard(req: Request, _res: Response, next: NextFunction): void {
  if (!STATE_CHANGING_METHODS.has(req.method)) {
    next();
    return;
  }
  if (req.get('x-requested-with') !== 'bhandara-web') {
    next(new AppError(403, 'CSRF_HEADER_MISSING', 'Missing required X-Requested-With header.'));
    return;
  }
  next();
}

export function createApp(): Express {
  const app = express();

  app.set('trust proxy', env.TRUST_PROXY);
  app.disable('x-powered-by');

  // crossOriginResourcePolicy must allow the frontend origin to display uploaded images.
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));

  app.use(
    cors({
      origin: (origin, callback) => {
        // No Origin header = curl / same-origin / server-to-server requests.
        if (!origin || env.clientOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new AppError(403, 'CORS_ORIGIN_DENIED', 'This origin is not allowed to access the API.'));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'X-Requested-With'],
      maxAge: 600,
    }),
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  // Local uploads folder (used only by the development storage driver; production uses Cloudinary).
  app.use(
    '/uploads',
    express.static(env.uploadDir, {
      index: false,
      dotfiles: 'deny',
      fallthrough: true,
      maxAge: '1h',
    }),
  );

  app.use('/api', generalApiLimiter, csrfHeaderGuard, apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
