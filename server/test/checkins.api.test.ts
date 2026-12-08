import { describe, expect, it } from 'vitest';
import { checkIn, createHabit, makeTestApp } from './helpers.js';

describe('daily check-ins', () => {
  it('puts a 23:59:59.999 check-in on the old day and 00:00:00 on the new one', async () => {
    const { app } = await makeTestApp({ now: '2025-07-01T12:00:00.000Z' });
    const habit = await createHabit(app, 'Write');

    const lastMoment = await checkIn(app, habit.id, {
      at: '2025-06-30T14:59:59.999Z',
      tz: 'Asia/Tokyo',
    });
    expect(lastMoment.status).toBe(201);
    expect(lastMoment.body.date).toBe('2025-06-30');

    const firstMoment = await checkIn(app, habit.id, {
      at: '2025-06-30T15:00:00.000Z',
      tz: 'Asia/Tokyo',
    });
    expect(firstMoment.status).toBe(201);
    expect(firstMoment.body.date).toBe('2025-07-01');

    // Two check-ins one millisecond apart are still two consecutive days.
    const streak = firstMoment.body.streak as { current: number; longest: number };
    expect(streak).toMatchObject({ current: 2, longest: 2 });
  });

  it('sends the same instant to different civil days depending on the zone', async () => {
    const { app } = await makeTestApp();

    const parisHabit = await createHabit(app, 'Paris');
    const utcHabit = await createHabit(app, 'UTC');

    const instant = '2025-02-28T23:30:00.000Z'; // 00:30 on 1 March in Paris
    const paris = await checkIn(app, parisHabit.id, { at: instant, tz: 'Europe/Paris' });
    const utc = await checkIn(app, utcHabit.id, { at: instant, tz: 'UTC' });

    expect(paris.body.date).toBe('2025-03-01');
    expect(utc.body.date).toBe('2025-02-28');
  });

  it('is idempotent: checking in twice on the same day does not duplicate', async () => {
    const { app } = await makeTestApp();
    const habit = await createHabit(app, 'Meditate');

    const first = await checkIn(app, habit.id, { date: '2025-06-15' });
    expect(first.status).toBe(201);
    expect(first.body.created).toBe(true);

    const second = await checkIn(app, habit.id, { date: '2025-06-15' });
    expect(second.status).toBe(200);
    expect(second.body.created).toBe(false);

    const list = await app.inject({ method: 'GET', url: `/api/habits/${habit.id}/checkins` });
    expect((list.json() as { dates: string[] }).dates).toEqual(['2025-06-15']);
  });

  it('builds a streak across the DST switch through the API', async () => {
    const { app } = await makeTestApp({ now: '2025-03-10T20:00:00.000Z' });
    const habit = await createHabit(app, 'Run');

    // Local noon on each of the three days around the US spring-forward.
    await checkIn(app, habit.id, { at: '2025-03-08T17:00:00.000Z', tz: 'America/New_York' });
    await checkIn(app, habit.id, { at: '2025-03-09T16:00:00.000Z', tz: 'America/New_York' });
    await checkIn(app, habit.id, { at: '2025-03-10T16:00:00.000Z', tz: 'America/New_York' });

    const habits = await app.inject({ method: 'GET', url: '/api/habits?tz=America/New_York' });
    const body = habits.json() as { habits: { streak: { current: number; longest: number } }[] };
    expect(body.habits[0]?.streak.current).toBe(3);
    expect(body.habits[0]?.streak.longest).toBe(3);
  });

  it('builds a streak across the year end through the API', async () => {
    const { app } = await makeTestApp({ now: '2026-01-01T12:00:00.000Z' });
    const habit = await createHabit(app, 'Read');

    await checkIn(app, habit.id, { at: '2025-12-31T10:00:00.000Z', tz: 'UTC' });
    await checkIn(app, habit.id, { at: '2026-01-01T10:00:00.000Z', tz: 'UTC' });

    const habits = await app.inject({ method: 'GET', url: '/api/habits?tz=UTC' });
    const body = habits.json() as { today: string; habits: { streak: { current: number } }[] };
    expect(body.today).toBe('2026-01-01');
    expect(body.habits[0]?.streak.current).toBe(2);
  });

  it('un-checks a day and drops the streak', async () => {
    const { app } = await makeTestApp({ now: '2025-06-15T12:00:00.000Z' });
    const habit = await createHabit(app, 'Stretch');

    await checkIn(app, habit.id, { date: '2025-06-14' });
    const today = await checkIn(app, habit.id, { date: '2025-06-15' });
    expect((today.body.streak as { current: number }).current).toBe(2);

    const removed = await app.inject({
      method: 'DELETE',
      url: `/api/habits/${habit.id}/checkins/2025-06-15`,
    });
    expect(removed.statusCode).toBe(204);

    const after = await app.inject({ method: 'GET', url: '/api/habits?tz=UTC' });
    const body = after.json() as { habits: { streak: { current: number; checkedToday: boolean } }[] };
    expect(body.habits[0]?.streak.checkedToday).toBe(false);
    expect(body.habits[0]?.streak.current).toBe(1);

    const again = await app.inject({
      method: 'DELETE',
      url: `/api/habits/${habit.id}/checkins/2025-06-15`,
    });
    expect(again.statusCode).toBe(404);
  });

  it('filters the check-in list by range', async () => {
    const { app } = await makeTestApp();
    const habit = await createHabit(app, 'Piano');
    for (const date of ['2025-06-01', '2025-06-05', '2025-06-09']) {
      await checkIn(app, habit.id, { date });
    }

    const ranged = await app.inject({
      method: 'GET',
      url: `/api/habits/${habit.id}/checkins?from=2025-06-03&to=2025-06-07`,
    });
    expect((ranged.json() as { dates: string[] }).dates).toEqual(['2025-06-05']);
  });

  it('validates the habit, the date and the timezone', async () => {
    const { app } = await makeTestApp();
    const habit = await createHabit(app);

    const missing = await app.inject({
      method: 'POST',
      url: '/api/habits/nope/checkins',
      payload: { date: '2025-06-15' },
    });
    expect(missing.statusCode).toBe(404);

    const impossible = await app.inject({
      method: 'POST',
      url: `/api/habits/${habit.id}/checkins`,
      payload: { date: '2025-02-30' },
    });
    expect(impossible.statusCode).toBe(400);
    expect((impossible.json() as { error: { code: string } }).error.code).toBe('INVALID_DATE');

    const badZone = await app.inject({
      method: 'POST',
      url: `/api/habits/${habit.id}/checkins`,
      payload: { at: '2025-06-15T12:00:00.000Z', tz: 'Mars/Olympus' },
    });
    expect(badZone.statusCode).toBe(400);
    expect((badZone.json() as { error: { code: string } }).error.code).toBe('INVALID_TIME_ZONE');
  });

  it('accepts an empty body and checks in for "today" in the default zone', async () => {
    const { app } = await makeTestApp({
      now: '2025-06-15T23:30:00.000Z',
      timeZone: 'Europe/Paris',
    });
    const habit = await createHabit(app);

    const response = await app.inject({
      method: 'POST',
      url: `/api/habits/${habit.id}/checkins`,
      payload: {},
    });
    // 23:30Z is 01:30 on the 16th in Paris.
    expect((response.json() as { date: string }).date).toBe('2025-06-16');
  });
});
