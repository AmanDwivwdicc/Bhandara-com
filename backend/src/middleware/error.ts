import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import multer from 'multer';
import { ZodError } from 'zod';
import { AppError } from '../utils/AppError.js';

interface ErrorDetail {
  field?: string;
  message: string;
}

function sendError(res: Response, status: number, code: string, message: string, details?: unknown): void {
  res.status(status).json({
    success: false,
    error: {
      code,
      message,
      ...(details !== undefined ? { details } : {}),
    },
  });
}

export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(new AppError(404, 'ROUTE_NOT_FOUND', `Route ${req.method} ${req.originalUrl} was not found.`));
}

/** Central error handler: every failure leaves the API in the same JSON shape. */
export function errorHandler(err: unknown, _req: Request, res: Response, next: NextFunction): void {
  if (res.headersSent) {
    next(err);
    return;
  }

  if (err instanceof AppError) {
    sendError(res, err.statusCode, err.code, err.message, err.details);
    return;
  }

  if (err instanceof ZodError) {
    const details: ErrorDetail[] = err.issues.map((issue) => ({
      field: issue.path.map(String).join('.'),
      message: issue.message,
    }));
    sendError(res, 400, 'VALIDATION_ERROR', 'Please fix the highlighted fields and try again.', details);
    return;
  }

  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      sendError(res, 413, 'FILE_TOO_LARGE', 'The uploaded file is too large. Please choose a smaller file.');
      return;
    }
    const friendly =
      err.code === 'LIMIT_UNEXPECTED_FILE'
        ? 'Unexpected file upload field.'
        : err.code === 'LIMIT_FILE_COUNT'
          ? 'Too many files were uploaded.'
          : 'The upload could not be processed. Please try again.';
    sendError(res, 400, 'UPLOAD_ERROR', friendly);
    return;
  }

  if (err instanceof mongoose.Error.ValidationError) {
    const details: ErrorDetail[] = Object.values(err.errors).map((issue) => ({
      field: issue.path,
      message: issue.message,
    }));
    sendError(res, 400, 'VALIDATION_ERROR', 'Some of the submitted values are invalid.', details);
    return;
  }

  if (err instanceof mongoose.Error.CastError) {
    sendError(res, 400, 'INVALID_INPUT', 'One of the submitted values has an invalid format.');
    return;
  }

  // Mongo duplicate key error (e.g. two simultaneous upvotes from the same user).
  if (typeof err === 'object' && err !== null && 'code' in err && (err as { code?: unknown }).code === 11000) {
    sendError(res, 409, 'DUPLICATE_ENTRY', 'This record already exists.');
    return;
  }

  // Malformed JSON body or oversized JSON payload from express.json().
  if (typeof err === 'object' && err !== null && 'type' in err) {
    const type = (err as { type?: string }).type;
    if (type === 'entity.parse.failed') {
      sendError(res, 400, 'INVALID_JSON', 'Request body must be valid JSON.');
      return;
    }
    if (type === 'entity.too.large') {
      sendError(res, 413, 'PAYLOAD_TOO_LARGE', 'Request body is too large.');
      return;
    }
  }

  console.error('[error] Unhandled error:', err);
  sendError(res, 500, 'INTERNAL_ERROR', 'Something went wrong on our side. Please try again.');
}
