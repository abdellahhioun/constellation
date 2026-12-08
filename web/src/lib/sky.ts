import type { Habit } from './types';

/**
 * Pure sky geometry. No canvas, no React: everything here is a function of the
 * habits the server returned, so the drawing layer stays dumb and this stays
 * testable.
 */

export interface Star {
  id: string;
  name: string;
  color: string;
  glyph: string;
  /** Normalised position in the sky, 0..1. */
  x: number;
  y: number;
  /** 0..1, drives size and opacity. */
  brightness: number;
  radius: number;
  /** Twinkle phase in radians, so no two stars breathe together. */
  phase: number;
  streak: number;
  checkedToday: boolean;
}

export interface Segment {
  from: Star;
  to: Star;
}

export interface Constellation {
  stars: Star[];
  centroid: { x: number; y: number };
  segments: Segment[];
}

/** A constellation needs at least this many lit stars. */
export const CONSTELLATION_MIN_STARS = 3;
/** ...and every member needs a streak at least this long. */
export const CONSTELLATION_MIN_STREAK = 3;

const COLUMNS = 7;
const ROWS = 5;

/** FNV-1a: small, stable, good enough to place stars. */
export function hashString(value: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Deterministic 0..1 from a seed string. */
export function randomUnit(seed: string): number {
  return hashString(seed) / 0xffffffff;
}

export function clamp(value: number, min = 0, max = 1): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Brightness is logarithmic: a 3-day streak already reads clearly brighter than
 * a 1-day streak, while the jump from 30 to 60 stays subtle.
 */
export function brightnessForStreak(streak: number, checkedToday = false): number {
  const safeStreak = Number.isFinite(streak) ? Math.max(0, streak) : 0;
  const base = Math.log2(1 + safeStreak) / Math.log2(17);
  return clamp(base + (checkedToday ? 0.12 : 0));
}

export function radiusForBrightness(brightness: number): number {
  return 1.05 + clamp(brightness) * 2.35;
}

/** Stratified placement: even coverage, still deterministic per habit id. */
export function positionFor(id: string): { x: number; y: number } {
  const cell = hashString(id) % (COLUMNS * ROWS);
  const column = cell % COLUMNS;
  const row = Math.floor(cell / COLUMNS);
  const jitterX = randomUnit(`${id}:x`);
  const jitterY = randomUnit(`${id}:y`);

  const cellWidth = 1 / COLUMNS;
  const cellHeight = 1 / ROWS;
  const x = (column + 0.15 + jitterX * 0.7) * cellWidth;
  const y = (row + 0.18 + jitterY * 0.64) * cellHeight;

  return { x: clamp(x, 0.03, 0.97), y: clamp(y, 0.06, 0.94) };
}

export function starFromHabit(habit: Habit): Star {
  const { x, y } = positionFor(habit.id);
  const brightness = brightnessForStreak(habit.streak.current, habit.streak.checkedToday);
  return {
    id: habit.id,
    name: habit.name,
    color: habit.color,
    glyph: habit.glyph,
    x,
    y,
    brightness,
    radius: radiusForBrightness(brightness),
    phase: randomUnit(`${habit.id}:phase`) * Math.PI * 2,
    streak: habit.streak.current,
    checkedToday: habit.streak.checkedToday,
  };
}

/**
 * `extra` adds synthetic stars used only by the performance harness: the sky
 * has to stay at 60 fps with far more bodies than a human has habits.
 */
export function buildStars(habits: Habit[], extra = 0): Star[] {
  const stars = habits.map(starFromHabit);
  for (let index = 0; index < extra; index += 1) {
    const brightness = randomUnit(`field:${index}:bright`) * 0.85 + 0.15;
    const { x, y } = positionFor(`field-star-${index}`);
    stars.push({
      id: `field-star-${index}`,
      name: '',
      color: '#f2ebdd',
      glyph: '',
      x,
      y,
      brightness,
      radius: radiusForBrightness(brightness) * 0.8,
      phase: randomUnit(`field:${index}:phase`) * Math.PI * 2,
      streak: 0,
      checkedToday: false,
    });
  }
  return stars;
}

export function constellationMembers(habits: Habit[]): Habit[] {
  return habits.filter(
    (habit) => habit.streak.checkedToday && habit.streak.current >= CONSTELLATION_MIN_STREAK,
  );
}

/** Orders stars clockwise around their centroid so the line never zig-zags. */
export function sortAroundCentroid(stars: Star[]): Star[] {
  if (stars.length === 0) return [];
  const centre = stars.reduce(
    (acc, star) => ({ x: acc.x + star.x / stars.length, y: acc.y + star.y / stars.length }),
    { x: 0, y: 0 },
  );
  return [...stars].sort(
    (a, b) =>
      Math.atan2(a.y - centre.y, a.x - centre.x) - Math.atan2(b.y - centre.y, b.x - centre.x),
  );
}

/**
 * Streaks of three or more habits on the same day draw constellation lines.
 * One constellation per qualifying group, drawn as a chain of segments.
 */
export function buildConstellations(stars: Star[]): Constellation[] {
  const members = stars.filter(
    (star) => star.checkedToday && star.streak >= CONSTELLATION_MIN_STREAK,
  );
  if (members.length < CONSTELLATION_MIN_STARS) return [];

  const ordered = sortAroundCentroid(members);
  const centroid = ordered.reduce(
    (acc, star) => ({ x: acc.x + star.x / ordered.length, y: acc.y + star.y / ordered.length }),
    { x: 0, y: 0 },
  );

  const segments: Segment[] = [];
  for (let index = 0; index < ordered.length - 1; index += 1) {
    const from = ordered[index];
    const to = ordered[index + 1];
    if (from && to) segments.push({ from, to });
  }

  return [{ stars: ordered, centroid, segments }];
}

export function litCount(stars: Star[]): number {
  return stars.filter((star) => star.checkedToday).length;
}

export function brightestStreak(stars: Star[]): number {
  return stars.reduce((best, star) => Math.max(best, star.streak), 0);
}
