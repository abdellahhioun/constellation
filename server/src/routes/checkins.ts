import type { FastifyInstance } from 'fastify';
import type { AppContext } from '../context.js';
import { HttpError, notFound, parseInstant, resolveTimeZone } from '../context.js';
import * as repo from '../repo.js';
import { computeStreak } from '../lib/streaks.js';
import { isValidLocalDate, toLocalDate } from '../lib/time.js';

const createSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    date: { type: 'string' },
    at: { type: 'string' },
    tz: { type: 'string' },
  },
} as const;

export function registerCheckInRoutes(app: FastifyInstance, ctx: AppContext): void {
  app.get('/api/habits/:id/checkins', async (request) => {
    const { id } = request.params as { id: string };
    const habit = repo.getHabit(ctx.db, id);
    if (!habit) throw notFound('Habit');

    const query = request.query as { from?: string; to?: string };
    for (const field of ['from', 'to'] as const) {
      const value = query[field];
      if (value !== undefined && !isValidLocalDate(value)) {
        throw new HttpError(400, 'INVALID_DATE', `${field} must be a local date (YYYY-MM-DD)`);
      }
    }

    return { habitId: id, dates: repo.checkInDates(ctx.db, id, { from: query.from, to: query.to }) };
  });

  /**
   * Check in for a day. With no body the day is "today" in the user's zone;
   * an explicit `at` is converted to the local civil date, which is what makes
   * the 23:59 / 00:00 boundary behave.
   */
  app.post(
    '/api/habits/:id/checkins',
    { schema: { body: createSchema } },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const habit = repo.getHabit(ctx.db, id);
      if (!habit) throw notFound('Habit');

      const body = (request.body ?? {}) as { date?: string; at?: string; tz?: string };
      const timeZone = resolveTimeZone(ctx, body.tz);

      let localDate: string;
      if (body.date !== undefined) {
        if (!isValidLocalDate(body.date)) {
          throw new HttpError(400, 'INVALID_DATE', 'date must be a local date (YYYY-MM-DD)');
        }
        localDate = body.date;
      } else {
        const instant = body.at ? parseInstant(body.at, 'at') : ctx.now();
        localDate = toLocalDate(instant, timeZone);
      }

      const created = repo.addCheckIn(ctx.db, id, localDate, ctx.now().toISOString());
      reply.code(created ? 201 : 200);
      return {
        habitId: id,
        date: localDate,
        created,
        timeZone,
        streak: computeStreak(repo.checkInDates(ctx.db, id), toLocalDate(ctx.now(), timeZone)),
      };
    },
  );

  app.delete('/api/habits/:id/checkins/:date', async (request, reply) => {
    const { id, date } = request.params as { id: string; date: string };
    const habit = repo.getHabit(ctx.db, id);
    if (!habit) throw notFound('Habit');
    if (!isValidLocalDate(date)) {
      throw new HttpError(400, 'INVALID_DATE', 'date must be a local date (YYYY-MM-DD)');
    }
    if (!repo.removeCheckIn(ctx.db, id, date)) throw notFound('Check-in');
    reply.code(204);
    return null;
  });
}
