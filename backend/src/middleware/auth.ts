import type { NextFunction, Request, Response } from 'express';
import { Types } from 'mongoose';
import { UserModel } from '../models/User.js';
import type { AuthUser } from '../types/auth.js';
import { AppError } from '../utils/AppError.js';
import { AUTH_COOKIE_NAME } from '../utils/cookies.js';
import { verifyAuthToken } from '../utils/jwt.js';

async function resolveUser(req: Request): Promise<AuthUser | null> {
  const cookies = req.cookies as Record<string, string> | undefined;
  const token = cookies?.[AUTH_COOKIE_NAME];
  if (!token) return null;

  const userId = verifyAuthToken(token);
  if (!userId || !Types.ObjectId.isValid(userId)) return null;

  const user = await UserModel.findById(userId).select('name email createdAt').lean();
  if (!user) return null;

  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    createdAt: user.createdAt,
  };
}

export function currentUser(req: Request): AuthUser {
  if (!req.user) {
    throw AppError.unauthorized();
  }
  return req.user;
}

/** Rejects the request with 401 unless a valid auth cookie is present. */
export async function authenticate(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const user = await resolveUser(req);
    if (!user) {
      next(AppError.unauthorized());
      return;
    }
    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
}

/** Attaches req.user when a valid cookie exists; never rejects the request. */
export async function optionalAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const user = await resolveUser(req);
    if (user) req.user = user;
    next();
  } catch (error) {
    next(error);
  }
}
