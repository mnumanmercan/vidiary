import type { FastifyInstance } from 'fastify';
import { MAX_DURATION_SEC } from '@vidieary/shared';
import { isDbConnected } from '../db/mongo.js';

export async function healthRoutes(app: FastifyInstance): Promise<void> {
  app.get('/health', async () => ({
    status: 'ok',
    uptimeSec: Math.round(process.uptime()),
    db: isDbConnected() ? 'connected' : 'disconnected',
    maxDurationSec: MAX_DURATION_SEC,
    timestamp: new Date().toISOString(),
  }));
}
