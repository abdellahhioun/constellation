import type { FastifyInstance } from 'fastify';
import type { AppContext } from '../context.js';
import { parseInstant, resolveTimeZone } from '../context.js';
import * as repo from '../repo.js';
import { buildHabitInsight, pickLongestStreak } from '../lib/insights.js';
import { addDays, eachDay, toLocalDate } from '../lib/time.js';

const statsSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    tz: { type: 'string' },
    at: { type: 'string' },
    days: { type: 'integer', minimum: 7, maximum: 730 },
  },
} as const;

const TREND_DAYS = 30;
const ROLLING_WINDOW = 7;

export function registerStatsRoutes(app: FastifyInstance, ctx: AppContext): void {
  app.get('/api/stats', { schema: { querystring: statsSchema } }, async (request) => {
    const query = request.query as { tz?: string; at?: string; days?: number };
    const timeZone = resolveTimeZone(ctx, query.tz);
    const today = toLocalDate(query.at ? parseInstant(query.at, 'at') : ctx.now(), timeZone);
    const windowDays = query.days ?? 182;
    const from = addDays(today, -(windowDays - 1));

    const habits = repo.listHabits(ctx.db);
    const byHabit = repo.checkInDatesByHabit(ctx.db, { from: addDays(today, -Math.max(windowDays, TREND_DAYS) - 1), to: today });
    const counts = repo.checkInCountsByDay(ctx.db, { from, to: today });
    const days = eachDay(from, today);

    const heatmap = days.map((date) => ({
      date,
      count: counts.get(date) ?? 0,
    }));

    const trendDays = eachDay(addDays(today, -(TREND_DAYS - 1)), today);

    const perHabit = habits.map((habit) =>
      buildHabitInsight(habit, byHabit.get(habit.id) ?? [], {
        today,
        from,
        trendDays,
        rollingWindow: ROLLING_WINDOW,
      }),
    );

    const best = pickLongestStreak(habits, byHabit);

    const activeDays = heatmap.filter((day) => day.count > 0).length;

    return {
      today,
      timeZone,
      range: { from, to: today, days: days.length },
      longestStreak: best,
      summary: {
        habits: habits.length,
        activeDays,
        completionRate: habits.length
          ? perHabit.reduce((sum, habit) => sum + habit.completionRate, 0) / habits.length
          : 0,
        checkIns: heatmap.reduce((sum, day) => sum + day.count, 0),
      },
      heatmap,
      habits: perHabit,
    };
  });
}
