import type { FastifyInstance } from 'fastify';
import { entryRepo } from '../repositories/entryRepo.js';
import { computeStreak } from '../services/statsService.js';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function serverToday(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function statsRoutes(app: FastifyInstance): Promise<void> {
  app.get('/stats/streak', { preHandler: app.authenticate }, async (request) => {
    // "Bugün" kullanıcının yerel günüdür; client gönderir, yoksa server UTC'si.
    const q = (request.query as { today?: string }).today;
    const today = q && DATE_RE.test(q) ? q : serverToday();
    const dates = await entryRepo.listDatesByUser(request.user.sub);
    return computeStreak(dates, today);
  });
}
