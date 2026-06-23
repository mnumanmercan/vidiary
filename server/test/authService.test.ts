import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createAuthService,
  type UserRecord,
  type UserRepoPort,
} from '../src/services/authService.js';
import { AppError } from '../src/lib/errors.js';

/** Mongo'suz, bellekte sahte repository. */
function makeFakeRepo(): UserRepoPort {
  const byId = new Map<string, UserRecord>();
  const byEmail = new Map<string, UserRecord>();
  let seq = 0;
  return {
    async findByEmail(email) {
      return byEmail.get(email.toLowerCase()) ?? null;
    },
    async findById(id) {
      return byId.get(id) ?? null;
    },
    async create(data) {
      const record: UserRecord = {
        id: `u${++seq}`,
        email: data.email.toLowerCase(),
        name: data.name,
        passwordHash: data.passwordHash,
        createdAt: new Date(),
      };
      byId.set(record.id, record);
      byEmail.set(record.email, record);
      return record;
    },
  };
}

test('register: güvenli kullanıcı döner, şifreyi hash olarak saklar', async () => {
  const repo = makeFakeRepo();
  const svc = createAuthService(repo);
  const user = await svc.register({ email: 'Numan@Example.com', name: 'Numan', password: 'supersecret' });

  assert.equal(user.email, 'numan@example.com');
  assert.equal(user.name, 'Numan');
  assert.ok(user.id);
  // Güvenli kullanıcıda hash/şifre alanı bulunmaz.
  assert.equal('passwordHash' in user, false);

  const stored = await repo.findByEmail('numan@example.com');
  assert.ok(stored);
  assert.notEqual(stored?.passwordHash, 'supersecret');
});

test('register: aynı e-posta ikinci kez → 409', async () => {
  const svc = createAuthService(makeFakeRepo());
  await svc.register({ email: 'a@b.com', name: 'A', password: 'password1' });
  await assert.rejects(
    () => svc.register({ email: 'a@b.com', name: 'A2', password: 'password2' }),
    (e: unknown) => e instanceof AppError && e.status === 409 && e.code === 'EMAIL_TAKEN',
  );
});

test('login: doğru şifre ile başarılı', async () => {
  const svc = createAuthService(makeFakeRepo());
  await svc.register({ email: 'c@d.com', name: 'C', password: 'rightpass1' });
  const user = await svc.login({ email: 'c@d.com', password: 'rightpass1' });
  assert.equal(user.email, 'c@d.com');
});

test('login: yanlış şifre → 401', async () => {
  const svc = createAuthService(makeFakeRepo());
  await svc.register({ email: 'e@f.com', name: 'E', password: 'rightpass1' });
  await assert.rejects(
    () => svc.login({ email: 'e@f.com', password: 'wrongpass' }),
    (e: unknown) => e instanceof AppError && e.status === 401,
  );
});

test('login: olmayan kullanıcı → 401', async () => {
  const svc = createAuthService(makeFakeRepo());
  await assert.rejects(
    () => svc.login({ email: 'nobody@x.com', password: 'whatever1' }),
    (e: unknown) => e instanceof AppError && e.status === 401,
  );
});
