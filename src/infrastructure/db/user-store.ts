import { isValidObjectId } from 'mongoose';
import type { UserRole } from '@shared';
import type { CreateUserData, Paginated, UserRecord, UserStore } from '../../domain/ports';
import { UserModel } from './models';

function toRecord(doc: Record<string, unknown>): UserRecord {
  return {
    id: String(doc._id),
    username: String(doc.username ?? ''),
    passwordHash: String(doc.passwordHash ?? ''),
    role: (doc.role as UserRole) ?? 'member',
    active: doc.active !== false,
    createdAt: (doc.createdAt instanceof Date ? doc.createdAt : new Date()).toISOString(),
    lastLoginAt: doc.lastLoginAt instanceof Date ? doc.lastLoginAt.toISOString() : undefined,
  };
}

export class MongoUserStore implements UserStore {
  async count(): Promise<number> {
    return UserModel.countDocuments();
  }

  async findByUsername(username: string): Promise<UserRecord | null> {
    const doc = await UserModel.findOne({ username: username.toLowerCase() }).lean();
    return doc ? toRecord(doc as Record<string, unknown>) : null;
  }

  async findById(id: string): Promise<UserRecord | null> {
    if (!isValidObjectId(id)) return null;
    const doc = await UserModel.findById(id).lean();
    return doc ? toRecord(doc as Record<string, unknown>) : null;
  }

  async create(data: CreateUserData): Promise<UserRecord> {
    const doc = await UserModel.create(data);
    return toRecord(doc.toObject());
  }

  async list(page = 1, pageSize = 15): Promise<Paginated<UserRecord>> {
    const p = Math.max(1, page);
    const size = Math.min(200, Math.max(1, pageSize));
    const [docs, total] = await Promise.all([
      UserModel.find()
        .sort({ createdAt: 1 })
        .skip((p - 1) * size)
        .limit(size)
        .lean(),
      UserModel.countDocuments(),
    ]);
    return { items: (docs as Array<Record<string, unknown>>).map(toRecord), total };
  }

  async setPassword(id: string, passwordHash: string): Promise<UserRecord | null> {
    if (!isValidObjectId(id)) return null;
    const doc = await UserModel.findByIdAndUpdate(id, { passwordHash }, { new: true }).lean();
    return doc ? toRecord(doc as Record<string, unknown>) : null;
  }

  async setActive(id: string, active: boolean): Promise<UserRecord | null> {
    if (!isValidObjectId(id)) return null;
    const doc = await UserModel.findByIdAndUpdate(id, { active }, { new: true }).lean();
    return doc ? toRecord(doc as Record<string, unknown>) : null;
  }

  async setLastLogin(id: string, at: Date): Promise<void> {
    if (!isValidObjectId(id)) return;
    await UserModel.findByIdAndUpdate(id, { lastLoginAt: at });
  }
}
