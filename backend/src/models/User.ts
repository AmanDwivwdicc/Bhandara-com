import { Schema, model, type HydratedDocument, type Model } from 'mongoose';

export interface IUser {
  name: string;
  email: string;
  /** bcrypt hash. Never returned by API responses (excluded by default + toJSON transform). */
  passwordHash: string;
  createdAt: Date;
}

export type UserDocument = HydratedDocument<IUser>;

const userSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 60 },
    email: { type: String, required: true, lowercase: true, trim: true, maxlength: 254 },
    passwordHash: { type: String, required: true, select: false },
    createdAt: { type: Date, default: Date.now, immutable: true },
  },
  {
    versionKey: false,
    collection: 'users',
  },
);

userSchema.index({ email: 1 }, { unique: true });

userSchema.set('toJSON', {
  transform: (_doc, ret) => {
    const safe = ret as unknown as Record<string, unknown>;
    safe.id = String(safe._id);
    delete safe._id;
    delete safe.passwordHash;
    delete safe.__v;
    return safe as unknown as typeof ret;
  },
});

export const UserModel: Model<IUser> = model<IUser>('User', userSchema);
