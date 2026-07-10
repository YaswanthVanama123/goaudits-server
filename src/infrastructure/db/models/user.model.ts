import { Schema, model } from 'mongoose';
import { USER_ROLES } from '@shared';

const userSchema = new Schema(
  {
    username: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: USER_ROLES, default: 'member' },
    active: { type: Boolean, default: true },
    lastLoginAt: { type: Date },
  },
  { timestamps: true, collection: 'goaudits_users' },
);

export const UserModel = model('GoAuditsUser', userSchema);
export type UserDoc = ReturnType<(typeof UserModel)['hydrate']>;
