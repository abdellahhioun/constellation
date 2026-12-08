/**
 * Local-date arithmetic.
 *
 * A habit check-in is a *civil* fact ("I ran on the 9th of March"), not an
 * instant. So check-ins are stored as `YYYY-MM-DD` strings in the user's own
 * timezone, and day arithmetic never touches epoch milliseconds.
 *
 * That matters: a DST day is 23 or 25 hours long, so `diff / 86_400_000` is
 * wrong twice a year. Everything here counts calendar days instead.
 */

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export class InvalidTimeZoneError extends Error {
  override readonly name = 'InvalidTimeZoneError';
  constructor(timeZone: string) {
    super(`Invalid time zone: ${timeZone}`);
  }
}

export class InvalidLocalDateError extends Error {
  override readonly name = 'InvalidLocalDateError';
  constructor(value: string) {
    super(`Invalid local date (expected YYYY-MM-DD): ${value}`);
  }
}

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  const cached = formatters.get(timeZone);
  if (cached) return cached;
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  formatters.set(timeZone, formatter);
  return formatter;
}

/** Throws InvalidTimeZoneError unless the IANA zone is understood by this Node build. */
export function assertTimeZone(timeZone: string): string {
  if (typeof timeZone !== 'string' || timeZone.trim() === '') {
    throw new InvalidTimeZoneError(String(timeZone));
  }
  try {
    formatterFor(timeZone);
  } catch {
    throw new InvalidTimeZoneError(timeZone);
  }
  return timeZone;
}

export function isValidTimeZone(timeZone: string): boolean {
  try {
    assertTimeZone(timeZone);
    return true;
  } catch {
    return false;
  }
}

/** The civil date of an instant, as seen from `timeZone`. */
export function toLocalDate(instant: Date | number | string, timeZone: string): string {
  const date = instant instanceof Date ? instant : new Date(instant);
  if (Number.isNaN(date.getTime())) {
    throw new RangeError(`Invalid instant: ${String(instant)}`);
  }
  const parts = formatterFor(assertTimeZone(timeZone)).formatToParts(date);
  let year = '';
  let month = '';
  let day = '';
  for (const part of parts) {
    if (part.type === 'year') year = part.value;
    else if (part.type === 'month') month = part.value;
    else if (part.type === 'day') day = part.value;
  }
  return `${year.padStart(4, '0')}-${month}-${day}`;
}

/** Minutes east of UTC for an instant in a zone (positive = ahead of UTC). */
export function utcOffsetMinutes(instant: Date, timeZone: string): number {
  const parts = formatterFor(assertTimeZone(timeZone)).formatToParts(instant);
  const pick = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? '0');
  const asUtc = Date.UTC(
    pick('year'),
    pick('month') - 1,
    pick('day'),
    pick('hour') % 24,
    pick('minute'),
    pick('second'),
  );
  return Math.round((asUtc - Math.floor(instant.getTime() / 1000) * 1000) / 60_000);
}

interface Ymd {
  y: number;
  m: number;
  d: number;
}

function parseYmd(localDate: string): Ymd {
  const match = DATE_RE.exec(localDate);
  if (!match) throw new InvalidLocalDateError(localDate);
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const probe = new Date(Date.UTC(y, m - 1, d));
  if (probe.getUTCFullYear() !== y || probe.getUTCMonth() !== m - 1 || probe.getUTCDate() !== d) {
    throw new InvalidLocalDateError(localDate);
  }
  return { y, m, d };
}

function formatYmd({ y, m, d }: Ymd): string {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function isValidLocalDate(value: string): boolean {
  try {
    parseYmd(value);
    return true;
  } catch {
    return false;
  }
}

/** Calendar-day addition. `addDays('2025-12-31', 1) === '2026-01-01'`. */
export function addDays(localDate: string, days: number): string {
  const { y, m, d } = parseYmd(localDate);
  const moved = new Date(Date.UTC(y, m - 1, d + days));
  return formatYmd({
    y: moved.getUTCFullYear(),
    m: moved.getUTCMonth() + 1,
    d: moved.getUTCDate(),
  });
}

/** Signed calendar-day difference: `diffDays('2025-12-31', '2026-01-01') === 1`. */
export function diffDays(from: string, to: string): number {
  const a = parseYmd(from);
  const b = parseYmd(to);
  return Math.round(
    (Date.UTC(b.y, b.m - 1, b.d) - Date.UTC(a.y, a.m - 1, a.d)) / 86_400_000,
  );
}

/** Inclusive list of days from → to. Capped so a bad query cannot allocate forever. */
export function eachDay(from: string, to: string, cap = 3_660): string[] {
  const span = diffDays(from, to);
  if (span < 0) return [];
  if (span + 1 > cap) throw new RangeError(`Range too large: ${span + 1} days`);
  const out: string[] = [];
  for (let i = 0; i <= span; i += 1) out.push(addDays(from, i));
  return out;
}

export function todayIn(timeZone: string, now: Date = new Date()): string {
  return toLocalDate(now, timeZone);
}
