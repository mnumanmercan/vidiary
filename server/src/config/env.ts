import { z } from 'zod';
import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

// .env repo kökünde durur; server farklı bir cwd'den çalıştırıldığında (örn.
// `pnpm --filter @vidieary/server dev`, cwd=server/) bulunabilmesi için
// dosya konumuna göre çözülür: server/src/config -> repo kökü.
dotenv.config({ path: resolve(dirname(fileURLToPath(import.meta.url)), '../../../.env') });

/**
 * Tüm ortam değişkenleri tek yerde, zod ile doğrulanır.
 * Eksik/yanlış değerler uygulamayı erken ve net bir hatayla durdurur.
 * Geliştirme için makul varsayılanlar verilir; üretimde .env zorunludur.
 */
const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  HOST: z.string().default('0.0.0.0'),
  MONGO_URI: z.string().default('mongodb://127.0.0.1:27017/vidieary'),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  JWT_SECRET: z.string().min(1).default('dev-insecure-secret-change-me'),
  STORAGE_DRIVER: z.enum(['local', 'r2']).default('local'),
  TRANSCRIPTION_MODEL: z.string().default('gpt-4o-mini-transcribe'),
  OPENAI_API_KEY: z.string().default(''),
  OPENAI_BASE_URL: z.string().default('https://api.openai.com/v1'),

  // Yükleme + dosya servisi (Faz 3)
  UPLOAD_DIR: z.string().default('uploads'),
  PUBLIC_API_URL: z.string().default('http://localhost:3000'),
  FILE_URL_TTL_SEC: z.coerce.number().int().positive().default(3600),

  // Cloudflare R2 (STORAGE_DRIVER=r2 olduğunda)
  R2_ACCOUNT_ID: z.string().default(''),
  R2_ACCESS_KEY_ID: z.string().default(''),
  R2_SECRET_ACCESS_KEY: z.string().default(''),
  R2_BUCKET: z.string().default(''),
  R2_ENDPOINT: z.string().default(''),
});

export type Env = z.infer<typeof EnvSchema>;

const parsed = EnvSchema.safeParse(process.env);
if (!parsed.success) {
  // eslint-disable-next-line no-console
  console.error('❌ Geçersiz ortam değişkenleri:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env: Env = parsed.data;
