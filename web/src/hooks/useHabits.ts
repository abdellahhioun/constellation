import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError } from '../lib/api';
import type { Habit, StreakSummary } from '../lib/types';

export type LoadStatus = 'loading' | 'ready' | 'error';

export interface HabitsStore {
  status: LoadStatus;
  habits: Habit[];
  today: string;
  timeZone: string;
  error: string | null;
  notice: string | null;
  pending: ReadonlySet<string>;
  creating: boolean;
  lastToggled: { habitId: string; name: string; checked: boolean } | null;
  clearNotice: () => void;
  reload: () => void;
  toggle: (habit: Habit) => Promise<void>;
  addHabit: (name: string) => Promise<boolean>;
}

function optimistic(streak: StreakSummary, checked: boolean): StreakSummary {
  if (checked) {
    return {
      ...streak,
      checkedToday: true,
      current: streak.current + 1,
      longest: Math.max(streak.longest, streak.current + 1),
    };
  }
  return {
    ...streak,
    checkedToday: false,
    current: Math.max(0, streak.current - 1),
  };
}

export function useHabits(): HabitsStore {
  const [status, setStatus] = useState<LoadStatus>('loading');
  const [habits, setHabits] = useState<Habit[]>([]);
  const [today, setToday] = useState('');
  const [timeZone, setTimeZone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());
  const [creating, setCreating] = useState(false);
  const [lastToggled, setLastToggled] = useState<HabitsStore['lastToggled']>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    setStatus((current) => (current === 'ready' ? current : 'loading'));

    api
      .habits(controller.signal)
      .then((payload) => {
        if (cancelled) return;
        setHabits(payload.habits);
        setToday(payload.today);
        setTimeZone(payload.timeZone);
        setStatus('ready');
        setError(null);
      })
      .catch((cause: unknown) => {
        if (cancelled) return;
        setError(cause instanceof ApiError ? cause.message : 'Something went wrong loading your sky.');
        setStatus('error');
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [reloadKey]);

  const reload = useCallback(() => setReloadKey((key) => key + 1), []);

  const clearNotice = useCallback(() => setNotice(null), []);

  const toggle = useCallback(
    async (habit: Habit) => {
      if (pending.has(habit.id)) return;
      const wasChecked = habit.streak.checkedToday;

      setPending((current) => new Set(current).add(habit.id));
      setLastToggled({ habitId: habit.id, name: habit.name, checked: !wasChecked });
      setHabits((current) =>
        current.map((item) =>
          item.id === habit.id ? { ...item, streak: optimistic(item.streak, !wasChecked) } : item,
        ),
      );
      setError(null);

      try {
        if (wasChecked) {
          await api.undoCheckIn(habit.id, today);
          setReloadKey((key) => key + 1);
        } else {
          const response = await api.checkIn(habit.id);
          setHabits((current) =>
            current.map((item) =>
              item.id === habit.id ? { ...item, streak: response.streak } : item,
            ),
          );
        }
      } catch (cause) {
        setHabits((current) => current.map((item) => (item.id === habit.id ? habit : item)));
        setNotice(
          cause instanceof ApiError ? cause.message : 'That check-in did not reach the server.',
        );
      } finally {
        setPending((current) => {
          const next = new Set(current);
          next.delete(habit.id);
          return next;
        });
      }
    },
    [pending, today],
  );

  const addHabit = useCallback(async (name: string) => {
    const trimmed = name.trim();
    if (trimmed.length === 0) return false;
    setCreating(true);
    setError(null);
    try {
      const response = await api.createHabit(trimmed);
      setHabits((current) => [...current, response.habit].sort((a, b) => a.sortOrder - b.sortOrder));
      setToday(response.today);
      setTimeZone(response.timeZone);
      return true;
    } catch (cause) {
      setNotice(cause instanceof ApiError ? cause.message : 'Could not name that star.');
      return false;
    } finally {
      if (mounted.current) setCreating(false);
    }
  }, []);

  return {
    status,
    habits,
    today,
    timeZone,
    error,
    notice,
    pending,
    creating,
    lastToggled,
    clearNotice,
    reload,
    toggle,
    addHabit,
  };
}
