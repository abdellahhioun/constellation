import type { FastifyInstance } from 'fastify';
import type { AppContext } from '../context.js';
import { HttpError, notFound, parseInstant, resolveTimeZone } from '../context.js';
import * as repo from '../repo.js';
import { computeStreak } from '../lib/streaks.js';
import { toLocalDate } from '../lib/time.js';

const colorSchema = { type: 'string', pattern: '^#[0-9a-fA-F]{6}$' } as const;

const createSchema = {
  type: 'object',
  required: ['name'],
  additionalProperties: false,
  properties: {
    name: { type: 'string', minLength: 1, maxLength: 80 },
    color: colorSchema,
    glyph: { type: 'string', maxLength: 8 },
    tz: { type: 'string' },
    at: { type: 'string' },
  },
} as const;

const updateSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    name: { type: 'string', minLength: 1, maxLength: 80 },
    color: colorSchema,
    glyph: { type: 'string', maxLength: 8 },
    archived: { type: 'boolean' },
  },
} as const;

const listQuerySchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    tz: { type: 'string' },
    at: { type: 'string' },
    includeArchived: { type: 'boolean' },
  },
} as const;

const PALETTE = ['#8fb8ff', '#c4a7ff', '#7ee0c9', '#ffd48a', '#ff9fb2', '#9fe8ff'];

export function registerHabitRoutes(app: FastifyInstance, ctx: AppContext): void {
  app.get('/api/habits', { schema: { querystring: listQuerySchema } }, async (request) => {
    const query = request.query as { tz?: string; at?: string; includeArchived?: boolean };
    const timeZone = resolveTimeZone(ctx, query.tz);
    const today = toLocalDate(query.at ? parseInstant(query.at, 'at') : ctx.now(), timeZone);
    const habits = repo.listHabits(ctx.db, query.includeArchived === true);

    return {
      today,
      timeZone,
      habits: habits.map((habit) => ({
        ...habit,
        streak: computeStreak(repo.checkInDates(ctx.db, habit.id), today),
      })),
    };
  });

  app.post('/api/habits', { schema: { body: createSchema } }, async (request, reply) => {
    const body = request.body as {
      name: string;
      color?: string;
      glyph?: string;
      tz?: string;
      at?: string;
    };
    const timeZone = resolveTimeZone(ctx, body.tz);
    const today = toLocalDate(body.at ? parseInstant(body.at, 'at') : ctx.now(), timeZone);
    const existing = repo.listHabits(ctx.db, true);
    const color = body.color ?? PALETTE[existing.length % PALETTE.length] ?? '#8fb8ff';

    const habit = repo.createHabit(ctx.db, {
      name: body.name.trim(),
      color,
      glyph: body.glyph ?? '',
      createdAt: ctx.now().toISOString(),
    });

    reply.code(201);
    return {
      today,
      timeZone,
      habit: { ...habit, streak: computeStreak([], today) },
    };
  });

  app.patch('/api/habits/:id', { schema: { body: updateSchema } }, async (request) => {
    const { id } = request.params as { id: string };
    const body = request.body as {
      name?: string;
      color?: string;
      glyph?: string;
      archived?: boolean;
    };
    if (Object.keys(body).length === 0) {
      throw new HttpError(400, 'EMPTY_UPDATE', 'Provide at least one field to update');
    }
    const updated = repo.updateHabit(ctx.db, id, body);
    if (!updated) throw notFound('Habit');
    return { habit: updated };
  });

  app.delete('/api/habits/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    if (!repo.deleteHabit(ctx.db, id)) throw notFound('Habit');
    reply.code(204);
    return null;
  });
}

export function registerSettingsRoutes(app: FastifyInstance, ctx: AppContext): void {
  app.get('/api/settings', async () => ({
    timeZone: repo.getSetting(ctx.db, 'timezone') ?? ctx.defaultTimeZone,
    defaultTimeZone: ctx.defaultTimeZone,
    hasOutboundCalls: true,
    outboundTimeoutMs: ctx.outboundTimeoutMs,
  }));

  app.put(
    '/api/settings',
    {
      schema: {
        body: {
          type: 'object',
          additionalProperties: false,
          properties: { timeZone: { type: 'string' } },
        },
      },
    },
    async (request) => {
      const { timeZone } = request.body as { timeZone?: string };
      if (!timeZone) throw new HttpError(400, 'MISSING_TIME_ZONE', 'timeZone is required');
      const resolved = resolveTimeZone(ctx, timeZone);
      repo.setSetting(ctx.db, 'timezone', resolved);
      return { timeZone: resolved };
    },
  );
}
