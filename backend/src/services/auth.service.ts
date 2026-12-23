import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { UserModel } from '../models/User.js';
import { toPublicUser, type PublicUser } from '../serializers/user.serializer.js';
import { AppError } from '../utils/AppError.js';
import { isDuplicateKeyError } from '../utils/mongo.js';
import type { LoginInput, RegisterInput } from '../validators/auth.validators.js';

const EMAIL_TAKEN_MESSAGE = 'An account with this email already exists. Try logging in instead.';

export async function registerUser(input: RegisterInput): Promise<PublicUser> {
  const existing = await UserModel.exists({ email: input.email });
  if (existing) {
    throw AppError.conflict(EMAIL_TAKEN_MESSAGE, 'EMAIL_IN_USE');
  }

  const passwordHash = await bcrypt.hash(input.password, env.BCRYPT_ROUNDS);

  try {
    const user = await UserModel.create({
      name: input.name,
      email: input.email,
      passwordHash,
    });
    return toPublicUser(user);
  } catch (error) {
    // Handles two simultaneous registrations with the same email.
    if (isDuplicateKeyError(error)) {
      throw AppError.conflict(EMAIL_TAKEN_MESSAGE, 'EMAIL_IN_USE');
    }
    throw error;
  }
}

export async function verifyCredentials(input: LoginInput): Promise<PublicUser> {
  // passwordHash is excluded from queries by default, so ask for it explicitly.
  const user = await UserModel.findOne({ email: input.email }).select('+passwordHash');
  if (!user) {
    throw AppError.unauthorized('Invalid email or password.', 'INVALID_CREDENTIALS');
  }

  const passwordMatches = await bcrypt.compare(input.password, user.passwordHash);
  if (!passwordMatches) {
    throw AppError.unauthorized('Invalid email or password.', 'INVALID_CREDENTIALS');
  }

  return toPublicUser(user);
}
