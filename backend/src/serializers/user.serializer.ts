import type { Types } from 'mongoose';

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

/** The only user shape that ever leaves the API. Never includes passwordHash. */
export function toPublicUser(user: {
  _id: Types.ObjectId | string;
  name: string;
  email: string;
  createdAt: Date | string;
}): PublicUser {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    createdAt: new Date(user.createdAt).toISOString(),
  };
}
