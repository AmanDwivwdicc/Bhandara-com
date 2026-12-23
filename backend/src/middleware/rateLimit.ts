import { rateLimit, type RateLimitRequestHandler } from 'express-rate-limit';
import { env } from '../config/env.js';

export interface RateLimiterOptions {
  windowMs: number;
  limit: number;
  message: string;
  code?: string;
}

/** Builds a JSON rate limiter with the app's standard error envelope. */
export function createRateLimiter(options: RateLimiterOptions): RateLimitRequestHandler {
  return rateLimit({
    windowMs: options.windowMs,
    limit: options.limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({
        success: false,
        error: {
          code: options.code ?? 'RATE_LIMITED',
          message: options.message,
        },
      });
    },
  });
}

const windowMs = env.RATE_LIMIT_WINDOW_MINUTES * 60 * 1000;

export const generalApiLimiter = createRateLimiter({
  windowMs,
  limit: env.GENERAL_RATE_LIMIT_MAX,
  message: 'Too many requests. Please slow down and try again shortly.',
});

export const authLimiter = createRateLimiter({
  windowMs,
  limit: env.AUTH_RATE_LIMIT_MAX,
  message: 'Too many login or registration attempts. Please wait a few minutes and try again.',
  code: 'AUTH_RATE_LIMITED',
});

export const eventCreateLimiter = createRateLimiter({
  windowMs,
  limit: env.EVENT_CREATE_RATE_LIMIT_MAX,
  message: 'You are posting updates too quickly. Please wait a bit and try again.',
  code: 'EVENT_RATE_LIMITED',
});

export const reportLimiter = createRateLimiter({
  windowMs,
  limit: env.REPORT_RATE_LIMIT_MAX,
  message: 'You have sent too many reports. Please wait a while and try again.',
  code: 'REPORT_RATE_LIMITED',
});
