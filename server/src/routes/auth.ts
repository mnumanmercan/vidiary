import type { FastifyInstance } from 'fastify';
import { type AuthResponse, LoginInputSchema, RegisterInputSchema } from '@vidieary/shared';
import type { ZodError } from 'zod';
import { authService } from '../services/authService.js';
import { AppError } from '../lib/errors.js';

function firstIssue(error: ZodError): string {
  return error.issues[0]?.message ?? 'Geçersiz veri.';
}

export async function authRoutes(app: FastifyInstance): Promise<void> {
  app.post('/auth/register', async (request, reply) => {
    const parsed = RegisterInputSchema.safeParse(request.body);
    if (!parsed.success) throw new AppError('VALIDATION', 400, firstIssue(parsed.error));

    const user = await authService.register(parsed.data);
    const token = app.jwt.sign({ sub: user.id });
    reply.code(201).send({ token, user } satisfies AuthResponse);
  });

  app.post('/auth/login', async (request, reply) => {
    const parsed = LoginInputSchema.safeParse(request.body);
    if (!parsed.success) throw new AppError('VALIDATION', 400, firstIssue(parsed.error));

    const user = await authService.login(parsed.data);
    const token = app.jwt.sign({ sub: user.id });
    reply.send({ token, user } satisfies AuthResponse);
  });

  app.get('/auth/me', { preHandler: app.authenticate }, async (request) => {
    return authService.getById(request.user.sub);
  });
}
