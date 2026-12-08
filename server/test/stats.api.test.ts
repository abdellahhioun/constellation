import { describe, expect, it } from 'vitest';
import { checkIn, createHabit, makeTestApp } from './helpers.js';

interface StatsBody {
  today: string;
  range: { from: string; to: string; days: number };
  longestStreak: { habitId: string | null; length: number; end: string | null };
  summary: { habits: number; activeDays: number; checkIns: number; completionRate: number };
  heatmap: { date: string; count: number }[];
  habits: {
    id: string;
    name: string;
    current: number;
    longest: number;
    total: number;
    trend: { date: string; done: number }[];
    rolling: { date: string; value: number }[];
  }[];
}

describe('GET /api/stats', () => {
  it('returns a heatmap window, the longest streak and per-habit trends', async () => {
    const { app } = await makeTestApp({ now: '2025-06-15T12:00:00.000Z' });
    const writing = await createHabit(app, 'Writing');
    const running = await createHabit(app, 'Running');

    for (const date of ['2025-06-09', '2025-06-10', '2025-06-11', '2025-06-15']) {
      await checkIn(app, writing.id, { date });
    }
    for (const date of ['2025-06-14', '2025-06-15']) {
      await checkIn(app, running.id, { date });
    }

    const response = await app.inject({ method: 'GET', url: '/api/stats?tz=UTC&days=7' });
    expect(response.statusCode).toBe(200);
    const body = response.json() as StatsBody;

    expect(body.today).toBe('2025-06-15');
    expect(body.range).toEqual({ from: '2025-06-09', to: '2025-06-15', days: 7 });

    expect(body.heatmap).toEqual([
      { date: '2025-06-09', count: 1 },
      { date: '2025-06-10', count: 1 },
      { date: '2025-06-11', count: 1 },
      { date: '2025-06-12', count: 0 },
      { date: '2025-06-13', count: 0 },
      { date: '2025-06-14', count: 1 },
      { date: '2025-06-15', count: 2 },
    ]);

    expect(body.summary).toMatchObject({ habits: 2, activeDays: 5, checkIns: 6 });
    expect(body.longestStreak.length).toBe(3);
    expect(body.longestStreak.habitId).toBe(writing.id);
    expect(body.longestStreak.end).toBe('2025-06-11');

    const writingStats = body.habits.find((habit) => habit.id === writing.id);
    expect(writingStats).toMatchObject({ current: 1, longest: 3 });
    expect(writingStats?.trend).toHaveLength(30);
    expect(writingStats?.rolling).toHaveLength(30);
    expect(writingStats?.trend.at(-1)).toEqual({ date: '2025-06-15', done: 1 });

    const runningStats = body.habits.find((habit) => habit.id === running.id);
    expect(runningStats).toMatchObject({ current: 2, longest: 2 });
  });

  it('is empty-but-valid before the first check-in', async () => {
    const { app } = await makeTestApp();
    const response = await app.inject({ method: 'GET', url: '/api/stats?tz=UTC' });
    const body = response.json() as StatsBody;

    expect(response.statusCode).toBe(200);
    expect(body.habits).toEqual([]);
    expect(body.longestStreak).toEqual({ habitId: null, habitName: null, length: 0, end: null });
    expect(body.heatmap).toHaveLength(182);
    expect(body.heatmap.every((day) => day.count === 0)).toBe(true);
  });

  it('computes the heatmap window in the caller’s timezone', async () => {
    const { app } = await makeTestApp({ now: '2025-06-15T23:30:00.000Z' });
    const response = await app.inject({ method: 'GET', url: '/api/stats?tz=Asia/Tokyo&days=7' });
    const body = response.json() as StatsBody;
    // 23:30Z on the 15th is 08:30 on the 16th in Tokyo.
    expect(body.today).toBe('2025-06-16');
    expect(body.range.to).toBe('2025-06-16');
  });

  it('rejects a window narrower than a week and an unknown zone', async () => {
    const { app } = await makeTestApp();
    const tooShort = await app.inject({ method: 'GET', url: '/api/stats?days=3' });
    expect(tooShort.statusCode).toBe(400);

    const badZone = await app.inject({ method: 'GET', url: '/api/stats?tz=Nowhere/Special' });
    expect(badZone.statusCode).toBe(400);
  });
});
