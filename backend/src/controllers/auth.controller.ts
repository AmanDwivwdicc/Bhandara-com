import type { Request, Response } from 'express';
import { currentUser } from '../middleware/auth.js';
import { validatedBody } from '../middleware/validate.js';
import { registerUser, verifyCredentials } from '../services/auth.service.js';
import { toPublicUser, type PublicUser } from '../serializers/user.serializer.js';
import {
  AUTH_COOKIE_NAME,
  authCookieOptions,
  clearAuthCookieOptions,
} from '../utils/cookies.js';
import { signAuthToken } from '../utils/jwt.js';
import type { LoginInput, RegisterInput } from '../validators/auth.validators.js';

function startSession(res: Response, user: PublicUser): void {
  // The JWT lives only in an HTTP-only cookie; JavaScript can never read it.
  res.cookie(AUTH_COOKIE_NAME, signAuthToken(user.id), authCookieOptions());
}

export async function register(_req: Request, res: Response): Promise<void> {
  const input = validatedBody<RegisterInput>(res);
  const user = await registerUser(input);
  startSession(res, user);
  res.status(201).json({ success: true, data: { user } });
}

export async function login(_req: Request, res: Response): Promise<void> {
  const input = validatedBody<LoginInput>(res);
  const user = await verifyCredentials(input);
  startSession(res, user);
  res.json({ success: true, data: { user } });
}

export async function logout(_req: Request, res: Response): Promise<void> {
  res.clearCookie(AUTH_COOKIE_NAME, clearAuthCookieOptions());
  res.json({ success: true, data: { message: 'You have been logged out.' } });
}

export async function me(req: Request, res: Response): Promise<void> {
  const authUser = currentUser(req);
  const user = toPublicUser({
    _id: authUser.id,
    name: authUser.name,
    email: authUser.email,
    createdAt: authUser.createdAt,
  });
  res.json({ success: true, data: { user } });
}
