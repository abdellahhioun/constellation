import { describe, expect, it } from 'vitest';
import {
  addDays,
  diffDays,
  eachDay,
  isValidLocalDate,
  toLocalDate,
} from '../src/lib/time.js';

/**
 * These tests exist because the naive implementation (`date.toISOString().slice(0, 10)`,
 * or `diff === 86_400_000`) is wrong for roughly 1.4% of the year, and the app is a
 * habit tracker — a "day" has to mean the user's day.
 */
describe('toLocalDate — the instant → civil date conversion', () => {
  describe('midnight boundary', () => {
    it('flips to the next day exactly at local midnight in a fixed-offset zone', () => {
      // Asia/Tokyo is UTC+9 year round: local midnight is 15:00Z.
      expect(toLocalDate('2025-06-30T14:59:59.999Z', 'Asia/Tokyo')).toBe('2025-06-30');
      expect(toLocalDate('2025-06-30T15:00:00.000Z', 'Asia/Tokyo')).toBe('2025-07-01');
    });

    it('flips on the 23:59 → 00:00 edge in a DST zone', () => {
      // America/New_York, June: UTC-4, so local midnight is 04:00Z.
      expect(toLocalDate('2025-06-14T03:59:59.999Z', 'America/New_York')).toBe('2025-06-13');
      expect(toLocalDate('2025-06-14T04:00:00.000Z', 'America/New_York')).toBe('2025-06-14');
    });

    it('gives one instant two different civil dates depending on the zone', () => {
      const instant = '2025-01-01T00:00:00.000Z';
      expect(toLocalDate(instant, 'Pacific/Kiritimati')).toBe('2025-01-01'); // UTC+14
      expect(toLocalDate(instant, 'Pacific/Pago_Pago')).toBe('2024-12-31'); // UTC-11
      expect(toLocalDate(instant, 'UTC')).toBe('2025-01-01');
    });

    it('treats a 00:00 check-in as belonging to the new day, not the old one', () => {
      // Late February is UTC+1 in Paris, so local midnight is 23:00Z.
      const justBefore = toLocalDate('2025-02-28T22:59:59.999Z', 'Europe/Paris');
      const justAfter = toLocalDate('2025-02-28T23:00:00.000Z', 'Europe/Paris');
      expect(justBefore).toBe('2025-02-28');
      expect(justAfter).toBe('2025-03-01');
    });
  });

  describe('DST transitions', () => {
    it('handles spring-forward in America/New_York (2am does not exist on 2025-03-09)', () => {
      // 06:59:59Z is 01:59:59 EST; one second later the clock jumps to 03:00:00 EDT.
      expect(toLocalDate('2025-03-09T06:59:59.999Z', 'America/New_York')).toBe('2025-03-09');
      expect(toLocalDate('2025-03-09T07:00:00.000Z', 'America/New_York')).toBe('2025-03-09');
      // The day before still flips at 05:00Z (UTC-5).
      expect(toLocalDate('2025-03-08T04:59:59.999Z', 'America/New_York')).toBe('2025-03-07');
      expect(toLocalDate('2025-03-08T05:00:00.000Z', 'America/New_York')).toBe('2025-03-08');
    });

    it('handles fall-back in America/New_York (1:30am happens twice on 2025-11-02)', () => {
      const firstPass = '2025-11-02T05:30:00.000Z'; // 01:30 EDT
      const secondPass = '2025-11-02T06:30:00.000Z'; // 01:30 EST
      expect(toLocalDate(firstPass, 'America/New_York')).toBe('2025-11-02');
      expect(toLocalDate(secondPass, 'America/New_York')).toBe('2025-11-02');
      expect(toLocalDate('2025-11-03T04:59:59.999Z', 'America/New_York')).toBe('2025-11-02');
      expect(toLocalDate('2025-11-03T05:00:00.000Z', 'America/New_York')).toBe('2025-11-03');
    });

    it('handles the European switch (Europe/Paris, 2025-03-30 and 2025-10-26)', () => {
      expect(toLocalDate('2025-03-30T00:59:59.999Z', 'Europe/Paris')).toBe('2025-03-30'); // 01:59:59 CET
      expect(toLocalDate('2025-03-30T01:00:00.000Z', 'Europe/Paris')).toBe('2025-03-30'); // 03:00 CEST
      expect(toLocalDate('2025-10-26T00:30:00.000Z', 'Europe/Paris')).toBe('2025-10-26'); // 02:30 CEST
      expect(toLocalDate('2025-10-26T01:30:00.000Z', 'Europe/Paris')).toBe('2025-10-26'); // 02:30 CET
    });
  });

  describe('month and year ends', () => {
    it('rolls over a 31-day month at local midnight', () => {
      expect(toLocalDate('2025-01-31T22:59:59.999Z', 'Europe/Paris')).toBe('2025-01-31');
      expect(toLocalDate('2025-01-31T23:00:00.000Z', 'Europe/Paris')).toBe('2025-02-01');
    });

    it('rolls over the year at local midnight', () => {
      expect(toLocalDate('2025-12-31T22:59:59.999Z', 'Europe/Paris')).toBe('2025-12-31');
      expect(toLocalDate('2025-12-31T23:00:00.000Z', 'Europe/Paris')).toBe('2026-01-01');
    });

    it('rolls over the year in a negative-offset zone', () => {
      expect(toLocalDate('2026-01-01T04:59:59.999Z', 'America/New_York')).toBe('2025-12-31');
      expect(toLocalDate('2026-01-01T05:00:00.000Z', 'America/New_York')).toBe('2026-01-01');
    });

    it('accepts Date and epoch inputs as well as ISO strings', () => {
      const date = new Date('2025-05-05T12:00:00.000Z');
      expect(toLocalDate(date, 'UTC')).toBe('2025-05-05');
      expect(toLocalDate(date.getTime(), 'UTC')).toBe('2025-05-05');
    });

    it('rejects garbage instead of guessing a day', () => {
      expect(() => toLocalDate('not a date', 'UTC')).toThrow(RangeError);
      expect(() => toLocalDate('2025-06-01T00:00:00Z', 'Mars/Olympus')).toThrow(/Invalid time zone/);
    });
  });

  // The app's default zone is Europe/Paris and 2026 is the year it runs in, so the
  // current year's switch dates get their own block instead of relying on 2025.
  describe('Europe/Paris, 2026', () => {
    it('starts summer time on 2026-03-29 (02:00 CET becomes 03:00 CEST)', () => {
      expect(toLocalDate('2026-03-29T00:59:59.999Z', 'Europe/Paris')).toBe('2026-03-29');
      expect(toLocalDate('2026-03-29T01:00:00.000Z', 'Europe/Paris')).toBe('2026-03-29');
    });

    it('ends summer time on 2026-10-25 (03:00 CEST becomes 02:00 CET)', () => {
      // 02:30 local happens twice that morning; both belong to 2026-10-25.
      expect(toLocalDate('2026-10-25T00:30:00.000Z', 'Europe/Paris')).toBe('2026-10-25');
      expect(toLocalDate('2026-10-25T01:30:00.000Z', 'Europe/Paris')).toBe('2026-10-25');
    });

    it('moves local midnight by an hour across each 2026 switch', () => {
      // 2026-03-29 is still CET (UTC+1): midnight is 23:00Z the day before.
      expect(toLocalDate('2026-03-28T22:59:59.999Z', 'Europe/Paris')).toBe('2026-03-28');
      expect(toLocalDate('2026-03-28T23:00:00.000Z', 'Europe/Paris')).toBe('2026-03-29');
      // From 2026-03-30 it is CEST (UTC+2): midnight is 22:00Z the day before.
      expect(toLocalDate('2026-03-29T21:59:59.999Z', 'Europe/Paris')).toBe('2026-03-29');
      expect(toLocalDate('2026-03-29T22:00:00.000Z', 'Europe/Paris')).toBe('2026-03-30');
      // Same shift in reverse around 2026-10-25 / 2026-10-26.
      expect(toLocalDate('2026-10-24T21:59:59.999Z', 'Europe/Paris')).toBe('2026-10-24');
      expect(toLocalDate('2026-10-24T22:00:00.000Z', 'Europe/Paris')).toBe('2026-10-25');
      expect(toLocalDate('2026-10-25T22:59:59.999Z', 'Europe/Paris')).toBe('2026-10-25');
      expect(toLocalDate('2026-10-25T23:00:00.000Z', 'Europe/Paris')).toBe('2026-10-26');
    });

    it('measures a 23-hour and a 25-hour local day in 2026', () => {
      const springDay =
        (Date.parse('2026-03-29T22:00:00Z') - Date.parse('2026-03-28T23:00:00Z')) / 3_600_000;
      const autumnDay =
        (Date.parse('2026-10-25T23:00:00Z') - Date.parse('2026-10-24T22:00:00Z')) / 3_600_000;
      expect(springDay).toBe(23);
      expect(autumnDay).toBe(25);
    });

    it('rolls over the 2026 month and year ends at the right instant', () => {
      // 2026 is not a leap year: February has 28 days.
      expect(toLocalDate('2026-02-28T22:59:59.999Z', 'Europe/Paris')).toBe('2026-02-28');
      expect(toLocalDate('2026-02-28T23:00:00.000Z', 'Europe/Paris')).toBe('2026-03-01');
      expect(toLocalDate('2026-12-31T22:59:59.999Z', 'Europe/Paris')).toBe('2026-12-31');
      expect(toLocalDate('2026-12-31T23:00:00.000Z', 'Europe/Paris')).toBe('2027-01-01');
    });
  });
});

describe('calendar arithmetic', () => {
  it('adds days across a DST change without losing or gaining one', () => {
    expect(addDays('2025-03-08', 1)).toBe('2025-03-09'); // 23-hour day
    expect(addDays('2025-03-09', 1)).toBe('2025-03-10');
    expect(addDays('2025-11-01', 1)).toBe('2025-11-02'); // 25-hour day
    expect(addDays('2025-11-02', 1)).toBe('2025-11-03');
  });

  it('counts a DST day as exactly one calendar day', () => {
    expect(diffDays('2025-03-08', '2025-03-09')).toBe(1);
    expect(diffDays('2025-11-01', '2025-11-02')).toBe(1);
    // Sanity: the actual elapsed time of 2025-03-09 in New York is 23h.
    const springForwardHours =
      (Date.parse('2025-03-10T04:00:00Z') - Date.parse('2025-03-09T05:00:00Z')) / 3_600_000;
    expect(springForwardHours).toBe(23);
  });

  it('crosses month ends', () => {
    expect(addDays('2025-01-31', 1)).toBe('2025-02-01');
    expect(addDays('2025-02-28', 1)).toBe('2025-03-01'); // 2025 is not a leap year
    expect(addDays('2025-04-30', 1)).toBe('2025-05-01');
    expect(diffDays('2025-01-31', '2025-02-01')).toBe(1);
  });

  it('crosses year ends', () => {
    expect(addDays('2025-12-31', 1)).toBe('2026-01-01');
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
    expect(diffDays('2025-12-31', '2026-01-01')).toBe(1);
  });

  it('adds days across the 2026 Paris switches', () => {
    expect(addDays('2026-03-28', 1)).toBe('2026-03-29');
    expect(addDays('2026-03-29', 1)).toBe('2026-03-30');
    expect(addDays('2026-10-24', 1)).toBe('2026-10-25');
    expect(addDays('2026-10-25', 1)).toBe('2026-10-26');
    expect(diffDays('2026-03-28', '2026-03-30')).toBe(2);
    expect(diffDays('2026-10-24', '2026-10-26')).toBe(2);
    // 2026 is not a leap year.
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
    expect(diffDays('2026-02-28', '2026-03-01')).toBe(1);
  });

  it('handles leap days', () => {
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29');
    expect(addDays('2024-02-29', 1)).toBe('2024-03-01');
    expect(diffDays('2024-02-28', '2024-03-01')).toBe(2);
  });

  it('validates dates strictly', () => {
    expect(isValidLocalDate('2024-02-29')).toBe(true);
    expect(isValidLocalDate('2025-02-29')).toBe(false);
    expect(isValidLocalDate('2025-13-01')).toBe(false);
    expect(isValidLocalDate('2025-06-31')).toBe(false);
    expect(isValidLocalDate('15/06/2025')).toBe(false);
    expect(() => addDays('2025-02-30', 1)).toThrow(/Invalid local date/);
  });

  it('builds inclusive day ranges and rejects absurd ones', () => {
    expect(eachDay('2025-12-30', '2026-01-02')).toEqual([
      '2025-12-30',
      '2025-12-31',
      '2026-01-01',
      '2026-01-02',
    ]);
    expect(eachDay('2025-03-08', '2025-03-10')).toHaveLength(3); // across DST
    expect(() => eachDay('2010-01-01', '2025-01-01')).toThrow(/Range too large/);
  });
});
