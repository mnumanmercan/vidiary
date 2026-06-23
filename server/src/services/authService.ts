import { hash, verify } from '@node-rs/argon2';
import type { User } from '@vidieary/shared';
import { AppError } from '../lib/errors.js';
import { userRepo } from '../repositories/userRepo.js';

/** Repository sınırında dolaşan normalize kullanıcı kaydı (Mongoose'tan bağımsız). */
export interface UserRecord {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  createdAt: Date;
}

/** Servisin ihtiyaç duyduğu repository portu (test için sahte ile değiştirilebilir). */
export interface UserRepoPort {
  findByEmail(email: string): Promise<UserRecord | null>;
  findById(id: string): Promise<UserRecord | null>;
  create(data: { email: string; name: string; passwordHash: string }): Promise<UserRecord>;
}

function toSafeUser(record: UserRecord): User {
  return {
    id: record.id,
    email: record.email,
    name: record.name,
    createdAt: record.createdAt.toISOString(),
  };
}

export function createAuthService(repo: UserRepoPort) {
  return {
    async register(input: { email: string; name: string; password: string }): Promise<User> {
      const email = input.email.toLowerCase();
      const existing = await repo.findByEmail(email);
      if (existing) {
        throw new AppError('EMAIL_TAKEN', 409, 'Bu e-posta zaten kayıtlı.');
      }
      const passwordHash = await hash(input.password);
      const created = await repo.create({ email, name: input.name, passwordHash });
      return toSafeUser(created);
    },

    async login(input: { email: string; password: string }): Promise<User> {
      const record = await repo.findByEmail(input.email.toLowerCase());
      // Sabit mesaj: kullanıcı sayımı / e-posta varlığı sızdırılmaz.
      const invalid = new AppError('INVALID_CREDENTIALS', 401, 'E-posta veya şifre hatalı.');
      if (!record) throw invalid;
      const ok = await verify(record.passwordHash, input.password);
      if (!ok) throw invalid;
      return toSafeUser(record);
    },

    async getById(id: string): Promise<User> {
      const record = await repo.findById(id);
      if (!record) throw new AppError('UNAUTHORIZED', 401, 'Oturum geçersiz.');
      return toSafeUser(record);
    },
  };
}

export type AuthService = ReturnType<typeof createAuthService>;

/** Üretimde kullanılan varsayılan örnek (gerçek Mongo repository ile). */
export const authService: AuthService = createAuthService(userRepo);
