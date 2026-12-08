import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import { createDb, type Db } from './db.js';
import { HttpError, type AppContext } from './context.js';
import { InvalidLocalDateError, InvalidTimeZoneError } from './lib/time.js';
import { registerHabitRoutes, registerSettingsRoutes } from './routes/habits.js';
import { registerCheckInRoutes } from './routes/checkins.js';
import { registerStatsRoutes } from './routes/stats.js';
import { registerMetaRoutes } from './routes/meta.js';

export interface BuildAppOptions {
  db?: Db;
  now?: () => Date;
  defaultTimeZone?: string;
  outboundTimeoutMs?: number;
  logger?: boolean;
}

function systemTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return 'UTC';
  }
}

export async function buildApp(options: BuildAppOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({ logger: options.logger ?? false });

  const ctx: AppContext = {
    db: options.db ?? createDb(':memory:'),
    now: options.now ?? (() => new Date()),
    defaultTimeZone: options.defaultTimeZone ?? systemTimeZone(),
    outboundTimeoutMs: options.outboundTimeoutMs ?? 3_000,
  };

  await app.register(cors, { origin: true });

  // A body-less DELETE with `content-type: application/json` is common (curl,
  // fetch wrappers). Treat an empty payload as no body instead of erroring, and
  // keep malformed JSON a 400 rather than a 500.
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (_request, body, done) => {
    const text = typeof body === 'string' ? body.trim() : '';
    if (text.length === 0) {
      done(null, undefined);
      return;
    }
    try {
      done(null, JSON.parse(text));
    } catch {
      const error = new Error('Malformed JSON body') as Error & { statusCode: number };
      error.statusCode = 400;
      done(error, undefined);
    }
  });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof HttpError) {
      return reply.code(error.statusCode).send({
        error: { code: error.code, message: error.message },
      });
    }
    if (error instanceof InvalidTimeZoneError) {
      return reply.code(400).send({
        error: { code: 'INVALID_TIME_ZONE', message: error.message },
      });
    }
    if (error instanceof InvalidLocalDateError) {
      return reply.code(400).send({
        error: { code: 'INVALID_DATE', message: error.message },
      });
    }
    const asError = error as { validation?: unknown; message?: string; statusCode?: number };
    if (asError.validation) {
      return reply.code(400).send({
        error: { code: 'VALIDATION_ERROR', message: asError.message ?? 'Invalid request' },
      });
    }
    if (asError.statusCode === 400) {
      return reply.code(400).send({
        error: { code: 'BAD_REQUEST', message: asError.message ?? 'Invalid request' },
      });
    }
    request.log.error({ err: error }, 'unhandled route error');
    return reply.code(500).send({
      error: { code: 'INTERNAL', message: 'Something went wrong on the server' },
    });
  });

  app.setNotFoundHandler((request, reply) =>
    reply.code(404).send({
      error: { code: 'NOT_FOUND', message: `No route for ${request.method} ${request.url}` },
    }),
  );

  app.get('/api/health', async () => {
    const row = ctx.db.prepare('SELECT 1 AS ok').get() as { ok: number } | undefined;
    return {
      ok: row?.ok === 1,
      service: 'constellation',
      now: ctx.now().toISOString(),
      timeZone: ctx.defaultTimeZone,
    };
  });

  registerHabitRoutes(app, ctx);
  registerSettingsRoutes(app, ctx);
  registerCheckInRoutes(app, ctx);
  registerStatsRoutes(app, ctx);
  registerMetaRoutes(app, ctx);

  app.addHook('onClose', async () => {
    if (ctx.db.open) ctx.db.close();
  });

  return app;
}
