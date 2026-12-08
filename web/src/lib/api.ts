import type {
  CheckInResponse,
  HabitsResponse,
  HealthResponse,
  StatsResponse,
} from './types';

/** Every outbound call is bounded: the UI must never hang on a dead server. */
export const REQUEST_TIMEOUT_MS = 10_000;

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status = 0, code = 'NETWORK') {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
  timeoutMs?: number;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, signal, timeoutMs = REQUEST_TIMEOUT_MS } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const abortFromOuter = () => controller.abort();
  signal?.addEventListener('abort', abortFromOuter, { once: true });

  try {
    const response = await fetch(path, {
      method,
      headers: body === undefined ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });

    if (!response.ok) {
      const payload = (await response.json().catch(() => null)) as
        | { message?: string; code?: string }
        | null;
      throw new ApiError(
        payload?.message ?? `Request failed with status ${response.status}`,
        response.status,
        payload?.code ?? 'HTTP_ERROR',
      );
    }

    if (response.status === 204) return undefined as T;
    return (await response.json()) as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (controller.signal.aborted) {
      throw new ApiError('The server took too long to answer.', 0, 'TIMEOUT');
    }
    throw new ApiError('The server is unreachable.', 0, 'NETWORK');
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abortFromOuter);
  }
}

export const api = {
  health: (signal?: AbortSignal) => request<HealthResponse>('/api/health', { signal }),

  habits: (signal?: AbortSignal) => request<HabitsResponse>('/api/habits', { signal }),

  createHabit: (name: string, signal?: AbortSignal) =>
    request<{ today: string; timeZone: string; habit: HabitsResponse['habits'][number] }>(
      '/api/habits',
      {
        method: 'POST',
        body: { name },
        signal,
      },
    ),

  /** Deletes the habit and, by cascade, every check-in attached to it. */
  deleteHabit: (habitId: string, signal?: AbortSignal) =>
    request<void>(`/api/habits/${encodeURIComponent(habitId)}`, {
      method: 'DELETE',
      signal,
    }),

  checkIn: (habitId: string, signal?: AbortSignal) =>
    request<CheckInResponse>(`/api/habits/${encodeURIComponent(habitId)}/checkins`, {
      method: 'POST',
      body: {},
      signal,
    }),

  undoCheckIn: (habitId: string, date: string, signal?: AbortSignal) =>
    request<void>(
      `/api/habits/${encodeURIComponent(habitId)}/checkins/${encodeURIComponent(date)}`,
      { method: 'DELETE', signal },
    ),

  stats: (days = 182, signal?: AbortSignal) =>
    request<StatsResponse>(`/api/stats?days=${days}`, { signal }),
};
