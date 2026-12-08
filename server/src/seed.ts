import { addDays, toLocalDate } from './lib/time.js';
import * as repo from './repo.js';
import type { Db } from './db.js';

interface SeedHabit {
  name: string;
  glyph: string;
  color: string;
  /** Days ago (0 = today) that this habit was done. Small shapes, real-looking data. */
  done: number[];
}

const SEED: SeedHabit[] = [
  { name: 'Morning pages', glyph: 'pen', color: '#9db8ff', done: [0, 1, 2, 3, 4, 6, 7, 8, 9, 12] },
  { name: 'Run 5k', glyph: 'run', color: '#7ee0c9', done: [0, 1, 2, 4, 5, 8, 11, 14, 15, 16, 17, 18, 22] },
  { name: 'No phone before 9', glyph: 'moon', color: '#c4a7ff', done: [0, 1, 3, 4, 5, 6, 9, 10] },
  { name: 'Read 20 pages', glyph: 'book', color: '#ffd48a', done: [0, 1, 2, 3, 5, 6, 7, 10, 11, 12, 13] },
  { name: 'Stretch', glyph: 'leaf', color: '#ff9fb2', done: [0, 2, 3, 7, 8, 9] },
  { name: 'Piano 15 min', glyph: 'key', color: '#9fe8ff', done: [0, 1, 4, 5, 6, 7, 8, 9, 10, 11] },
];

export function seedIfEmpty(db: Db, now: Date = new Date(), timeZone?: string): void {
  if (repo.listHabits(db, true).length > 0) return;
  const zone = timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const today = toLocalDate(now, zone);
  const createdAt = now.toISOString();
  for (const habit of SEED) {
    const created = repo.createHabit(db, {
      name: habit.name,
      color: habit.color,
      glyph: habit.glyph,
      createdAt,
    });
    for (const offset of habit.done) {
      repo.addCheckIn(db, created.id, addDays(today, -offset), createdAt);
    }
  }
}
