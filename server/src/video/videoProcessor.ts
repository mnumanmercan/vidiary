import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const MAX_BUFFER = 16 * 1024 * 1024;

/**
 * ffprobe ile videonun süresini saniye olarak döner.
 * ffprobe sistemde yoksa veya okunamazsa null döner — çağıran taraf best-effort ele alır.
 */
export async function probeDurationSec(filePath: string): Promise<number | null> {
  try {
    const { stdout } = await execFileAsync('ffprobe', [
      '-v',
      'error',
      '-show_entries',
      'format=duration',
      '-of',
      'default=noprint_wrappers=1:nokey=1',
      filePath,
    ]);
    const sec = Number.parseFloat(stdout.trim());
    return Number.isFinite(sec) ? sec : null;
  } catch {
    return null;
  }
}

/**
 * Videoyu evrensel oynatılabilir mp4'e (H.264/AAC) çevirir.
 * Karar gereği: yalnızca oynatma uyumluluğu içindir — içeriği kırpmaz/değiştirmez.
 */
export async function transcodeToMp4(inputPath: string, outputPath: string): Promise<void> {
  await execFileAsync(
    'ffmpeg',
    [
      '-y',
      '-i',
      inputPath,
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '23',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-b:a',
      '128k',
      '-movflags',
      '+faststart',
      '-loglevel',
      'error',
      outputPath,
    ],
    { maxBuffer: MAX_BUFFER },
  );
}

/** Transkripsiyon için sesi ayıklar: mono, 16kHz, mp3. */
export async function extractAudio(inputPath: string, outputPath: string): Promise<void> {
  await execFileAsync(
    'ffmpeg',
    [
      '-y',
      '-i',
      inputPath,
      '-vn',
      '-ac',
      '1',
      '-ar',
      '16000',
      '-c:a',
      'libmp3lame',
      '-q:a',
      '4',
      '-loglevel',
      'error',
      outputPath,
    ],
    { maxBuffer: MAX_BUFFER },
  );
}
