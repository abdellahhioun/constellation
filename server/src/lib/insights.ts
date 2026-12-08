import { computeStreak, longestRun } from './streaks.js';
import { diffDays } from './time.js';

/**
 * Streak-shaped insights for the stats endpoint. Extracted from the route so the
 * numbers have one owner and can be unit-tested without an HTTP layer.
 */

export interface HabitTrendPoint {
  date: string;
  done: number;
}

export interface HabitRollingPoint {
  date: string;
  value: number;
}

export interface HabitInsight {
  id: string;
  name: string;
  color: string;
  glyph: string;
  current: number;
  longest: number;
  total: number;
  completionRate: number;
  trend: HabitTrendPoint[];
  rolling: HabitRollingPoint[];
}

export interface HabitInsightOptions {
  today: string;
  /** Start of the reported window: `total` only counts check-ins from here. */
  from: string;
  trendDays: string[];
  rollingWindow: number;
}

export interface LongestStreak {
  habitId: string | null;
  habitName: string | null;
  length: number;
  end: string | null;
}

export const EMPTY_LONGEST: LongestStreak = {
  habitId: null,
  habitName: null,
  length: 0,
  end: null,
};

/**
 * Rolling completion over the trailing window, so the chart reads as a trend and
 * not a barcode.
 */
export function rollingCompletion(
  trend: HabitTrendPoint[],
  window: number,
  today: string,
): HabitRollingPoint[] {
  return trend.map((_, index) => {
    const slice = trend.slice(Math.max(0, index - window + 1), index + 1);
    const hits = slice.reduce((sum, point) => sum + point.done, 0);
    return { date: trend[index]?.date ?? today, value: hits / slice.length };
  });
}

export function buildHabitInsight(
  habit: { id: string; name: string; color: string; glyph: string },
  dates: string[],
  options: HabitInsightOptions,
): HabitInsight {
  const { today, from, trendDays, rollingWindow } = options;
  const streak = computeStreak(dates, today);
  const history = longestRun(dates);
  const dateSet = new Set(dates);
  const trend: HabitTrendPoint[] = trendDays.map((date) => ({
    date,
    done: dateSet.has(date) ? 1 : 0,
  }));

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
    rolling: rollingCompletion(trend, rollingWindow, today),
  };
}

/** Strictly-greater comparison: the first habit wins a tie, as before. */
export function pickLongestStreak(
  habits: Array<{ id: string; name: string }>,
  histories: Map<string, string[]>,
): LongestStreak {
  let best: LongestStreak = { ...EMPTY_LONGEST };

  for (const habit of habits) {
    const history = longestRun(histories.get(habit.id) ?? []);
    if (history.length > best.length) {
      best = {
        habitId: habit.id,
        habitName: habit.name,
        length: history.length,
        end: history.end,
      };
    }
  }

  return best;
}
