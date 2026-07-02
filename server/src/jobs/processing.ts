import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { entryRepo } from '../repositories/entryRepo.js';
import type { EntryRepoPort } from '../services/entryService.js';
import { getStorage } from '../storage/index.js';
import type { StorageProvider } from '../storage/StorageProvider.js';
import { getTranscriber } from '../transcription/index.js';
import type { TranscriptionProvider } from '../transcription/TranscriptionProvider.js';
import { extractAudio, transcodeToMp4 } from '../video/videoProcessor.js';

interface JobLogger {
  info(obj: unknown, msg?: string): void;
  warn(obj: unknown, msg?: string): void;
  error(obj: unknown, msg?: string): void;
}

export interface ProcessorDeps {
  repo: EntryRepoPort;
  storage: StorageProvider;
  transcodeToMp4: (input: string, output: string) => Promise<void>;
  extractAudio: (input: string, output: string) => Promise<void>;
  transcriber: TranscriptionProvider;
  log: JobLogger;
}

/**
 * Stage-aware işleme: önce mp4 transcode (videoStatus ready), sonra transkripsiyon
 * (transcriptStatus done). Her aşama bağımsız hata yönetir; kısmen tamamlanmış bir
 * entry, kurtarma sweep'i ile tekrar çalıştırılabilir (idempotent).
 */
export function createProcessor(deps: ProcessorDeps) {
  async function process(id: string): Promise<void> {
    const entry = await deps.repo.findById(id);
    if (!entry) return;

    const work = await mkdtemp(join(tmpdir(), 'vid-proc-'));
    try {
      let videoKey = entry.storageKey;

      // 1) Transcode → mp4 (evrensel oynatma)
      if (entry.videoStatus !== 'ready') {
        try {
          const origKey = entry.storageKey;
          const origBuf = await deps.storage.read(origKey);
          const inPath = join(work, 'input');
          const outPath = join(work, 'output.mp4');
          await writeFile(inPath, origBuf);
          await deps.transcodeToMp4(inPath, outPath);

          const mp4Buf = await readFile(outPath);
          const mp4Key = `entries/${entry.userId}/${entry.id}.mp4`;
          await deps.storage.save(mp4Key, mp4Buf, 'video/mp4');
          await deps.repo.setStorageKey(id, mp4Key, 'ready');
          videoKey = mp4Key;
          if (origKey !== mp4Key) await deps.storage.delete(origKey).catch(() => undefined);
          deps.log.info({ id }, 'video mp4 transcode tamam');
        } catch (err) {
          await deps.repo.setVideoStatus(id, 'failed');
          deps.log.error({ id, err: String(err) }, 'transcode başarısız');
          videoKey = entry.storageKey; // orijinalden transkripsiyon yine denenebilir
        }
      }

      // 2) Transkripsiyon
      if (entry.transcriptStatus !== 'done') {
        try {
          const vidBuf = await deps.storage.read(videoKey);
          const vidPath = join(work, 'video');
          const audioPath = join(work, 'audio.mp3');
          await writeFile(vidPath, vidBuf);
          await deps.extractAudio(vidPath, audioPath);

          const { text, language } = await deps.transcriber.transcribe(audioPath, 'tr');
          await deps.repo.setTranscript(id, text, language, 'done');
          deps.log.info({ id }, 'transkript tamam');
        } catch (err) {
          await deps.repo.setTranscriptStatus(id, 'failed');
          deps.log.error({ id, err: String(err) }, 'transkripsiyon başarısız');
        }
      }
    } finally {
      await rm(work, { recursive: true, force: true });
    }
  }

  return { process };
}

export type Processor = ReturnType<typeof createProcessor>;

let activeLog: JobLogger = console;
export function setProcessingLogger(log: JobLogger): void {
  activeLog = log;
}

let defaultProcessor: Processor | null = null;
function getDefault(): Processor {
  if (!defaultProcessor) {
    defaultProcessor = createProcessor({
      repo: entryRepo,
      storage: getStorage(),
      transcodeToMp4,
      extractAudio,
      transcriber: getTranscriber(),
      log: {
        info: (o, m) => activeLog.info(o, m),
        warn: (o, m) => activeLog.warn(o, m),
        error: (o, m) => activeLog.error(o, m),
      },
    });
  }
  return defaultProcessor;
}

/** Tek giriş noktası: arka plan işlemeyi başlatır (MVP: fire-and-forget; ileride kuyruk). */
export function enqueueProcessing(entryId: string): void {
  void getDefault()
    .process(entryId)
    .catch((err: unknown) => activeLog.error({ entryId, err: String(err) }, 'işleme hatası'));
}

const STUCK_AFTER_MS = 2 * 60 * 1000;
const RECOVERY_INTERVAL_MS = 5 * 60 * 1000;

/** Çökme/yeniden başlatma sonrası takılı kalmış entry'leri yeniden kuyruğa alır. */
export async function recoverStuckEntries(): Promise<void> {
  try {
    const cutoff = new Date(Date.now() - STUCK_AFTER_MS);
    const stuck = await entryRepo.findStuck(cutoff);
    for (const entry of stuck) {
      activeLog.warn({ id: entry.id }, 'takılı entry yeniden işleniyor');
      enqueueProcessing(entry.id);
    }
  } catch (err) {
    activeLog.error({ err: String(err) }, 'kurtarma taraması başarısız');
  }
}

/** Açılışta bir kez + periyodik kurtarma taraması. */
export function startRecovery(): void {
  void recoverStuckEntries();
  setInterval(() => void recoverStuckEntries(), RECOVERY_INTERVAL_MS).unref();
}
