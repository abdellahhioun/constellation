import { describe, expect, it } from 'vitest';
import {
  addDays,
  daysBetween,
  greetingFor,
  greetingIn,
  hourIn,
  longDate,
  parseCivilDate,
  shortDate,
} from './dates';

/**
 * The web side never decides which day it is — the server does that in the
 * user's zone. It does, however, decide how to *say* the time of day, so these
 * tests pin that against the app's zone (Europe/Paris) at the instants where a
 * naive `new Date().getHours()` would go wrong: local midnight, both DST
 * switches, the short February and the turn of the year.
 *
 * Every instant is written in UTC so the suite reads the same on a machine in
 * Auckland or in Los Angeles. The scripts also run with TZ=UTC pinned.
 */

const PARIS = 'Europe/Paris';

describe('hourIn — local midnight', () => {
  it('reads 23:59:59.999 local as hour 23', () => {
    // 2026-12-08 23:59:59.999 in Paris is CET (UTC+1).
    expect(hourIn(PARIS, new Date('2026-12-08T22:59:59.999Z'))).toBe(23);
  });

  it('rolls to hour 0 on the instant local midnight is reached', () => {
    // One millisecond later, in Paris, the date has already changed.
    expect(hourIn(PARIS, new Date('2026-12-08T23:00:00.000Z'))).toBe(0);
  });

  it('never reports hour 24', () => {
    for (let hour = 0; hour < 24; hour += 1) {
      const instant = new Date(Date.UTC(2026, 11, 8, hour, 0, 0));
      const value = hourIn(PARIS, instant);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(23);
    }
  });

  it('carries the greeting across the same boundary', () => {
    expect(greetingIn(PARIS, new Date('2026-12-08T22:59:59.999Z'))).toBe('Good evening');
    expect(greetingIn(PARIS, new Date('2026-12-08T23:00:00.000Z'))).toBe('Late night');
  });
});

describe('hourIn — DST in Europe/Paris', () => {
  it('spring forward 2026-03-29 skips the 02:00 hour', () => {
    // 02:00 CET becomes 03:00 CEST at 01:00 UTC. There is no local hour 2.
    expect(hourIn(PARIS, new Date('2026-03-29T00:59:59.999Z'))).toBe(1);
    expect(hourIn(PARIS, new Date('2026-03-29T01:00:00.000Z'))).toBe(3);
    expect(hourIn(PARIS, new Date('2026-03-29T00:30:00.000Z'))).not.toBe(2);
  });

  it('fall back 2026-10-25 repeats the 02:00 hour', () => {
    // 03:00 CEST becomes 02:00 CET at 01:00 UTC: local 02:xx happens twice.
    expect(hourIn(PARIS, new Date('2026-10-25T00:30:00.000Z'))).toBe(2);
    expect(hourIn(PARIS, new Date('2026-10-25T01:30:00.000Z'))).toBe(2);
    expect(hourIn(PARIS, new Date('2026-10-25T02:30:00.000Z'))).toBe(3);
  });
});

describe('hourIn — month and year ends', () => {
  it('moves from 28 February to 1 March at local midnight (2026, not a leap year)', () => {
    expect(hourIn(PARIS, new Date('2026-02-28T22:59:59.999Z'))).toBe(23);
    expect(hourIn(PARIS, new Date('2026-02-28T23:00:00.000Z'))).toBe(0);
  });

  it('keeps 29 February in a leap year', () => {
    // 2028 is a leap year: the same wall clock lands on the 29th, not the 1st.
    const beforeMidnight = new Date('2028-02-28T23:00:00.000Z'); // 2028-02-29 00:00 Paris
    expect(hourIn(PARIS, beforeMidnight)).toBe(0);
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(longDate('2028-02-29')).toBe('Tuesday 29 February');
  });

  it('moves from 31 December to 1 January at local midnight', () => {
    expect(hourIn(PARIS, new Date('2026-12-31T22:59:59.999Z'))).toBe(23);
    expect(hourIn(PARIS, new Date('2026-12-31T23:00:00.000Z'))).toBe(0);
    expect(shortDate(addDays('2026-12-31', 1))).toBe('1 Jan');
  });
});

describe('hourIn — independent of the machine clock', () => {
  it('reports a different hour per zone for one instant', () => {
    const instant = new Date('2026-06-15T12:00:00.000Z');
    expect(hourIn(PARIS, instant)).toBe(14); // CEST, UTC+2
    expect(hourIn('Asia/Tokyo', instant)).toBe(21); // UTC+9
    expect(hourIn('America/New_York', instant)).toBe(8); // EDT, UTC-4
    expect(hourIn('UTC', instant)).toBe(12);
  });

  it('falls back to UTC for an unknown zone instead of throwing', () => {
    expect(hourIn('Mars/Olympus_Mons', new Date('2026-06-15T12:00:00.000Z'))).toBe(12);
  });
});

describe('greetingFor — hour boundaries', () => {
  it.each([
    [0, 'Late night'],
    [4, 'Late night'],
    [5, 'Good morning'],
    [11, 'Good morning'],
    [12, 'Good afternoon'],
    [17, 'Good afternoon'],
    [18, 'Good evening'],
    [23, 'Good evening'],
  ])('hour %i is "%s"', (hour, expected) => {
    expect(greetingFor(hour)).toBe(expected);
  });
});

describe('civil date helpers', () => {
  it('parses a civil date without shifting it across a zone', () => {
    expect(parseCivilDate('2026-12-31').toISOString()).toBe('2026-12-31T00:00:00.000Z');
  });

  it('counts days across month, year and DST boundaries', () => {
    expect(daysBetween('2026-02-28', '2026-03-01')).toBe(1);
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1);
    // Paris loses an hour on 2026-03-29; a civil-day count must not care.
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2);
  });

  it('adds days across the leap day and the year end', () => {
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
});
