import { describe, expect, it } from 'vitest';
import {
  brightnessForStreak,
  buildConstellations,
  buildStars,
  CONSTELLATION_MIN_STARS,
  constellationMembers,
  hashString,
  positionFor,
  radiusForBrightness,
  sortAroundCentroid,
  type Star,
} from './sky';
import type { Habit } from './types';

function makeHabit(id: string, overrides: Partial<Habit> = {}): Habit {
  return {
    id,
    name: `Habit ${id}`,
    color: '#a8c3a0',
    glyph: '',
    sortOrder: 0,
    createdAt: '2024-01-01T00:00:00.000Z',
    archivedAt: null,
    streak: { current: 0, longest: 0, lastCheckIn: null, checkedToday: false },
    ...overrides,
  };
}

function withStreak(id: string, current: number, checkedToday: boolean): Habit {
  return makeHabit(id, {
    streak: {
      current,
      longest: current,
      lastCheckIn: checkedToday ? '2024-03-10' : '2024-03-09',
      checkedToday,
    },
  });
}

function starAt(id: string, x: number, y: number, streak = 4): Star {
  return {
    id,
    name: id,
    color: '#e7c48d',
    glyph: '',
    x,
    y,
    brightness: 0.6,
    radius: 2,
    phase: 0,
    streak,
    checkedToday: true,
  };
}

describe('brightnessForStreak', () => {
  it('is zero for a habit that has never been checked', () => {
    expect(brightnessForStreak(0, false)).toBe(0);
  });

  it('climbs with the streak and clamps at one', () => {
    const early = [0, 1, 3, 7, 15].map((streak) => brightnessForStreak(streak, false));
    for (let index = 1; index < early.length; index += 1) {
      expect(early[index]).toBeGreaterThan(early[index - 1] as number);
    }
    const late = [15, 40, 365].map((streak) => brightnessForStreak(streak, false));
    for (let index = 1; index < late.length; index += 1) {
      expect(late[index]).toBeGreaterThanOrEqual(late[index - 1] as number);
      expect(late[index]).toBeLessThanOrEqual(1);
    }
  });

  it('gives a check-in today extra light', () => {
    expect(brightnessForStreak(4, true)).toBeGreaterThan(brightnessForStreak(4, false));
  });

  it('treats nonsense input as zero rather than NaN', () => {
    expect(brightnessForStreak(Number.NaN, true)).toBeCloseTo(0.12, 5);
    expect(brightnessForStreak(-5, false)).toBe(0);
  });

  it('grows the radius with the brightness', () => {
    expect(radiusForBrightness(1)).toBeGreaterThan(radiusForBrightness(0));
  });
});

describe('star placement', () => {
  it('is deterministic per habit id', () => {
    expect(hashString('meditate')).toBe(hashString('meditate'));
    expect(positionFor('meditate')).toEqual(positionFor('meditate'));
  });

  it('keeps stars inside the sky', () => {
    for (let index = 0; index < 200; index += 1) {
      const { x, y } = positionFor(`habit-${index}`);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(1);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(1);
    }
  });

  it('spreads different ids to different places', () => {
    const seen = new Set<string>();
    for (let index = 0; index < 50; index += 1) {
      const { x, y } = positionFor(`habit-${index}`);
      seen.add(`${x.toFixed(3)}:${y.toFixed(3)}`);
    }
    expect(seen.size).toBe(50);
  });
});

describe('buildStars', () => {
  it('makes one star per habit and carries the colour and streak', () => {
    const stars = buildStars([withStreak('a', 4, true), withStreak('b', 0, false)]);
    expect(stars).toHaveLength(2);
    expect(stars[0]?.streak).toBe(4);
    expect(stars[0]?.brightness).toBeGreaterThan(stars[1]?.brightness ?? 1);
    expect(stars[0]?.color).toBe('#a8c3a0');
  });

  it('adds synthetic field stars for the performance ramp', () => {
    const stars = buildStars([], 500);
    expect(stars).toHaveLength(500);
    expect(buildStars([], 0)).toHaveLength(0);
  });
});

describe('constellations', () => {
  it('needs three habits on a streak of three or more', () => {
    expect(constellationMembers([withStreak('a', 3, true), withStreak('b', 3, true)])).toHaveLength(2);
    expect(
      constellationMembers([
        withStreak('a', 3, true),
        withStreak('b', 3, true),
        withStreak('c', 2, true),
      ]),
    ).toHaveLength(2);
  });

  it('ignores habits that are not checked today', () => {
    expect(constellationMembers([withStreak('a', 9, false), withStreak('b', 9, true)])).toHaveLength(1);
  });

  it('draws nothing below the threshold', () => {
    const stars = buildStars([withStreak('a', 5, true), withStreak('b', 5, true)]);
    expect(buildConstellations(stars)).toEqual([]);
  });

  it('links qualifying stars in a single chain', () => {
    const stars = buildStars([
      withStreak('a', 4, true),
      withStreak('b', 6, true),
      withStreak('c', 9, true),
      withStreak('d', 1, true),
    ]);
    const constellations = buildConstellations(stars);
    expect(constellations).toHaveLength(1);
    expect(constellations[0]?.stars).toHaveLength(CONSTELLATION_MIN_STARS);
    expect(constellations[0]?.segments).toHaveLength(CONSTELLATION_MIN_STARS - 1);
  });

  it('orders stars by angle around their centroid', () => {
    const ordered = sortAroundCentroid([
      starAt('top', 0.5, 0.2),
      starAt('right', 0.8, 0.5),
      starAt('left', 0.2, 0.5),
    ]);
    // Canvas coordinates grow downwards, so the clockwise ring starts at the top.
    expect(ordered.map((star) => star.id)).toEqual(['top', 'right', 'left']);
  });
});
