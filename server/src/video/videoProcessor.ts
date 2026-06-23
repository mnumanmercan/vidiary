import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

/**
 * ffprobe ile videonun süresini saniye olarak döner.
 * ffprobe sistemde yoksa veya okunamazsa null döner — çağıran taraf bunu
 * "best-effort" olarak ele alır (Faz 4'te ffmpeg zorunlu olunca sıkılaştırılır).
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
