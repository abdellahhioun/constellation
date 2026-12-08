import { addDays, diffDays, isValidLocalDate } from './time.js';

export interface StreakSummary {
  /** Consecutive days up to today, or up to yesterday if today is not checked yet. */
  current: number;
  /** Longest consecutive run ever recorded. */
  longest: number;
  /** Most recent check-in date, `null` when the habit has never been checked. */
  lastCheckIn: string | null;
  checkedToday: boolean;
  /** The streak is alive but today is still unchecked — the user can still lose it. */
  atRisk: boolean;
}

export const EMPTY_STREAK: StreakSummary = {
  current: 0,
  longest: 0,
  lastCheckIn: null,
  checkedToday: false,
  atRisk: false,
};

/**
 * Normalise raw check-in dates: drop malformed values, dedupe, sort ascending.
 * Malformed rows can only come from a corrupted db, so we skip rather than
 * blow up the whole sky.
 */
export function normalizeCheckInDates(dates: Iterable<string>): string[] {
  const set = new Set<string>();
  for (const raw of dates) {
    if (typeof raw !== 'string') continue;
    if (!isValidLocalDate(raw)) continue;
    set.add(raw);
  }
  return [...set].sort();
}

/**
 * Streak maths on civil dates.
 *
 * - `current` is the run ending today, or ending yesterday when today has not
 *   been checked yet (a grace day: the user still has all day to keep it).
 * - future-dated check-ins are ignored so a clock skew cannot inflate a streak.
 * - DST and month/year boundaries are irrelevant here because we only ever add
 *   calendar days, never 24h blocks.
 */
export function computeStreak(rawDates: readonly string[], today: string): StreakSummary {
  if (!isValidLocalDate(today)) {
    throw new RangeError(`Invalid local date (expected YYYY-MM-DD): ${today}`);
  }

  const dates = normalizeCheckInDates(rawDates).filter((d) => diffDays(d, today) >= 0);
  if (dates.length === 0) {
    return { ...EMPTY_STREAK };
  }

  const set = new Set(dates);
  const lastCheckIn = dates[dates.length - 1] ?? null;
  const checkedToday = set.has(today);

  let current = 0;
  let cursor = checkedToday ? today : addDays(today, -1);
  while (set.has(cursor)) {
    current += 1;
    cursor = addDays(cursor, -1);
  }

  let longest = 1;
  let run = 1;
  for (let i = 1; i < dates.length; i += 1) {
    const previous = dates[i - 1];
    const currentDate = dates[i];
    if (previous === undefined || currentDate === undefined) continue;
    run = diffDays(previous, currentDate) === 1 ? run + 1 : 1;
    if (run > longest) longest = run;
  }

  return {
    current,
    longest: Math.max(longest, current),
    lastCheckIn,
    checkedToday,
    atRisk: !checkedToday && current > 0,
  };
}

/** Longest streak in a set of dates, plus the day it ended (handy for stats labels). */
export function longestRun(dates: readonly string[]): { length: number; end: string | null } {
  const sorted = normalizeCheckInDates(dates);
  let best = 0;
  let bestEnd: string | null = null;
  let run = 0;
  for (let i = 0; i < sorted.length; i += 1) {
    const currentDate = sorted[i];
    if (currentDate === undefined) continue;
    const previous = sorted[i - 1];
    run = previous !== undefined && diffDays(previous, currentDate) === 1 ? run + 1 : 1;
    if (run > best) {
      best = run;
      bestEnd = currentDate;
    }
  }
  return { length: best, end: bestEnd };
}
