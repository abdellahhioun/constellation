import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Habit } from '../lib/types';
import { longDate, plural, pluralDays } from '../lib/dates';

interface TodayPanelProps {
  status: 'loading' | 'ready' | 'error';
  habits: Habit[];
  today: string;
  timeZone: string;
  error: string | null;
  notice: string | null;
  pending: ReadonlySet<string>;
  creating: boolean;
  lastToggled: { habitId: string; name: string; checked: boolean } | null;
  onToggle: (habit: Habit) => void;
  onAdd: (name: string) => Promise<boolean>;
  onDelete: (habit: Habit) => void | Promise<void>;
  onRetry: () => void;
  onDismissNotice: () => void;
}

function Ring({ habit, done }: { habit: Habit; done: boolean }) {
  const radius = 14;
  const circumference = 2 * Math.PI * radius;

  return (
    <span className="relative flex h-9 w-9 shrink-0 items-center justify-center" aria-hidden="true">
      <svg viewBox="0 0 32 32" className="h-9 w-9 -rotate-90">
        <circle
          cx="16"
          cy="16"
          r={radius}
          fill="none"
          stroke="rgba(238,233,255,0.16)"
          strokeWidth="1.25"
        />
        <circle
          cx="16"
          cy="16"
          r={radius}
          fill="none"
          stroke={habit.color}
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={done ? 0 : circumference}
          className="transition-[stroke-dashoffset] duration-[560ms] ease-[cubic-bezier(.2,.8,.2,1)]"
        />
      </svg>
      <span
        data-checked={done}
        className="absolute h-2 w-2 rounded-full transition-[transform,background-color,box-shadow] duration-300 ease-[cubic-bezier(.2,.9,.25,1.2)] data-[checked=true]:scale-125"
        style={{
          backgroundColor: done ? habit.color : 'rgba(242,235,221,0.24)',
          boxShadow: done ? `0 0 14px ${habit.color}80` : 'none',
        }}
      />
    </span>
  );
}

function SkeletonRows() {
  return (
    <ul className="space-y-1.5" aria-hidden="true">
      {[68, 84, 58, 76].map((width, index) => (
        <li
          key={index}
          className="flex items-center gap-3 rounded-[14px] border border-transparent px-3 py-3"
        >
          <span className="h-9 w-9 shrink-0 rounded-full border border-hairline bg-white/5" />
          <span
            className="relative h-3 overflow-hidden rounded-full bg-white/[0.07]"
            style={{ width: `${width}%` }}
          >
            <span className="absolute inset-0 animate-[shimmer_1.6s_infinite] bg-gradient-to-r from-transparent via-white/15 to-transparent" />
          </span>
        </li>
      ))}
    </ul>
  );
}

export default function TodayPanel({
  status,
  habits,
  today,
  timeZone,
  error,
  notice,
  pending,
  creating,
  lastToggled,
  onToggle,
  onAdd,
  onDelete,
  onRetry,
  onDismissNotice,
}: TodayPanelProps) {
  const [draft, setDraft] = useState('');
  const [adding, setAdding] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const keepRef = useRef<HTMLButtonElement | null>(null);
  const rowRefs = useRef(new Map<string, HTMLButtonElement>());

  const done = habits.filter((habit) => habit.streak.checkedToday).length;
  const total = habits.length;
  const progress = total === 0 ? 0 : done / total;

  const announcements = useMemo(() => {
    if (!lastToggled) return '';
    const habit = habits.find((item) => item.id === lastToggled.habitId);
    if (!habit) return '';
    return lastToggled.checked
      ? `${habit.name} checked. ${pluralDays(habit.streak.current)} in a row.`
      : `${habit.name} unchecked.`;
  }, [lastToggled, habits]);

  useEffect(() => {
    if (adding) inputRef.current?.focus();
  }, [adding]);

  // The safe choice takes focus when the confirm opens, so Enter never deletes by accident.
  useEffect(() => {
    if (confirmId) keepRef.current?.focus();
  }, [confirmId]);

  const move = useCallback((habitId: string, direction: 1 | -1) => {
    const ids = [...rowRefs.current.keys()];
    const index = ids.indexOf(habitId);
    const nextId = ids[(index + direction + ids.length) % ids.length];
    if (nextId) rowRefs.current.get(nextId)?.focus();
  }, []);

  const submit = async () => {
    const created = await onAdd(draft);
    if (created) {
      setDraft('');
      setAdding(false);
    }
  };

  return (
    <section
      aria-labelledby="today-heading"
      aria-busy={status === 'loading'}
      className="glass pointer-events-auto w-full rounded-t-[28px] px-5 pt-5 pb-[max(20px,env(safe-area-inset-bottom))] sm:px-6 md:rounded-[24px] md:pb-6"
    >
      <header className="flex items-start justify-between gap-4">
        <div>
          <p className="label">Tonight</p>
          <h2 id="today-heading" className="mt-2 font-display text-[19px] leading-tight text-parchment">
            {today ? longDate(today) : 'Reading the sky'}
          </h2>
        </div>
        <div className="text-right">
          <p className="numeral text-[30px] leading-none text-parchment">
            {status === 'ready' ? done : '—'}
            <span className="text-ash/70">/{status === 'ready' ? total : '—'}</span>
          </p>
          <p className="label mt-1.5">{plural(done, 'star')} lit</p>
        </div>
      </header>

      <div
        className="mt-5 h-[2px] w-full overflow-hidden rounded-full bg-white/10"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
        aria-label="Stars lit tonight"
      >
        <div
          className="h-full rounded-full bg-gold transition-[width] duration-500 ease-[cubic-bezier(.2,.8,.2,1)]"
          style={{ width: `${Math.round(progress * 100)}%`, boxShadow: '0 0 12px rgba(231,196,141,0.5)' }}
        />
      </div>

      <p aria-live="polite" className="sr-only">
        {announcements}
      </p>

      <div className="mt-5">
        {status === 'loading' && <SkeletonRows />}

        {status === 'error' && (
          <div role="alert" className="rounded-[16px] border border-rose/30 bg-rose/[0.06] p-4">
            <p className="font-display text-[17px] text-parchment">The sky went quiet.</p>
            <p className="mt-1.5 text-[13px] leading-relaxed text-ash">
              {error ?? 'Your habits could not be loaded.'}
            </p>
            <button
              type="button"
              onClick={onRetry}
              className="mt-3 rounded-full border border-hairline px-3.5 py-1.5 text-[12px] text-parchment transition-colors duration-150 hover:bg-white/5"
            >
              Try again
            </button>
          </div>
        )}

        {status === 'ready' && total === 0 && (
          <div className="rounded-[16px] border border-dashed border-hairline px-4 py-6 text-center">
            <p className="font-display text-[21px] leading-tight text-parchment">An empty sky</p>
            <p className="mx-auto mt-2 max-w-[26ch] text-[13px] leading-relaxed text-ash">
              Name one thing you want to do every day. It becomes your first star.
            </p>
          </div>
        )}

        {status === 'ready' && total > 0 && (
          <ul
            className="max-h-[46svh] space-y-1 overflow-y-auto pr-0.5 lg:max-h-[34svh]"
            aria-label="Today's habits"
          >
            {habits.map((habit) => {
              const checked = habit.streak.checkedToday;
              const isPending = pending.has(habit.id);
              return (
                <li key={habit.id} className="group">
                  {confirmId === habit.id && (
                    <div
                      role="group"
                      aria-label={`Remove ${habit.name}`}
                      onKeyDown={(event) => {
                        if (event.key === 'Escape') setConfirmId(null);
                      }}
                      className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-1.5 rounded-[14px] border border-rose/35 bg-rose/[0.07] px-3 py-2.5"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13.5px] leading-tight text-parchment">
                          Remove “{habit.name}”?
                        </span>
                        <span className="mt-0.5 block text-[11px] tracking-[0.02em] text-ash">
                          {habit.streak.longest > 0
                            ? `${pluralDays(habit.streak.longest)} of history goes with it.`
                            : 'No history to lose.'}
                        </span>
                      </span>
                      <span className="flex shrink-0 items-center gap-1.5">
                        <button
                          ref={keepRef}
                          type="button"
                          onClick={() => setConfirmId(null)}
                          className="rounded-full border border-hairline px-3 py-1.5 text-[11.5px] text-parchment transition-colors duration-150 hover:bg-white/5 focus-visible:ring-2 focus-visible:ring-gold/70 focus-visible:outline-none"
                        >
                          Keep
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmId(null);
                            void onDelete(habit);
                          }}
                          className="rounded-full border border-rose/50 bg-rose/15 px-3 py-1.5 text-[11.5px] font-medium text-rose transition-colors duration-150 hover:bg-rose/25 focus-visible:ring-2 focus-visible:ring-rose/70 focus-visible:outline-none"
                        >
                          Remove
                        </button>
                      </span>
                    </div>
                  )}
                  <div
                    data-checked={checked}
                    className={`${
                      confirmId === habit.id ? 'hidden' : 'flex'
                    } items-center gap-0.5 rounded-[14px] border border-transparent transition-[background-color,border-color] duration-150 ease-out hover:border-hairline hover:bg-white/[0.04] focus-within:border-hairline data-[checked=true]:border-white/[0.07] data-[checked=true]:bg-white/[0.025]`}
                  >
                  <button
                    ref={(node) => {
                      if (node) rowRefs.current.set(habit.id, node);
                      else rowRefs.current.delete(habit.id);
                    }}
                    type="button"
                    aria-pressed={checked}
                    data-checked={checked}
                    onClick={() => onToggle(habit)}
                    onKeyDown={(event) => {
                      if (event.key === 'ArrowDown') {
                        event.preventDefault();
                        move(habit.id, 1);
                      } else if (event.key === 'ArrowUp') {
                        event.preventDefault();
                        move(habit.id, -1);
                      }
                    }}
                    className="flex w-full items-center gap-3 rounded-[14px] px-3 py-2.5 text-left transition-transform duration-150 ease-out active:scale-[0.995]"
                  >
                    <Ring habit={habit} done={checked} />
                    <span className="min-w-0 flex-1">
                      <span
                        className="block truncate text-[14px] leading-tight text-parchment transition-opacity duration-200 data-[checked=true]:opacity-60"
                        data-checked={checked}
                      >
                        {habit.name}
                      </span>
                      <span className="mt-0.5 block text-[11px] tracking-[0.02em] text-ash">
                        {checked
                          ? `${pluralDays(habit.streak.current)} in a row`
                          : habit.streak.current > 0
                            ? `${pluralDays(habit.streak.current)} before today`
                            : 'Not lit yet'}
                      </span>
                    </span>
                    <span
                      className="numeral shrink-0 text-[17px] leading-none transition-colors duration-200"
                      style={{ color: checked ? habit.color : 'rgba(154,148,168,0.85)' }}
                      aria-label={`${pluralDays(habit.streak.current)} streak`}
                    >
                      {habit.streak.current}
                      <span className="ml-0.5 font-sans text-[10px] tracking-[0.08em] text-ash">d</span>
                    </span>
                    {isPending && (
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-gold"
                      />
                    )}
                  </button>
                    <button
                      type="button"
                      onClick={() => setConfirmId(habit.id)}
                      aria-label={`Remove ${habit.name}`}
                      title={`Remove ${habit.name}`}
                      className="mr-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ash/60 transition-[opacity,color,background-color] duration-150 ease-out hover:bg-white/5 hover:text-rose focus-visible:text-parchment focus-visible:ring-2 focus-visible:ring-gold/70 focus-visible:outline-none group-hover:text-ash max-md:text-ash/80 md:opacity-0 md:focus-visible:opacity-100 md:group-hover:opacity-100"
                    >
                      <svg
                        viewBox="0 0 16 16"
                        className="h-3.5 w-3.5"
                        aria-hidden="true"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M3 4.5h10M6.5 4.5V3.2h3v1.3M4.4 4.5l.5 8.1h6.2l.5-8.1M6.6 6.8v3.6M9.4 6.8v3.6" />
                      </svg>
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {notice && (
        <div
          role="status"
          className="mt-4 flex items-start justify-between gap-3 rounded-[14px] border border-gold/25 bg-gold/[0.07] px-3.5 py-2.5"
        >
          <p className="text-[12.5px] leading-snug text-parchment">{notice}</p>
          <button
            type="button"
            onClick={onDismissNotice}
            className="shrink-0 text-[11px] tracking-[0.08em] text-ash uppercase hover:text-parchment"
          >
            Dismiss
          </button>
        </div>
      )}

      <footer className="mt-5 border-t border-hairline pt-4">
        {adding ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
            className="flex items-center gap-2"
          >
            <input
              ref={inputRef}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  setAdding(false);
                  setDraft('');
                }
              }}
              placeholder="Read ten pages"
              aria-label="New habit name"
              maxLength={80}
              className="min-w-0 flex-1 rounded-full border border-hairline bg-black/20 px-3.5 py-2 text-[13px] text-parchment placeholder:text-ash/60 focus:border-gold/60 focus:outline-none"
            />
            <button
              type="submit"
              disabled={creating || draft.trim().length === 0}
              className="rounded-full bg-gold px-3.5 py-2 text-[12px] font-medium text-ink transition-opacity duration-150 disabled:opacity-40"
            >
              {creating ? 'Lighting…' : 'Light it'}
            </button>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="flex items-center gap-2 text-[12.5px] text-ash transition-colors duration-150 hover:text-parchment"
          >
            <span aria-hidden="true" className="text-[15px] leading-none">
              +
            </span>
            New star
          </button>
        )}
        <p className="mt-3 text-[11px] text-ash/70">
          Arrow keys move between habits · Space checks one off
          {timeZone ? ` · ${timeZone.replace(/_/g, ' ')}` : ''}
        </p>
      </footer>
    </section>
  );
}
