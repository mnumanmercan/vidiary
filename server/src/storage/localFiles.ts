import { createHmac, timingSafeEqual } from 'node:crypto';
import { join, resolve } from 'node:path';
import { env } from '../config/env.js';

/** Yüklenen dosyaların kök dizini (UPLOAD_DIR, cwd'ye göre çözülür). */
const baseDir = resolve(process.cwd(), env.UPLOAD_DIR);

/** Anahtarı güvenli (path traversal'sız) mutlak bir dosya yoluna çevirir. */
export function localFilePath(key: string): string {
  const safe = key
    .replace(/\\/g, '/')
    .split('/')
    .filter((segment) => segment && segment !== '..')
    .join('/');
  return join(baseDir, safe);
}

function sign(key: string, exp: number): string {
  return createHmac('sha256', env.JWT_SECRET).update(`${key}:${exp}`).digest('hex');
}

/** Kısa ömürlü, HMAC imzalı yerel dosya URL'i üretir (R2 signed URL muadili). */
export function signLocalUrl(key: string, ttlSec: number): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSec;
  const sig = sign(key, exp);
  return `${env.PUBLIC_API_URL}/files/${key}?exp=${exp}&sig=${sig}`;
}

/** İmzalı URL'in geçerliliğini doğrular (süre + imza). */
export function verifyLocalUrl(key: string, exp: number, sig: string): boolean {
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;
  const expected = Buffer.from(sign(key, exp));
  const provided = Buffer.from(sig);
  return expected.length === provided.length && timingSafeEqual(expected, provided);
}
