/**
 * Every outbound call in this server goes through here.
 *
 * A local habit tracker must never hang because a remote endpoint is slow, so
 * each request is bounded by an explicit timeout (3s by default) and reports a
 * typed TimeoutError the routes can degrade from.
 */

export class TimeoutError extends Error {
  override readonly name = 'TimeoutError';
  readonly code = 'ETIMEDOUT';
  readonly timeoutMs: number;
  constructor(url: string, timeoutMs: number) {
    super(`Request to ${url} timed out after ${timeoutMs}ms`);
    this.timeoutMs = timeoutMs;
  }
}

export const DEFAULT_TIMEOUT_MS = 3_000;

export interface FetchWithTimeoutOptions extends RequestInit {
  /** Milliseconds before the request is aborted. Defaults to 3000. */
  timeoutMs?: number;
}

export async function fetchWithTimeout(
  url: string | URL,
  options: FetchWithTimeoutOptions = {},
): Promise<Response> {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, signal: callerSignal, ...init } = options;
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new RangeError(`timeoutMs must be a positive number, got ${timeoutMs}`);
  }

  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  const signal = callerSignal
    ? AbortSignal.any([callerSignal, timeoutSignal])
    : timeoutSignal;

  try {
    return await fetch(url, { ...init, signal });
  } catch (error) {
    if (timeoutSignal.aborted && !callerSignal?.aborted) {
      throw new TimeoutError(String(url), timeoutMs);
    }
    throw error;
  }
}

export async function fetchJsonWithTimeout<T>(
  url: string | URL,
  options: FetchWithTimeoutOptions = {},
): Promise<T> {
  const response = await fetchWithTimeout(url, {
    ...options,
    headers: { accept: 'application/json', ...(options.headers ?? {}) },
  });
  if (!response.ok) {
    throw new Error(`Request to ${String(url)} failed with ${response.status}`);
  }
  return (await response.json()) as T;
}
