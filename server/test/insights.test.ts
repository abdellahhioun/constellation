import { describe, expect, it } from 'vitest';
import {
  buildHabitInsight,
  pickLongestStreak,
  rollingCompletion,
  type HabitTrendPoint,
} from '../src/lib/insights.js';
import { eachDay } from '../src/lib/time.js';

const habit = { id: 'h1', name: 'Meditate', color: '#a8c3a0', glyph: '' };

function trendFrom(dates: string[]): HabitTrendPoint[] {
  const set = new Set(dates);
  return eachDay('2024-03-01', '2024-03-07').map((date) => ({
    date,
    done: set.has(date) ? 1 : 0,
  }));
}

describe('rollingCompletion', () => {
  it('averages the trailing window instead of a single day', () => {
    const trend = trendFrom(['2024-03-01', '2024-03-02', '2024-03-05']);
    const rolling = rollingCompletion(trend, 7, '2024-03-07');

    expect(rolling).toHaveLength(7);
    expect(rolling[0]?.value).toBeCloseTo(1 / 1, 6);
    expect(rolling[1]?.value).toBeCloseTo(2 / 2, 6);
    expect(rolling[2]?.value).toBeCloseTo(2 / 3, 6);
    expect(rolling[6]?.value).toBeCloseTo(3 / 7, 6);
  });

  it('keeps the point date and survives an empty trend', () => {
    expect(rollingCompletion([], 7, '2024-03-07')).toEqual([]);
    const trend = trendFrom([]);
    expect(rollingCompletion(trend, 7, '2024-03-07').map((point) => point.date)).toEqual(
      trend.map((point) => point.date),
    );
  });

  it('treats a one-day window as the raw series', () => {
    const trend = trendFrom(['2024-03-02']);
    expect(rollingCompletion(trend, 1, '2024-03-07')[1]?.value).toBe(1);
    expect(rollingCompletion(trend, 1, '2024-03-07')[2]?.value).toBe(0);
  });
});

describe('buildHabitInsight', () => {
  it('reports the streak, the best run and the windowed total', () => {
    const insight = buildHabitInsight(
      habit,
      ['2024-02-28', '2024-03-05', '2024-03-06', '2024-03-07'],
      {
        today: '2024-03-07',
        from: '2024-03-01',
        trendDays: eachDay('2024-03-01', '2024-03-07'),
        rollingWindow: 7,
      },
    );

    expect(insight.current).toBe(3);
    expect(insight.longest).toBe(3);
    // The February check-in is outside the reported window.
    expect(insight.total).toBe(3);
    expect(insight.completionRate).toBeCloseTo(3 / 7, 6);
    expect(insight.trend).toHaveLength(7);
    expect(insight.rolling.at(-1)?.value).toBeCloseTo(3 / 7, 6);
  });

  it('uses the longer of the current streak and the all-time run', () => {
    const insight = buildHabitInsight(habit, ['2024-01-01', '2024-01-02', '2024-03-07'], {
      today: '2024-03-07',
      from: '2024-03-01',
      trendDays: eachDay('2024-03-01', '2024-03-07'),
      rollingWindow: 7,
    });

    expect(insight.current).toBe(1);
    expect(insight.longest).toBe(2);
  });

  it('returns zeroed rates for a habit with no check-ins', () => {
    const insight = buildHabitInsight(habit, [], {
      today: '2024-03-07',
      from: '2024-03-01',
      trendDays: eachDay('2024-03-01', '2024-03-07'),
      rollingWindow: 7,
    });

    expect(insight.current).toBe(0);
    expect(insight.longest).toBe(0);
    expect(insight.total).toBe(0);
    expect(insight.completionRate).toBe(0);
  });

  it('does not divide by zero when the trend window is empty', () => {
    const insight = buildHabitInsight(habit, ['2024-03-07'], {
      today: '2024-03-07',
      from: '2024-03-01',
      trendDays: [],
      rollingWindow: 7,
    });

    expect(insight.completionRate).toBe(0);
    expect(insight.rolling).toEqual([]);
  });
});

describe('pickLongestStreak', () => {
  it('reports the habit with the longest run', () => {
    const histories = new Map([
      ['h1', ['2024-03-01', '2024-03-02']],
      ['h2', ['2024-03-01', '2024-03-02', '2024-03-03', '2024-03-04']],
    ]);
    const best = pickLongestStreak(
      [
        { id: 'h1', name: 'Meditate' },
        { id: 'h2', name: 'Read' },
      ],
      histories,
    );

    expect(best).toEqual({ habitId: 'h2', habitName: 'Read', length: 4, end: '2024-03-04' });
  });

  it('keeps the first habit on a tie', () => {
    const histories = new Map([
      ['h1', ['2024-03-01', '2024-03-02']],
      ['h2', ['2024-03-03', '2024-03-04']],
    ]);
    const best = pickLongestStreak(
      [
        { id: 'h1', name: 'Meditate' },
        { id: 'h2', name: 'Read' },
      ],
      histories,
    );

    expect(best.habitId).toBe('h1');
    expect(best.length).toBe(2);
  });

  it('returns the empty record when nothing is checked', () => {
    expect(pickLongestStreak([{ id: 'h1', name: 'Meditate' }], new Map())).toEqual({
      habitId: null,
      habitName: null,
      length: 0,
      end: null,
    });
  });
});
