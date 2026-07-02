import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { createProcessor, type ProcessorDeps } from '../src/jobs/processing.js';
import type { EntryRecord, EntryRepoPort } from '../src/services/entryService.js';
import type { StorageProvider } from '../src/storage/StorageProvider.js';
import type { TranscriptionProvider } from '../src/transcription/TranscriptionProvider.js';

const silentLog = { info() {}, warn() {}, error() {} };

function seedEntry(): EntryRecord {
  return {
    id: 'e1',
    userId: 'u1',
    date: '2026-06-24',
    storageKey: 'entries/u1/e1.orig.webm',
    durationSec: 12,
    pausedOnce: false,
    videoStatus: 'processing',
    transcript: null,
    transcriptStatus: 'pending',
    language: null,
    createdAt: new Date(),
  };
}

function makeRepo(entry: EntryRecord): { repo: EntryRepoPort; get: () => EntryRecord } {
  const map = new Map<string, EntryRecord>([[entry.id, entry]]);
  const repo: EntryRepoPort = {
    async findByUserAndDate() {
      return null;
    },
    async findById(id) {
      return map.get(id) ?? null;
    },
    async create() {
      throw new Error('kullanılmıyor');
    },
    async setStorageKey(id, storageKey, videoStatus) {
      const e = map.get(id);
      if (e) {
        e.storageKey = storageKey;
        e.videoStatus = videoStatus;
      }
    },
    async setVideoStatus(id, videoStatus) {
      const e = map.get(id);
      if (e) e.videoStatus = videoStatus;
    },
    async setTranscript(id, transcript, language, status) {
      const e = map.get(id);
      if (e) {
        e.transcript = transcript;
        e.language = language;
        e.transcriptStatus = status;
      }
    },
    async setTranscriptStatus(id, status) {
      const e = map.get(id);
      if (e) e.transcriptStatus = status;
    },
    async listByUser() {
      return [];
    },
    async listDatesByUser() {
      return [];
    },
    async findByIdForUser() {
      return null;
    },
    async findStuck() {
      return [];
    },
  };
  return { repo, get: () => map.get(entry.id)! };
}

function makeStorage(seed: Record<string, Buffer>): StorageProvider & { map: Map<string, Buffer> } {
  const map = new Map<string, Buffer>(Object.entries(seed));
  return {
    map,
    async save(key, data) {
      map.set(key, data as Buffer);
    },
    async read(key) {
      const b = map.get(key);
      if (!b) throw new Error(`yok: ${key}`);
      return b;
    },
    async getSignedUrl(key) {
      return `https://signed/${key}`;
    },
    async delete(key) {
      map.delete(key);
    },
  };
}

const fakeTranscriber: TranscriptionProvider = {
  async transcribe() {
    return { text: 'merhaba dünya', language: 'tr' };
  },
};

test('process: transcode→mp4 + transkripsiyon, statüler ready/done', async () => {
  const entry = seedEntry();
  const { repo, get } = makeRepo(entry);
  const storage = makeStorage({ 'entries/u1/e1.orig.webm': Buffer.from('orijinal-video') });

  const deps: ProcessorDeps = {
    repo,
    storage,
    // sahte ffmpeg: çıktı dosyalarını üretir
    transcodeToMp4: async (_input, output) => {
      await writeFile(output, Buffer.from('mp4-baytlari'));
    },
    extractAudio: async (_input, output) => {
      await writeFile(output, Buffer.from('mp3-baytlari'));
    },
    transcriber: fakeTranscriber,
    log: silentLog,
  };

  await createProcessor(deps).process('e1');

  const after = get();
  assert.equal(after.videoStatus, 'ready');
  assert.equal(after.storageKey, 'entries/u1/e1.mp4');
  assert.equal(after.transcriptStatus, 'done');
  assert.equal(after.transcript, 'merhaba dünya');
  assert.equal(after.language, 'tr');
  assert.ok(storage.map.has('entries/u1/e1.mp4'), 'mp4 kaydedilmeli');
  assert.equal(storage.map.has('entries/u1/e1.orig.webm'), false, 'orijinal silinmeli');
});

test('process: transcode başarısız → videoStatus failed, ama transkript yine denenir', async () => {
  const entry = seedEntry();
  const { repo, get } = makeRepo(entry);
  const storage = makeStorage({ 'entries/u1/e1.orig.webm': Buffer.from('orijinal') });

  const deps: ProcessorDeps = {
    repo,
    storage,
    transcodeToMp4: async () => {
      throw new Error('ffmpeg yok');
    },
    extractAudio: async (_input, output) => {
      await writeFile(output, Buffer.from('mp3'));
    },
    transcriber: fakeTranscriber,
    log: silentLog,
  };

  await createProcessor(deps).process('e1');

  const after = get();
  assert.equal(after.videoStatus, 'failed');
  assert.equal(after.transcriptStatus, 'done', 'orijinalden transkript üretilmeli');
});
