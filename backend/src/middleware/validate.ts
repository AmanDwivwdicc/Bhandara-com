import type { RequestHandler, Response } from 'express';

interface SchemaLike {
  parse(input: unknown): unknown;
}

export interface ValidationSchemas {
  params?: SchemaLike;
  query?: SchemaLike;
  body?: SchemaLike;
}

/**
 * Parses request parts with Zod and stores the clean results in res.locals.
 * (req.query is a getter in Express 5, so validated query lives on res.locals.)
 */
export function validate(schemas: ValidationSchemas): RequestHandler {
  return (req, res, next) => {
    try {
      if (schemas.params) {
        req.params = schemas.params.parse(req.params) as typeof req.params;
      }
      if (schemas.query) {
        res.locals.query = schemas.query.parse(req.query);
      }
      if (schemas.body) {
        res.locals.body = schemas.body.parse(req.body);
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}

export function validatedQuery<T>(res: Response): T {
  return res.locals.query as T;
}

export function validatedBody<T>(res: Response): T {
  return res.locals.body as T;
}
