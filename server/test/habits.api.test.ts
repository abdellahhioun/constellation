import { describe, expect, it } from 'vitest';
import { checkIn, createHabit, makeTestApp } from './helpers.js';

describe('habits CRUD', () => {
  it('creates a habit with a palette colour and an empty streak', async () => {
    const { app } = await makeTestApp();
    const response = await app.inject({ method: 'POST', url: '/api/habits', payload: { name: 'Read' } });
    expect(response.statusCode).toBe(201);

    const body = response.json() as { habit: { id: string; name: string; color: string; streak: unknown } };
    expect(body.habit.name).toBe('Read');
    expect(body.habit.color).toMatch(/^#[0-9a-f]{6}$/i);
    expect(body.habit.streak).toMatchObject({ current: 0, longest: 0 });
    expect(typeof body.habit.id).toBe('string');
  });

  it('lists habits with their streaks for the requested timezone', async () => {
    const { app } = await makeTestApp({ now: '2025-06-15T22:30:00.000Z' });
    const habit = await createHabit(app, 'Journal');

    await checkIn(app, habit.id, { date: '2025-06-15' });
    await checkIn(app, habit.id, { date: '2025-06-14' });

    const paris = await app.inject({ method: 'GET', url: '/api/habits?tz=Europe/Paris' });
    expect(paris.statusCode).toBe(200);
    const parisBody = paris.json() as { today: string; habits: { streak: { current: number } }[] };
    // 22:30Z is already 00:30 on the 16th in Paris; the 15th is the grace day.
    expect(parisBody.today).toBe('2025-06-16');
    expect(parisBody.habits[0]?.streak.current).toBe(2);

    const tokyo = await app.inject({ method: 'GET', url: '/api/habits?tz=Asia/Tokyo' });
    const tokyoBody = tokyo.json() as { today: string; habits: { streak: { current: number } }[] };
    expect(tokyoBody.today).toBe('2025-06-16');
    expect(tokyoBody.habits[0]?.streak.current).toBe(2);
  });

  it('honours an explicit `at` instant as "now"', async () => {
    const { app } = await makeTestApp({ now: '2025-06-15T12:00:00.000Z' });
    const response = await app.inject({
      method: 'GET',
      url: '/api/habits?tz=Asia/Tokyo&at=2025-12-31T16:00:00.000Z',
    });
    // 16:00Z on Dec 31 is 01:00 on Jan 1 in Tokyo.
    expect((response.json() as { today: string }).today).toBe('2026-01-01');
  });

  it('rejects an empty or overlong name', async () => {
    const { app } = await makeTestApp();
    const empty = await app.inject({ method: 'POST', url: '/api/habits', payload: { name: '' } });
    expect(empty.statusCode).toBe(400);
    const long = await app.inject({
      method: 'POST',
      url: '/api/habits',
      payload: { name: 'x'.repeat(81) },
    });
    expect(long.statusCode).toBe(400);
  });

  it('rejects a colour that is not a hex triplet', async () => {
    const { app } = await makeTestApp();
    const response = await app.inject({
      method: 'POST',
      url: '/api/habits',
      payload: { name: 'Run', color: 'red' },
    });
    expect(response.statusCode).toBe(400);
    expect((response.json() as { error: { code: string } }).error.code).toBe('VALIDATION_ERROR');
  });

  it('renames, recolours and archives', async () => {
    const { app } = await makeTestApp();
    const habit = await createHabit(app, 'Stretch');

    const renamed = await app.inject({
      method: 'PATCH',
      url: `/api/habits/${habit.id}`,
      payload: { name: 'Stretch 10 min', color: '#7ee0c9' },
    });
    expect(renamed.statusCode).toBe(200);
    const renamedBody = renamed.json() as { habit: { name: string; color: string } };
    expect(renamedBody.habit.name).toBe('Stretch 10 min');
    expect(renamedBody.habit.color).toBe('#7ee0c9');

    const archived = await app.inject({
      method: 'PATCH',
      url: `/api/habits/${habit.id}`,
      payload: { archived: true },
    });
    expect(archived.statusCode).toBe(200);
    expect((archived.json() as { habit: { archivedAt: string | null } }).habit.archivedAt).not.toBeNull();

    const visible = await app.inject({ method: 'GET', url: '/api/habits' });
    expect((visible.json() as { habits: unknown[] }).habits).toHaveLength(0);

    const all = await app.inject({ method: 'GET', url: '/api/habits?includeArchived=true' });
    expect((all.json() as { habits: unknown[] }).habits).toHaveLength(1);
  });

  it('rejects an empty patch and 404s on unknown habits', async () => {
    const { app } = await makeTestApp();
    const habit = await createHabit(app);

    const empty = await app.inject({ method: 'PATCH', url: `/api/habits/${habit.id}`, payload: {} });
    expect(empty.statusCode).toBe(400);
    expect((empty.json() as { error: { code: string } }).error.code).toBe('EMPTY_UPDATE');

    const missing = await app.inject({
      method: 'PATCH',
      url: '/api/habits/does-not-exist',
      payload: { name: 'Nope' },
    });
    expect(missing.statusCode).toBe(404);
  });

  it('deletes a habit and its check-ins', async () => {
    const { app, db } = await makeTestApp();
    const habit = await createHabit(app, 'Piano');
    await checkIn(app, habit.id, { date: '2025-06-15' });

    const deleted = await app.inject({ method: 'DELETE', url: `/api/habits/${habit.id}` });
    expect(deleted.statusCode).toBe(204);

    const list = await app.inject({ method: 'GET', url: '/api/habits' });
    expect((list.json() as { habits: unknown[] }).habits).toHaveLength(0);

    const orphans = db.prepare('SELECT COUNT(*) AS n FROM checkins').get() as { n: number };
    expect(orphans.n).toBe(0);

    const again = await app.inject({ method: 'DELETE', url: `/api/habits/${habit.id}` });
    expect(again.statusCode).toBe(404);
  });

  it('deletes a habit with history even when foreign keys are not enforced', async () => {
    const { app, db } = await makeTestApp();
    const habit = await createHabit(app, 'Legacy star');
    await checkIn(app, habit.id, { date: '2025-06-15' });
    await checkIn(app, habit.id, { date: '2025-06-16' });

    // A database file created before the FK clause existed behaves like this.
    db.pragma('foreign_keys = OFF');

    const deleted = await app.inject({ method: 'DELETE', url: `/api/habits/${habit.id}` });
    expect(deleted.statusCode).toBe(204);

    const orphans = db.prepare('SELECT COUNT(*) AS n FROM checkins').get() as { n: number };
    expect(orphans.n).toBe(0);
  });

  it('accepts a DELETE that declares JSON but sends no body', async () => {
    const { app } = await makeTestApp();
    const habit = await createHabit(app, 'Quiet star');

    const deleted = await app.inject({
      method: 'DELETE',
      url: `/api/habits/${habit.id}`,
      headers: { 'content-type': 'application/json' },
    });

    expect(deleted.statusCode).toBe(204);
  });

  it('rejects an unknown timezone instead of inventing a calendar', async () => {
    const { app } = await makeTestApp();
    const response = await app.inject({ method: 'GET', url: '/api/habits?tz=Mars/Olympus' });
    expect(response.statusCode).toBe(400);
    expect((response.json() as { error: { code: string } }).error.code).toBe('INVALID_TIME_ZONE');
  });

  it('persists the timezone preference', async () => {
    const { app } = await makeTestApp({ timeZone: 'UTC' });
    const saved = await app.inject({
      method: 'PUT',
      url: '/api/settings',
      payload: { timeZone: 'America/New_York' },
    });
    expect(saved.statusCode).toBe(200);

    const current = await app.inject({ method: 'GET', url: '/api/settings' });
    expect((current.json() as { timeZone: string }).timeZone).toBe('America/New_York');

    const bad = await app.inject({
      method: 'PUT',
      url: '/api/settings',
      payload: { timeZone: 'Nowhere/Special' },
    });
    expect(bad.statusCode).toBe(400);
  });
});
