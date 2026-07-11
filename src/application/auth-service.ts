import type { LoginResponse, User, UserRole, UsersResponse } from '@shared';
import type { UserRecord, UserStore } from '../domain/ports';
import { AppError, ValidationError } from '../lib/errors';
import { hashPassword, signToken, verifyPassword, verifyToken } from '../lib/auth';

function toUser(r: UserRecord): User {
  return {
    id: r.id,
    username: r.username,
    role: r.role,
    active: r.active,
    createdAt: r.createdAt,
    lastLoginAt: r.lastLoginAt,
  };
}

export class AuthService {
  constructor(
    private readonly users: UserStore,
    private readonly opts: { secret: string; ttlSeconds: number },
  ) {}

  async seedAdmin(username: string, password: string): Promise<void> {
    if ((await this.users.count()) > 0) return;
    await this.users.create({
      username: username.toLowerCase().trim(),
      passwordHash: hashPassword(password),
      role: 'admin',
    });
  }

  async login(username: string, password: string): Promise<LoginResponse> {
    const user = await this.users.findByUsername(username.toLowerCase().trim());
    if (!user || !verifyPassword(password, user.passwordHash)) {
      throw new AppError('Invalid username or password', 401);
    }
    if (!user.active) throw new AppError('This account is deactivated', 403);
    const now = new Date();
    await this.users.setLastLogin(user.id, now);
    const token = signToken(
      { sub: user.id, role: user.role },
      this.opts.secret,
      this.opts.ttlSeconds,
    );
    return { token, user: toUser({ ...user, lastLoginAt: now.toISOString() }) };
  }

  async userFromToken(token: string): Promise<UserRecord | null> {
    const payload = verifyToken(token, this.opts.secret);
    if (!payload || typeof payload.sub !== 'string') return null;
    const user = await this.users.findById(payload.sub);
    if (!user || !user.active) return null;
    return user;
  }

  toPublic(user: UserRecord): User {
    return toUser(user);
  }

  async list(page = 1, pageSize = 15): Promise<UsersResponse> {
    const { items, total } = await this.users.list(page, pageSize);
    return { users: items.map(toUser), total, page, pageSize };
  }

  async create(username: string, password: string, role: UserRole): Promise<User> {
    const u = username.toLowerCase().trim();
    if (!u) throw new ValidationError('Username is required');
    if (password.length < 8) throw new ValidationError('Password must be at least 8 characters');
    if (await this.users.findByUsername(u)) throw new ValidationError('That username already exists');
    return toUser(await this.users.create({ username: u, passwordHash: hashPassword(password), role }));
  }

  async resetPassword(id: string, password: string): Promise<User> {
    if (password.length < 8) throw new ValidationError('Password must be at least 8 characters');
    const updated = await this.users.setPassword(id, hashPassword(password));
    if (!updated) throw new AppError('User not found', 404);
    return toUser(updated);
  }

  async setActive(id: string, active: boolean): Promise<User> {
    const updated = await this.users.setActive(id, active);
    if (!updated) throw new AppError('User not found', 404);
    return toUser(updated);
  }
}
