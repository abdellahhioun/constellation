import { describe, expect, it } from 'vitest';
import { computeStreak, longestRun, normalizeCheckInDates } from '../src/lib/streaks.js';

describe('computeStreak', () => {
  it('returns an empty summary for a habit that has never been checked', () => {
    expect(computeStreak([], '2025-06-15')).toEqual({
      current: 0,
      longest: 0,
      lastCheckIn: null,
      checkedToday: false,
      atRisk: false,
    });
  });

  it('counts a run ending today', () => {
    const streak = computeStreak(['2025-06-13', '2025-06-14', '2025-06-15'], '2025-06-15');
    expect(streak).toMatchObject({ current: 3, longest: 3, checkedToday: true, atRisk: false });
  });

  it('keeps yesterday’s streak alive when today is still unchecked', () => {
    const streak = computeStreak(['2025-06-12', '2025-06-13', '2025-06-14'], '2025-06-15');
    expect(streak).toMatchObject({ current: 3, checkedToday: false, atRisk: true });
    expect(streak.lastCheckIn).toBe('2025-06-14');
  });

  it('breaks the current streak after a missed day', () => {
    const streak = computeStreak(['2025-06-10', '2025-06-11', '2025-06-13'], '2025-06-15');
    expect(streak.current).toBe(0);
    expect(streak.longest).toBe(2);
    expect(streak.atRisk).toBe(false);
  });

  it('remembers a long run that is already over', () => {
    const streak = computeStreak(['2025-06-01', '2025-06-02', '2025-06-03', '2025-06-04'], '2025-06-15');
    expect(streak).toMatchObject({ current: 0, longest: 4 });
  });

  it('ignores duplicate check-ins', () => {
    const streak = computeStreak(
      ['2025-06-15', '2025-06-15', '2025-06-14', '2025-06-14', '2025-06-13'],
      '2025-06-15',
    );
    expect(streak.current).toBe(3);
    expect(streak.longest).toBe(3);
  });

  it('ignores future-dated check-ins so a clock skew cannot inflate the streak', () => {
    const streak = computeStreak(['2025-06-15', '2025-06-16', '2025-06-17'], '2025-06-15');
    expect(streak).toMatchObject({ current: 1, longest: 1, lastCheckIn: '2025-06-15' });
  });

  it('skips malformed dates instead of throwing', () => {
    const streak = computeStreak(['2025-06-15', 'oops', '', '2025-02-30'], '2025-06-15');
    expect(streak.current).toBe(1);
  });

  describe('the calendar edges', () => {
    it('counts a streak across spring-forward as consecutive days', () => {
      // 2025-03-09 in America/New_York is only 23 hours long.
      const streak = computeStreak(
        ['2025-03-07', '2025-03-08', '2025-03-09', '2025-03-10'],
        '2025-03-10',
      );
      expect(streak.current).toBe(4);
      expect(streak.longest).toBe(4);
    });

    it('counts a streak across fall-back as consecutive days', () => {
      // 2025-11-02 in America/New_York is 25 hours long.
      const streak = computeStreak(
        ['2025-11-01', '2025-11-02', '2025-11-03'],
        '2025-11-03',
      );
      expect(streak.current).toBe(3);
    });

    it('counts a streak across a month end', () => {
      const streak = computeStreak(
        ['2025-01-29', '2025-01-30', '2025-01-31', '2025-02-01'],
        '2025-02-01',
      );
      expect(streak.current).toBe(4);
    });

    it('counts a streak across a year end', () => {
      const streak = computeStreak(
        ['2025-12-30', '2025-12-31', '2026-01-01'],
        '2026-01-01',
      );
      expect(streak.current).toBe(3);
      expect(streak.longest).toBe(3);
    });

    it('counts a streak across a leap day', () => {
      const streak = computeStreak(
        ['2024-02-28', '2024-02-29', '2024-03-01'],
        '2024-03-01',
      );
      expect(streak.current).toBe(3);
    });

    it('separates 2025-02-28 → 2025-03-01 (consecutive) from the 2024 leap-year gap', () => {
      // 2025 has no 29 February, so these two dates ARE consecutive.
      expect(computeStreak(['2025-02-28', '2025-03-01'], '2025-03-01').current).toBe(2);
      // In 2024 they are not: 2024-02-29 exists and was skipped, so today stands alone.
      const leapGap = computeStreak(['2024-02-28', '2024-03-01'], '2024-03-01');
      expect(leapGap.current).toBe(1);
      expect(leapGap.longest).toBe(1);
    });

    it('counts a run across the 2026 Paris switches, year end and short February', () => {
      // 2026-03-29 is 23 hours long and 2026-10-25 is 25 hours long in Europe/Paris.
      expect(
        computeStreak(['2026-03-27', '2026-03-28', '2026-03-29', '2026-03-30'], '2026-03-30')
          .current,
      ).toBe(4);
      expect(
        computeStreak(['2026-10-24', '2026-10-25', '2026-10-26'], '2026-10-26').current,
      ).toBe(3);
      expect(computeStreak(['2026-12-30', '2026-12-31', '2027-01-01'], '2027-01-01').current).toBe(
        3,
      );
      // 2026 has 28 February, so these two are consecutive.
      expect(computeStreak(['2026-02-28', '2026-03-01'], '2026-03-01').current).toBe(2);
    });
  });

  it('rejects an impossible "today" instead of producing nonsense', () => {
    expect(() => computeStreak([], '2025-02-30')).toThrow(/Invalid local date/);
  });
});

describe('longestRun', () => {
  it('finds the longest run and the day it ended', () => {
    expect(
      longestRun(['2025-01-01', '2025-01-02', '2025-01-03', '2025-01-10', '2025-01-11']),
    ).toEqual({ length: 3, end: '2025-01-03' });
  });

  it('handles a single day and an empty history', () => {
    expect(longestRun(['2025-05-05'])).toEqual({ length: 1, end: '2025-05-05' });
    expect(longestRun([])).toEqual({ length: 0, end: null });
  });
});

describe('normalizeCheckInDates', () => {
  it('dedupes and sorts', () => {
    expect(normalizeCheckInDates(['2025-06-15', '2025-06-13', '2025-06-15'])).toEqual([
      '2025-06-13',
      '2025-06-15',
    ]);
  });
});
