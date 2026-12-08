import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '../lib/api';
import type { StatsResponse } from '../lib/types';

export interface StatsState {
  status: 'loading' | 'ready' | 'error';
  data: StatsResponse | null;
  error: string | null;
  reload: () => void;
}

export function useStats(days = 182): StatsState {
  const [status, setStatus] = useState<StatsState['status']>('loading');
  const [data, setData] = useState<StatsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [key, setKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    setStatus((current) => (current === 'ready' ? current : 'loading'));

    api
      .stats(days, controller.signal)
      .then((payload) => {
        if (cancelled) return;
        setData(payload);
        setStatus('ready');
        setError(null);
      })
      .catch((cause: unknown) => {
        if (cancelled) return;
        setError(cause instanceof ApiError ? cause.message : 'The record could not be read.');
        setStatus('error');
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [days, key]);

  const reload = useCallback(() => setKey((value) => value + 1), []);

  return { status, data, error, reload };
}
