import { randomUUID } from 'node:crypto';
import type { Db } from './db.js';

export interface Habit {
  id: string;
  name: string;
  color: string;
  glyph: string;
  sortOrder: number;
  createdAt: string;
  archivedAt: string | null;
}

interface HabitRow {
  id: string;
  name: string;
  color: string;
  glyph: string;
  sort_order: number;
  created_at: string;
  archived_at: string | null;
}

const toHabit = (row: HabitRow): Habit => ({
  id: row.id,
  name: row.name,
  color: row.color,
  glyph: row.glyph,
  sortOrder: row.sort_order,
  createdAt: row.created_at,
  archivedAt: row.archived_at,
});

export interface CreateHabitInput {
  name: string;
  color: string;
  glyph?: string;
  createdAt: string;
}

export function listHabits(db: Db, includeArchived = false): Habit[] {
  const rows = db
    .prepare(
      `SELECT * FROM habits
       ${includeArchived ? '' : 'WHERE archived_at IS NULL'}
       ORDER BY sort_order ASC, created_at ASC`,
    )
    .all() as HabitRow[];
  return rows.map(toHabit);
}

export function getHabit(db: Db, id: string): Habit | null {
  const row = db.prepare('SELECT * FROM habits WHERE id = ?').get(id) as HabitRow | undefined;
  return row ? toHabit(row) : null;
}

export function createHabit(db: Db, input: CreateHabitInput): Habit {
  const id = randomUUID();
  const next = db.prepare('SELECT COALESCE(MAX(sort_order), -1) + 1 AS n FROM habits').get() as {
    n: number;
  };
  db.prepare(
    `INSERT INTO habits (id, name, color, glyph, sort_order, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(id, input.name, input.color, input.glyph ?? '', next.n, input.createdAt);
  const created = getHabit(db, id);
  if (!created) throw new Error(`Habit ${id} vanished right after insert`);
  return created;
}

export interface UpdateHabitInput {
  name?: string;
  color?: string;
  glyph?: string;
  archived?: boolean;
  archivedAt?: string | null;
}

export function updateHabit(db: Db, id: string, input: UpdateHabitInput): Habit | null {
  const existing = getHabit(db, id);
  if (!existing) return null;

  const name = input.name ?? existing.name;
  const color = input.color ?? existing.color;
  const glyph = input.glyph ?? existing.glyph;

  let archivedAt = existing.archivedAt;
  if (input.archived === true) archivedAt = input.archivedAt ?? new Date().toISOString();
  if (input.archived === false) archivedAt = null;

  db.prepare('UPDATE habits SET name = ?, color = ?, glyph = ?, archived_at = ? WHERE id = ?').run(
    name,
    color,
    glyph,
    archivedAt,
    id,
  );
  return getHabit(db, id);
}

export function deleteHabit(db: Db, id: string): boolean {
  // Explicit child cleanup in one transaction: cascade covers fresh databases,
  // this also covers files created before the FK clause existed — and never
  // leaves orphaned history behind.
  return db.transaction(() => {
    db.prepare('DELETE FROM checkins WHERE habit_id = ?').run(id);
    const result = db.prepare('DELETE FROM habits WHERE id = ?').run(id);
    return result.changes > 0;
  })();
}

export function checkInDates(
  db: Db,
  habitId: string,
  range: { from?: string; to?: string } = {},
): string[] {
  const clauses = ['habit_id = ?'];
  const params: unknown[] = [habitId];
  if (range.from) {
    clauses.push('local_date >= ?');
    params.push(range.from);
  }
  if (range.to) {
    clauses.push('local_date <= ?');
    params.push(range.to);
  }
  const rows = db
    .prepare(`SELECT local_date FROM checkins WHERE ${clauses.join(' AND ')} ORDER BY local_date ASC`)
    .all(...params) as { local_date: string }[];
  return rows.map((row) => row.local_date);
}

export function checkInDatesByHabit(
  db: Db,
  range: { from?: string; to?: string } = {},
): Map<string, string[]> {
  const clauses: string[] = [];
  const params: unknown[] = [];
  if (range.from) {
    clauses.push('local_date >= ?');
    params.push(range.from);
  }
  if (range.to) {
    clauses.push('local_date <= ?');
    params.push(range.to);
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = db
    .prepare(`SELECT habit_id, local_date FROM checkins ${where} ORDER BY local_date ASC`)
    .all(...params) as { habit_id: string; local_date: string }[];

  const out = new Map<string, string[]>();
  for (const row of rows) {
    const list = out.get(row.habit_id);
    if (list) list.push(row.local_date);
    else out.set(row.habit_id, [row.local_date]);
  }
  return out;
}

export function addCheckIn(db: Db, habitId: string, localDate: string, createdAt: string): boolean {
  const result = db
    .prepare(
      `INSERT INTO checkins (habit_id, local_date, created_at) VALUES (?, ?, ?)
       ON CONFLICT (habit_id, local_date) DO NOTHING`,
    )
    .run(habitId, localDate, createdAt);
  return result.changes > 0;
}

export function removeCheckIn(db: Db, habitId: string, localDate: string): boolean {
  const result = db
    .prepare('DELETE FROM checkins WHERE habit_id = ? AND local_date = ?')
    .run(habitId, localDate);
  return result.changes > 0;
}

export function checkInCountsByDay(
  db: Db,
  range: { from: string; to: string },
): Map<string, number> {
  const rows = db
    .prepare(
      `SELECT local_date, COUNT(*) AS n FROM checkins
       WHERE local_date >= ? AND local_date <= ?
       GROUP BY local_date`,
    )
    .all(range.from, range.to) as { local_date: string; n: number }[];
  return new Map(rows.map((row) => [row.local_date, row.n]));
}

export function getSetting(db: Db, key: string): string | null {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as
    | { value: string }
    | undefined;
  return row?.value ?? null;
}

export function setSetting(db: Db, key: string, value: string): void {
  db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
  ).run(key, value);
}
