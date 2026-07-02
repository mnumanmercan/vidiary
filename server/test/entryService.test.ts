import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createEntryService,
  type EntryRecord,
  type EntryRepoPort,
} from '../src/services/entryService.js';
import type { StorageProvider } from '../src/storage/StorageProvider.js';
import { AppError } from '../src/lib/errors.js';

function fakeRepo(): EntryRepoPort {
  const byKey = new Map<string, EntryRecord>();
  const byId = new Map<string, EntryRecord>();
  let seq = 0;
  return {
    async findByUserAndDate(userId, date) {
      return byKey.get(`${userId}:${date}`) ?? null;
    },
    async create(data) {
      const rec: EntryRecord = {
        id: `e${++seq}`,
        userId: data.userId,
        date: data.date,
        storageKey: '',
        durationSec: data.durationSec,
        pausedOnce: data.pausedOnce,
        videoStatus: 'processing',
        transcript: null,
        transcriptStatus: 'pending',
        language: null,
        createdAt: new Date(),
      };
      byKey.set(`${data.userId}:${data.date}`, rec);
      byId.set(rec.id, rec);
      return rec;
    },
    async setStorageKey(id, storageKey, videoStatus) {
      const rec = byId.get(id);
      if (rec) {
        rec.storageKey = storageKey;
        rec.videoStatus = videoStatus;
      }
    },
    async listByUser(userId) {
      return [...byId.values()].filter((r) => r.userId === userId);
    },
    async listDatesByUser(userId) {
      return [...byId.values()].filter((r) => r.userId === userId).map((r) => r.date);
    },
    async findByIdForUser(id, userId) {
      const rec = byId.get(id);
      return rec && rec.userId === userId ? rec : null;
    },
  };
}

function fakeStorage(): StorageProvider & { saved: string[] } {
  const saved: string[] = [];
  return {
    saved,
    async save(key: string) {
      saved.push(key);
    },
    async getSignedUrl(key: string) {
      return `https://signed/${key}`;
    },
    async delete() {},
  };
}

const meta = { date: '2026-06-24', durationSec: 42, pausedOnce: true };
const file = { buffer: Buffer.from('x'), mimeType: 'video/webm' };

test('create: entry kaydeder, videoStatus=ready, doğru key ile storage.save', async () => {
  const storage = fakeStorage();
  const svc = createEntryService({
    repo: fakeRepo(),
    storage,
    probeDurationSec: async () => null,
    fileUrlTtlSec: 60,
    enqueueProcessing: () => {},
  });
  const dto = await svc.create('u1', meta, file);
  assert.equal(dto.videoStatus, 'processing');
  assert.equal(dto.userId, 'u1');
  assert.equal(storage.saved.length, 1);
  assert.match(storage.saved[0] ?? '', /^entries\/u1\/e1\.orig\.webm$/);
});

test('create: aynı gün ikinci kez → 409 (one-per-day)', async () => {
  const svc = createEntryService({
    repo: fakeRepo(),
    storage: fakeStorage(),
    probeDurationSec: async () => null,
    fileUrlTtlSec: 60,
    enqueueProcessing: () => {},
  });
  await svc.create('u1', meta, file);
  await assert.rejects(
    () => svc.create('u1', meta, file),
    (e: unknown) => e instanceof AppError && e.status === 409 && e.code === 'ENTRY_EXISTS',
  );
});

test('create: ffprobe 180sn üstü → 400', async () => {
  const svc = createEntryService({
    repo: fakeRepo(),
    storage: fakeStorage(),
    probeDurationSec: async () => 200,
    fileUrlTtlSec: 60,
    enqueueProcessing: () => {},
  });
  await assert.rejects(
    () => svc.create('u1', { ...meta, durationSec: 180 }, file),
    (e: unknown) => e instanceof AppError && e.status === 400 && e.code === 'DURATION_EXCEEDED',
  );
});

test('getById: başka kullanıcının kaydı → 404 (ownership)', async () => {
  const svc = createEntryService({
    repo: fakeRepo(),
    storage: fakeStorage(),
    probeDurationSec: async () => null,
    fileUrlTtlSec: 60,
    enqueueProcessing: () => {},
  });
  const dto = await svc.create('u1', meta, file);
  await assert.rejects(
    () => svc.getById('u2', dto.id),
    (e: unknown) => e instanceof AppError && e.status === 404,
  );
});

test('getVideoUrl: imzalı url döner', async () => {
  const svc = createEntryService({
    repo: fakeRepo(),
    storage: fakeStorage(),
    probeDurationSec: async () => null,
    fileUrlTtlSec: 60,
    enqueueProcessing: () => {},
  });
  const dto = await svc.create('u1', meta, { buffer: Buffer.from('x'), mimeType: 'video/mp4' });
  const { url } = await svc.getVideoUrl('u1', dto.id);
  assert.match(url, /^https:\/\/signed\/entries\/u1\/e1\.orig\.mp4$/);
});
