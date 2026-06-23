import { createReadStream, existsSync, statSync } from 'node:fs';
import type { FastifyInstance } from 'fastify';
import { AppError } from '../lib/errors.js';
import { localFilePath, verifyLocalUrl } from '../storage/localFiles.js';

function contentTypeFromKey(key: string): string {
  if (key.endsWith('.mp4')) return 'video/mp4';
  if (key.endsWith('.webm')) return 'video/webm';
  return 'application/octet-stream';
}

/**
 * Yerel disk sürücüsü için imzalı dosya servisi (R2 signed URL muadili).
 * STORAGE_DRIVER=r2 iken kullanılmaz ama kayıtlı kalması zararsızdır.
 */
export async function filesRoutes(app: FastifyInstance): Promise<void> {
  app.get('/files/*', async (request, reply) => {
    const key = (request.params as Record<string, string>)['*'];
    const { exp, sig } = request.query as { exp?: string; sig?: string };

    if (!key || !exp || !sig || !verifyLocalUrl(key, Number(exp), sig)) {
      throw new AppError('FORBIDDEN', 403, 'Geçersiz veya süresi dolmuş bağlantı.');
    }

    const path = localFilePath(key);
    if (!existsSync(path)) throw new AppError('NOT_FOUND', 404, 'Dosya bulunamadı.');

    reply.header('Content-Type', contentTypeFromKey(key));
    reply.header('Content-Length', statSync(path).size);
    reply.header('Cache-Control', 'private, max-age=3600');
    return reply.send(createReadStream(path));
  });
}
