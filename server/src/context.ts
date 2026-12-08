import type { Db } from './db.js';
import * as repo from './repo.js';
import { assertTimeZone } from './lib/time.js';

/** Everything a route needs, injected so tests can control the clock and db. */
export interface AppContext {
  db: Db;
  now: () => Date;
  defaultTimeZone: string;
  outboundTimeoutMs: number;
}

export class HttpError extends Error {
  override readonly name = 'HttpError';
  constructor(
    readonly statusCode: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export const notFound = (what: string) => new HttpError(404, 'NOT_FOUND', `${what} not found`);

/**
 * Query param wins, then the stored preference, then the server default.
 * An explicitly invalid zone is a client error — silently guessing would put
 * check-ins on the wrong calendar day.
 */
export function resolveTimeZone(ctx: AppContext, requested?: string): string {
  if (requested !== undefined) {
    return assertTimeZone(requested);
  }
  const stored = repo.getSetting(ctx.db, 'timezone');
  return stored ?? ctx.defaultTimeZone;
}

export function parseInstant(value: string, field: string): Date {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new HttpError(400, 'INVALID_INSTANT', `${field} must be an ISO-8601 instant`);
  }
  return date;
}
