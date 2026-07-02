import Fastify, {
  type FastifyError,
  type FastifyInstance,
  type FastifyReply,
  type FastifyRequest,
} from 'fastify';
import cors from '@fastify/cors';
import fastifyJwt from '@fastify/jwt';
import fastifyMultipart from '@fastify/multipart';
import { env } from './config/env.js';
import { AppError } from './lib/errors.js';
import { authRoutes } from './routes/auth.js';
import { entriesRoutes } from './routes/entries.js';
import { filesRoutes } from './routes/files.js';
import { healthRoutes } from './routes/health.js';
import { statsRoutes } from './routes/stats.js';

/** Fastify uygulamasını kurar (test edilebilirlik için listen'den ayrı). */
export function buildApp(): FastifyInstance {
  const app = Fastify({
    logger: {
      level: env.NODE_ENV === 'production' ? 'info' : 'debug',
    },
  });

  app.register(cors, {
    origin: env.CORS_ORIGIN === '*' ? true : env.CORS_ORIGIN.split(',').map((o) => o.trim()),
  });

  app.register(fastifyJwt, { secret: env.JWT_SECRET });
  app.register(fastifyMultipart, {
    limits: { fileSize: 200 * 1024 * 1024, files: 1, fields: 10 },
  });

  app.decorate(
    'authenticate',
    async function (request: FastifyRequest, _reply: FastifyReply): Promise<void> {
      try {
        await request.jwtVerify();
      } catch {
        throw new AppError('UNAUTHORIZED', 401, 'Oturum gerekli.');
      }
    },
  );

  // Tutarlı hata response formatı: { error: { code, message } }
  app.setErrorHandler((err: FastifyError, request, reply) => {
    if (err instanceof AppError) {
      reply.code(err.status).send({ error: { code: err.code, message: err.message } });
      return;
    }
    const status = err.statusCode ?? 500;
    if (status >= 500) request.log.error(err);
    reply.code(status).send({
      error: {
        code: status === 401 ? 'UNAUTHORIZED' : 'INTERNAL',
        message: status >= 500 ? 'Sunucu hatası.' : err.message,
      },
    });
  });

  app.register(healthRoutes);
  app.register(authRoutes);
  app.register(entriesRoutes);
  app.register(filesRoutes);
  app.register(statsRoutes);

  return app;
}
