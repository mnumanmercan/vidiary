import type { FastifyInstance } from 'fastify';
import { CreateEntryMetaSchema } from '@vidieary/shared';
import { AppError } from '../lib/errors.js';
import { entryService } from '../services/entryService.js';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function entriesRoutes(app: FastifyInstance): Promise<void> {
  // Bugünün entry'si (kayıt sayfası girişinde one-per-day kontrolü için)
  app.get('/entries/today', { preHandler: app.authenticate }, async (request) => {
    const date = (request.query as { date?: string }).date;
    if (!date || !DATE_RE.test(date)) {
      throw new AppError('VALIDATION', 400, 'Geçerli bir date (YYYY-MM-DD) gerekli.');
    }
    return { entry: await entryService.getToday(request.user.sub, date) };
  });

  // Tüm entry özetleri (takvim/streak için)
  app.get('/entries', { preHandler: app.authenticate }, async (request) => {
    return { entries: await entryService.list(request.user.sub) };
  });

  // Tek entry
  app.get('/entries/:id', { preHandler: app.authenticate }, async (request) => {
    const { id } = request.params as { id: string };
    return entryService.getById(request.user.sub, id);
  });

  // İmzalı geçici video URL'i
  app.get('/entries/:id/video-url', { preHandler: app.authenticate }, async (request) => {
    const { id } = request.params as { id: string };
    return entryService.getVideoUrl(request.user.sub, id);
  });

  // Video yükle + entry oluştur (multipart). one-per-day backend'de zorlanır.
  app.post('/entries', { preHandler: app.authenticate }, async (request, reply) => {
    let fileBuffer: Buffer | null = null;
    let mimeType = '';
    const fields: Record<string, string> = {};

    for await (const part of request.parts()) {
      if (part.type === 'file') {
        if (part.fieldname === 'video') {
          fileBuffer = await part.toBuffer();
          mimeType = part.mimetype;
        } else {
          await part.toBuffer(); // bilinmeyen dosya alanını tüket
        }
      } else {
        fields[part.fieldname] = String(part.value);
      }
    }

    if (!fileBuffer) throw new AppError('VALIDATION', 400, "'video' dosya alanı gerekli.");

    const parsed = CreateEntryMetaSchema.safeParse({
      date: fields.date,
      durationSec: Number(fields.durationSec),
      pausedOnce: fields.pausedOnce === 'true',
    });
    if (!parsed.success) {
      throw new AppError('VALIDATION', 400, parsed.error.issues[0]?.message ?? 'Geçersiz veri.');
    }

    const entry = await entryService.create(request.user.sub, parsed.data, {
      buffer: fileBuffer,
      mimeType,
    });
    reply.code(201).send(entry);
  });
}
