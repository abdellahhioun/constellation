/**
 * Calendar helpers.
 *
 * The server owns "what day is it in the user's zone" — the client only formats
 * the `YYYY-MM-DD` civil dates it receives. The one thing read off a clock here
 * is the time of day for the greeting, and it is read in the app's zone
 * (`hourIn`), never in the machine's zone.
 */

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** Parses a civil date as UTC midnight so it never shifts across a timezone. */
export function parseCivilDate(date: string): Date {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1));
}

export function formatCivilDate(
  date: string,
  options: Intl.DateTimeFormatOptions = { month: 'long', day: 'numeric', year: 'numeric' },
): string {
  return new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(
    parseCivilDate(date),
  );
}

export function longDate(date: string): string {
  return formatCivilDate(date, { weekday: 'long', month: 'long', day: 'numeric' });
}

export function shortDate(date: string): string {
  return formatCivilDate(date, { month: 'short', day: 'numeric' });
}

export function monthName(date: string): string {
  return MONTHS[parseCivilDate(date).getUTCMonth()] ?? '';
}

export function monthShort(date: string): string {
  return monthName(date).slice(0, 3);
}

export function weekdayName(date: string): string {
  return WEEKDAYS[parseCivilDate(date).getUTCDay()] ?? '';
}

export function weekdayShort(date: string): string {
  return weekdayName(date).slice(0, 3);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((parseCivilDate(to).getTime() - parseCivilDate(from).getTime()) / 86_400_000);
}

export function addDays(date: string, days: number): string {
  const next = parseCivilDate(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString().slice(0, 10);
}

export function greetingFor(hour: number): string {
  if (hour < 5) return 'Late night';
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

/**
 * The hour (0–23) at `instant` in `timeZone`.
 *
 * Deliberately zone-explicit: the greeting has to agree with the civil date the
 * server sent, so it is read off the app's zone rather than the machine clock.
 * `h23` keeps midnight at 00 instead of 24.
 */
export function hourIn(timeZone: string, instant: Date = new Date()): number {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(instant);
    const hour = parts.find((part) => part.type === 'hour')?.value;
    const parsed = Number.parseInt(hour ?? '', 10);
    return Number.isNaN(parsed) ? 0 : parsed % 24;
  } catch {
    // An unknown zone is a server bug; degrade to UTC instead of throwing in render.
    return instant.getUTCHours();
  }
}

/** The greeting for a moment, in the app's zone. */
export function greetingIn(timeZone: string, instant: Date = new Date()): string {
  return greetingFor(hourIn(timeZone, instant));
}

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}

export function percent(value: number): string {
  return `${Math.round(value * 100)}%`;
}

export function pluralDays(count: number): string {
  return plural(count, 'day');
}
