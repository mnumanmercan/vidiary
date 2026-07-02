import { randomUUID } from 'node:crypto';
import { rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  type CreateEntryMeta,
  type DiaryEntry,
  type EntrySummary,
  MAX_DURATION_SEC,
} from '@vidieary/shared';
import { env } from '../config/env.js';
import { enqueueProcessing } from '../jobs/processing.js';
import { AppError } from '../lib/errors.js';
import { entryRepo } from '../repositories/entryRepo.js';
import { getStorage } from '../storage/index.js';
import type { StorageProvider } from '../storage/StorageProvider.js';
import { probeDurationSec } from '../video/videoProcessor.js';

/** Repository sınırında dolaşan normalize entry kaydı (Mongoose'tan bağımsız). */
export interface EntryRecord {
  id: string;
  userId: string;
  date: string;
  storageKey: string;
  durationSec: number;
  pausedOnce: boolean;
  videoStatus: 'processing' | 'ready' | 'failed';
  transcript: string | null;
  transcriptStatus: 'pending' | 'done' | 'failed';
  language: string | null;
  createdAt: Date;
}

export interface EntryRepoPort {
  findByUserAndDate(userId: string, date: string): Promise<EntryRecord | null>;
  findById(id: string): Promise<EntryRecord | null>;
  create(data: {
    userId: string;
    date: string;
    durationSec: number;
    pausedOnce: boolean;
  }): Promise<EntryRecord>;
  setStorageKey(id: string, storageKey: string, videoStatus: EntryRecord['videoStatus']): Promise<void>;
  setVideoStatus(id: string, videoStatus: EntryRecord['videoStatus']): Promise<void>;
  setTranscript(
    id: string,
    transcript: string,
    language: string,
    status: EntryRecord['transcriptStatus'],
  ): Promise<void>;
  setTranscriptStatus(id: string, status: EntryRecord['transcriptStatus']): Promise<void>;
  listByUser(userId: string): Promise<EntryRecord[]>;
  listDatesByUser(userId: string): Promise<string[]>;
  findByIdForUser(id: string, userId: string): Promise<EntryRecord | null>;
  findStuck(olderThan: Date): Promise<EntryRecord[]>;
}

export interface EntryServiceDeps {
  repo: EntryRepoPort;
  storage: StorageProvider;
  probeDurationSec: (filePath: string) => Promise<number | null>;
  enqueueProcessing: (entryId: string) => void;
  fileUrlTtlSec: number;
}

export interface UploadFile {
  buffer: Buffer;
  mimeType: string;
}

function toDto(record: EntryRecord): DiaryEntry {
  return {
    id: record.id,
    userId: record.userId,
    date: record.date,
    durationSec: record.durationSec,
    pausedOnce: record.pausedOnce,
    videoStatus: record.videoStatus,
    transcript: record.transcript,
    transcriptStatus: record.transcriptStatus,
    language: record.language,
    createdAt: record.createdAt.toISOString(),
  };
}

function toSummary(record: EntryRecord): EntrySummary {
  return {
    id: record.id,
    date: record.date,
    durationSec: record.durationSec,
    videoStatus: record.videoStatus,
    transcriptStatus: record.transcriptStatus,
  };
}

function extFromMime(mime: string): string {
  if (mime.includes('mp4')) return '.mp4';
  if (mime.includes('webm')) return '.webm';
  return '';
}

function isDuplicateKeyError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: number }).code === 11000;
}

export function createEntryService(deps: EntryServiceDeps) {
  /** ffprobe ile sunucu tarafı süre kontrolü (best-effort). */
  async function assertDurationOk(buffer: Buffer): Promise<void> {
    const tmp = join(tmpdir(), `vidieary-${randomUUID()}`);
    try {
      await writeFile(tmp, buffer);
      const sec = await deps.probeDurationSec(tmp);
      if (sec !== null && sec > MAX_DURATION_SEC + 1) {
        throw new AppError('DURATION_EXCEEDED', 400, '3 dakikadan uzun videolar kabul edilmez.');
      }
    } finally {
      await rm(tmp, { force: true });
    }
  }

  return {
    async create(userId: string, meta: CreateEntryMeta, file: UploadFile): Promise<DiaryEntry> {
      const existing = await deps.repo.findByUserAndDate(userId, meta.date);
      if (existing) throw new AppError('ENTRY_EXISTS', 409, 'Bugünün günlüğünü zaten çektin.');

      await assertDurationOk(file.buffer);

      let record: EntryRecord;
      try {
        record = await deps.repo.create({
          userId,
          date: meta.date,
          durationSec: meta.durationSec,
          pausedOnce: meta.pausedOnce,
        });
      } catch (err) {
        if (isDuplicateKeyError(err)) {
          throw new AppError('ENTRY_EXISTS', 409, 'Bugünün günlüğünü zaten çektin.');
        }
        throw err;
      }

      // Orijinali sakla (anında oynatma için), entry'yi 'processing' yap ve arka plan
      // işlemesini (mp4 transcode + transkripsiyon) kuyruğa al.
      const originalKey = `entries/${userId}/${record.id}.orig${extFromMime(file.mimeType)}`;
      await deps.storage.save(originalKey, file.buffer, file.mimeType || 'application/octet-stream');
      await deps.repo.setStorageKey(record.id, originalKey, 'processing');
      deps.enqueueProcessing(record.id);

      return toDto({ ...record, storageKey: originalKey, videoStatus: 'processing' });
    },

    async getToday(userId: string, date: string): Promise<DiaryEntry | null> {
      const record = await deps.repo.findByUserAndDate(userId, date);
      return record ? toDto(record) : null;
    },

    async list(userId: string): Promise<EntrySummary[]> {
      const records = await deps.repo.listByUser(userId);
      return records.map(toSummary);
    },

    async getById(userId: string, id: string): Promise<DiaryEntry> {
      const record = await deps.repo.findByIdForUser(id, userId);
      if (!record) throw new AppError('NOT_FOUND', 404, 'Günlük bulunamadı.');
      return toDto(record);
    },

    async getVideoUrl(userId: string, id: string): Promise<{ url: string }> {
      const record = await deps.repo.findByIdForUser(id, userId);
      if (!record) throw new AppError('NOT_FOUND', 404, 'Günlük bulunamadı.');
      // İşlenirken orijinal, hazır olunca mp4 servis edilir; her iki durumda storageKey doludur.
      if (!record.storageKey) throw new AppError('NOT_READY', 409, 'Video henüz hazır değil.');
      const url = await deps.storage.getSignedUrl(record.storageKey, deps.fileUrlTtlSec);
      return { url };
    },
  };
}

export type EntryService = ReturnType<typeof createEntryService>;

export const entryService: EntryService = createEntryService({
  repo: entryRepo,
  storage: getStorage(),
  probeDurationSec,
  enqueueProcessing,
  fileUrlTtlSec: env.FILE_URL_TTL_SEC,
});
