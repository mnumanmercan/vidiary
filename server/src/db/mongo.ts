import mongoose from 'mongoose';
import type { FastifyBaseLogger } from 'fastify';
import { env } from '../config/env.js';

mongoose.set('strictQuery', true);

export function isDbConnected(): boolean {
  return mongoose.connection.readyState === 1;
}

/**
 * Mongo'ya bağlanır.
 * - Geliştirmede Mongo ayakta değilse uygulama ÇÖKMEZ; uyarı loglar ve devam eder
 *   (/health durumu raporlar).
 * - Üretimde ilk bağlantı başarısızsa hızlı başarısız olur (process.exit).
 */
export async function connectMongo(log: FastifyBaseLogger): Promise<void> {
  mongoose.connection.on('error', (err: unknown) => {
    log.error({ err: err instanceof Error ? err.message : String(err) }, 'MongoDB hatası');
  });
  mongoose.connection.on('disconnected', () => log.warn('MongoDB bağlantısı koptu'));
  mongoose.connection.on('reconnected', () => log.info('MongoDB yeniden bağlandı'));

  try {
    await mongoose.connect(env.MONGO_URI, {
      serverSelectionTimeoutMS: 5000,
      // Geliştirmede indexleri (örn. {userId,date} unique) otomatik kur; üretimde kapalı.
      autoIndex: env.NODE_ENV !== 'production',
    });
    log.info('MongoDB bağlandı');
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (env.NODE_ENV === 'production') {
      log.error({ err: message }, 'MongoDB bağlantısı başarısız — üretimde çıkılıyor');
      process.exit(1);
    }
    log.warn({ err: message }, 'MongoDB bağlantısı başarısız — DB olmadan devam ediliyor (geliştirme)');
  }
}
