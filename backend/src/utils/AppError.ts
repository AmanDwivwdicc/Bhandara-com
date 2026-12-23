/** Error with an HTTP status, a stable machine-readable code and optional details. */
export class AppError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }

  static badRequest(message: string, code = 'BAD_REQUEST', details?: unknown): AppError {
    return new AppError(400, code, message, details);
  }

  static unauthorized(message = 'Please log in to continue.', code = 'UNAUTHENTICATED'): AppError {
    return new AppError(401, code, message);
  }

  static forbidden(message = 'You do not have permission to do that.', code = 'FORBIDDEN'): AppError {
    return new AppError(403, code, message);
  }

  static notFound(message = 'The requested resource was not found.', code = 'NOT_FOUND'): AppError {
    return new AppError(404, code, message);
  }

  static conflict(message: string, code = 'CONFLICT', details?: unknown): AppError {
    return new AppError(409, code, message, details);
  }

  static payloadTooLarge(message: string, code = 'FILE_TOO_LARGE'): AppError {
    return new AppError(413, code, message);
  }

  static unsupportedMediaType(message: string, code = 'UNSUPPORTED_FILE_TYPE'): AppError {
    return new AppError(415, code, message);
  }

  static tooManyRequests(message = 'Too many requests. Please slow down and try again later.', code = 'RATE_LIMITED'): AppError {
    return new AppError(429, code, message);
  }
}
