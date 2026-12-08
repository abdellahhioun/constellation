import type { FastifyInstance } from 'fastify';
import type { AppContext } from '../context.js';
import { parseInstant, resolveTimeZone } from '../context.js';
import * as repo from '../repo.js';
import { computeStreak, longestRun } from '../lib/streaks.js';
import { addDays, diffDays, eachDay, toLocalDate } from '../lib/time.js';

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

    const perHabit = habits.map((habit) => {
      const dates = byHabit.get(habit.id) ?? [];
      const streak = computeStreak(dates, today);
      const history = longestRun(dates);
      const trendDays = eachDay(addDays(today, -(TREND_DAYS - 1)), today);
      const dateSet = new Set(dates);
      const trend = trendDays.map((date) => ({ date, done: dateSet.has(date) ? 1 : 0 }));

      // 7-day rolling completion rate, so the chart reads as a trend and not a barcode.
      const rolling = trend.map((_, index) => {
        const slice = trend.slice(Math.max(0, index - ROLLING_WINDOW + 1), index + 1);
        const hits = slice.reduce((sum, point) => sum + point.done, 0);
        return { date: trend[index]?.date ?? today, value: hits / slice.length };
      });

      return {
        id: habit.id,
        name: habit.name,
        color: habit.color,
        glyph: habit.glyph,
        current: streak.current,
        longest: Math.max(streak.longest, history.length),
        total: dates.filter((date) => diffDays(from, date) >= 0).length,
        completionRate: trendDays.length
          ? trend.reduce((sum, point) => sum + point.done, 0) / trendDays.length
          : 0,
        trend,
        rolling,
      };
    });

    let best: { habitId: string | null; habitName: string | null; length: number; end: string | null } = {
      habitId: null,
      habitName: null,
      length: 0,
      end: null,
    };
    for (const habit of perHabit) {
      const history = longestRun(byHabit.get(habit.id) ?? []);
      if (history.length > best.length) {
        best = { habitId: habit.id, habitName: habit.name, length: history.length, end: history.end };
      }
    }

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
