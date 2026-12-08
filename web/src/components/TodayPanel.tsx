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
  /** Bumped by the page when something outside the panel asks to add a star. */
  composerSignal?: number;
}

/** A four-point star, the mark a lit habit leaves in its ring. */
function LitStar({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="none">
      <path
        d="M12 3c.55 4.1 2.35 5.9 6.45 6.45C14.35 10 12.55 11.8 12 15.9c-.55-4.1-2.35-5.9-6.45-6.45C9.65 8.9 11.45 7.1 12 3Z"
        fill="currentColor"
      />
      <circle cx="17.8" cy="17.4" r="1.2" fill="currentColor" opacity="0.65" />
    </svg>
  );
}

function Ring({ habit, done, spark }: { habit: Habit; done: boolean; spark: boolean }) {
  const radius = 14;
  const circumference = 2 * Math.PI * radius;
  const progress = done ? 1 : 0;

  return (
    <span
      aria-hidden="true"
      className={`relative flex h-9 w-9 shrink-0 items-center justify-center ${spark ? 'spark' : ''}`}
    >
      <svg viewBox="0 0 32 32" className="absolute inset-0 h-9 w-9 -rotate-90">
        <circle cx="16" cy="16" r={radius} fill="none" stroke="rgba(246,239,226,0.16)" strokeWidth="1.4" />
        <circle
          cx="16"
          cy="16"
          r={radius}
          fill="none"
          stroke="var(--color-gold)"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - progress)}
          style={{ transition: 'stroke-dashoffset 620ms cubic-bezier(0.2,0.8,0.2,1)' }}
        />
      </svg>
      {done ? (
        <LitStar className="relative h-4 w-4 text-gold-bright" />
      ) : (
        <span className="relative font-mono text-[10px] leading-none tracking-tight text-ash/80">
          {habit.streak.current > 0 ? habit.streak.current : '·'}
        </span>
      )}
    </span>
  );
}

function SkeletonRows() {
  return (
    <div className="space-y-2" aria-hidden="true">
      {[0, 1, 2].map((index) => (
        <div
          key={index}
          className="flex items-center gap-3 rounded-[15px] border border-hairline/60 px-3 py-3.5"
        >
          <span className="h-9 w-9 shrink-0 animate-pulse rounded-full bg-white/[0.06]" />
          <span className="flex-1 space-y-2">
            <span className="block h-2.5 w-2/5 animate-pulse rounded-full bg-white/[0.07]" />
            <span className="block h-2 w-1/4 animate-pulse rounded-full bg-white/[0.04]" />
          </span>
        </div>
      ))}
    </div>
  );
}

function TrashIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className={className} fill="none">
      <path
        d="M2.5 4.5h11M6 4.5V3h4v1.5M4 4.5l.6 8a1 1 0 0 0 1 .9h4.8a1 1 0 0 0 1-.9l.6-8M6.5 7v4M9.5 7v4"
        stroke="currentColor"
        strokeWidth="1.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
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
  composerSignal = 0,
}: TodayPanelProps) {
  const [draft, setDraft] = useState('');
  const [adding, setAdding] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const keepRef = useRef<HTMLButtonElement | null>(null);
  const rowRefs = useRef(new Map<string, HTMLButtonElement>());

  const done = habits.filter((habit) => habit.streak.checkedToday).length;
  const total = habits.length;
  const busy = status === 'loading';
  const ratio = total === 0 ? 0 : done / total;

  const openComposer = useCallback(() => {
    setAdding(true);
    requestAnimationFrame(() => inputRef.current?.focus());
  }, []);

  // The page can ask for the composer (hero button, "N"). Wait for the input to
  // mount before focusing, then bring it into view on short screens.
  const focusPending = useRef(false);
  useEffect(() => {
    if (composerSignal <= 0) return;
    focusPending.current = true;
    setAdding(true);
  }, [composerSignal]);

  useEffect(() => {
    if (!adding || !focusPending.current) return;
    focusPending.current = false;
    const node = inputRef.current;
    if (!node) return;
    if (typeof node.scrollIntoView === 'function') {
      node.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
    node.focus({ preventScroll: true });
  }, [adding]);

  // Escape always leaves the delete confirmation without touching the habit.
  useEffect(() => {
    if (!confirmId) return;
    keepRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setConfirmId(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirmId]);

  const ordered = useMemo(() => habits, [habits]);

  const moveFocus = (fromId: string, delta: number) => {
    const index = ordered.findIndex((habit) => habit.id === fromId);
    if (index < 0) return;
    const next = ordered[(index + delta + ordered.length) % ordered.length];
    if (next) rowRefs.current.get(next.id)?.focus();
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const name = draft.trim();
    if (!name || creating) return;
    const ok = await onAdd(name);
    if (ok) {
      setDraft('');
      setAdding(false);
    }
  };

  return (
    <section
      role="region"
      aria-label={longDate(today)}
      aria-busy={busy}
      className="glass relative flex w-full flex-col overflow-hidden rounded-[26px] lg:max-h-[min(80svh,680px)]"
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-gold/50 to-transparent"
      />

      <header className="px-5 pb-4 pt-5 sm:px-6 sm:pt-6">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="label">
              Tonight
              <span className="px-2 text-gold/50">/</span>
              <span className="normal-case tracking-[0.08em]">{timeZone}</span>
            </p>
            <h2 className="display mt-2 text-[23px] leading-[1.06] text-parchment sm:text-[25px]">
              {longDate(today)}
            </h2>
          </div>

          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={done}
            aria-label="Tonight's progress"
            className="relative flex h-12 w-12 shrink-0 items-center justify-center"
          >
            <svg viewBox="0 0 48 48" className="absolute inset-0 h-12 w-12 -rotate-90" aria-hidden="true">
              <circle cx="24" cy="24" r="21" fill="none" stroke="rgba(246,239,226,0.13)" strokeWidth="1.5" />
              <circle
                cx="24"
                cy="24"
                r="21"
                fill="none"
                stroke="var(--color-gold)"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 21}
                strokeDashoffset={2 * Math.PI * 21 * (1 - ratio)}
                style={{ transition: 'stroke-dashoffset 700ms cubic-bezier(0.2,0.8,0.2,1)' }}
              />
            </svg>
            <span className="numeral text-[12px] leading-none text-parchment">
              {done}
              <span className="text-ash/50">/{total}</span>
            </span>
          </div>
        </div>

        <div className="mt-4 flex items-baseline justify-between gap-3 border-t border-hairline pt-3">
          <p className="font-display text-[12.5px] italic leading-none text-ash/75">
            {total === 0
              ? 'Nothing to keep yet'
              : done === total
                ? 'Complete — the sky holds'
                : `${plural(total - done, 'star')} still dark`}
          </p>
          <p className="label">{Math.round(ratio * 100)}% kept</p>
        </div>
      </header>

      {notice && (
        <div className="mx-5 mb-3 flex items-center gap-2 border-l border-gold/60 bg-gold/[0.06] px-3 py-2 sm:mx-6">
          <p className="flex-1 text-[12.5px] leading-snug text-parchment/85">{notice}</p>
          <button
            type="button"
            onClick={onDismissNotice}
            aria-label="Dismiss notice"
            className="rounded p-1 text-ash/70 transition-colors hover:text-parchment"
          >
            <svg viewBox="0 0 12 12" className="h-3 w-3" aria-hidden="true" fill="none">
              <path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 sm:px-4">
        {busy ? (
          <div className="px-2 pb-4">
            <SkeletonRows />
          </div>
        ) : status === 'error' ? (
          <div
            role="alert"
            className="mx-2 mb-4 border border-rose/25 bg-rose/[0.05] px-4 py-4"
            style={{ borderRadius: 15 }}
          >
            <p className="label text-rose/70">Signal lost</p>
            <p className="mt-2 text-[13.5px] leading-snug text-parchment/90">
              {error ?? 'The server is unreachable.'}
            </p>
            <button
              type="button"
              onClick={onRetry}
              className="mt-3 rounded-full border border-gold/40 px-4 py-1.5 font-mono text-[10.5px] uppercase tracking-[0.16em] text-gold transition-colors duration-200 hover:border-gold/70 hover:bg-gold/10"
            >
              Try again
            </button>
          </div>
        ) : total === 0 ? (
          <div className="flex flex-col items-center px-5 pb-6 pt-3 text-center">
            <svg viewBox="0 0 64 64" aria-hidden="true" className="h-14 w-14" fill="none">
              <path d="M32 12v40M12 32h40" stroke="rgba(246,239,226,0.12)" strokeWidth="0.7" />
              <path
                d="M32 20c1 7.4 4.6 11 12 12-7.4 1-11 4.6-12 12-1-7.4-4.6-11-12-12 7.4-1 11-4.6 12-12Z"
                fill="rgba(230,192,136,0.8)"
              />
              <circle cx="47" cy="18" r="1.5" fill="rgba(246,239,226,0.45)" />
              <circle cx="17" cy="47" r="1.2" fill="rgba(246,239,226,0.3)" />
            </svg>
            <p className="display mt-4 text-[22px] leading-none text-parchment">An empty sky</p>
            <p className="mt-2.5 max-w-[26ch] text-[13px] leading-relaxed text-ash">
              Name your first star. It keeps tonight’s light.
            </p>
            <button
              type="button"
              onClick={openComposer}
              className="mt-4 rounded-full border border-gold/45 px-5 py-2 font-mono text-[10.5px] uppercase tracking-[0.18em] text-gold transition-colors duration-200 hover:border-gold/80 hover:bg-gold/10"
            >
              New star
            </button>
          </div>
        ) : (
          <ul className="space-y-1.5 px-2 pb-3" aria-label="Habits to keep tonight">
            {ordered.map((habit, index) => {
              const checked = habit.streak.checkedToday;
              const atRisk = !checked && habit.streak.current > 0;
              const isPending = pending.has(habit.id);
              const confirming = confirmId === habit.id;
              const spark = lastToggled?.habitId === habit.id && lastToggled.checked;

              return (
                <li
                  key={habit.id}
                  className="stagger-row"
                  style={{ animationDelay: `${Math.min(index, 8) * 45}ms` }}
                >
                  {confirming ? (
                    <div className="flex flex-wrap items-center gap-2 rounded-[15px] border border-rose/30 bg-rose/[0.06] px-3 py-2.5">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] leading-tight text-parchment">
                          Remove “{habit.name}”?
                        </span>
                        <span className="mt-1 block font-mono text-[9.5px] uppercase tracking-[0.12em] text-ash/60">
                          {pluralDays(habit.streak.longest)} of history goes with it.
                        </span>
                      </span>
                      <button
                        type="button"
                        ref={keepRef}
                        onClick={() => setConfirmId(null)}
                        className="rounded-full border border-hairline-strong px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-parchment/80 transition-colors hover:bg-white/[0.06]"
                      >
                        Keep
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmId(null);
                          void onDelete(habit);
                        }}
                        className="rounded-full bg-rose/85 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-ink transition-colors hover:bg-rose"
                      >
                        Remove
                      </button>
                    </div>
                  ) : (
                    <div className="group relative flex items-center">
                      <button
                        type="button"
                        ref={(node) => {
                          if (node) rowRefs.current.set(habit.id, node);
                          else rowRefs.current.delete(habit.id);
                        }}
                        aria-pressed={checked}
                        onClick={() => onToggle(habit)}
                        onKeyDown={(event) => {
                          if (event.key === 'ArrowDown') {
                            event.preventDefault();
                            moveFocus(habit.id, 1);
                          } else if (event.key === 'ArrowUp') {
                            event.preventDefault();
                            moveFocus(habit.id, -1);
                          }
                        }}
                        className={`flex w-full items-center gap-3 rounded-[15px] border px-3 py-2.5 pr-11 text-left transition-[background-color,border-color,transform] duration-200 ease-soft hover:border-hairline-strong hover:bg-white/[0.045] active:scale-[0.995] ${
                          checked
                            ? 'border-gold/[0.22] bg-gold/[0.055]'
                            : 'border-transparent'
                        }`}
                      >
                        <Ring habit={habit} done={checked} spark={spark} />
                        <span className="min-w-0 flex-1">
                          <span
                            className={`block truncate text-[14px] leading-tight transition-colors duration-200 ${
                              checked ? 'text-parchment/65' : 'text-parchment'
                            }`}
                          >
                            {habit.name}
                          </span>
                          <span className="mt-1 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-ash/60">
                            {habit.streak.current > 0 ? pluralDays(habit.streak.current) : 'unstarted'}
                            {atRisk && (
                              <>
                                <span aria-hidden="true" className="h-1 w-1 rounded-full bg-ember" />
                                <span className="text-ember/80">at risk</span>
                              </>
                            )}
                            {checked && habit.streak.current > 1 && (
                              <>
                                <span aria-hidden="true" className="text-hairline-strong">·</span>
                                <span className="text-gold/70">lit</span>
                              </>
                            )}
                          </span>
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
                        className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-ash/45 opacity-0 transition-[opacity,color,background-color] duration-200 hover:bg-rose/10 hover:text-rose focus-visible:opacity-100 group-hover:opacity-100 sm:right-2 sm:h-9 sm:w-9 [@media(hover:none)]:opacity-70"
                      >
                        <TrashIcon className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="px-5 pb-5 pt-1 sm:px-6">
        <div className="mb-3 h-px w-full bg-gradient-to-r from-transparent via-hairline to-transparent" />
        {adding || total === 0 ? (
          <form onSubmit={submit} className="flex items-end gap-2">
            <label className="flex-1">
              <span className="label">New habit name</span>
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
                maxLength={80}
                placeholder="Read twenty pages…"
                autoComplete="off"
                className="mt-2 w-full border-b border-hairline-strong bg-transparent pb-2 text-[14px] text-parchment outline-none transition-colors duration-200 placeholder:text-ash/40 focus:border-gold"
              />
            </label>
            <button
              type="submit"
              disabled={creating || draft.trim().length === 0}
              aria-label="Add habit"
              className="mb-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-gold/50 text-gold transition-all duration-200 hover:bg-gold/15 disabled:opacity-35"
            >
              {creating ? (
                <span className="h-3 w-3 animate-spin rounded-full border border-gold/40 border-t-gold" />
              ) : (
                <svg viewBox="0 0 16 16" aria-hidden="true" className="h-3.5 w-3.5" fill="none">
                  <path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
                </svg>
              )}
            </button>
          </form>
        ) : (
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={openComposer}
              className="group inline-flex items-center gap-2 rounded-full px-1 py-1 font-mono text-[10.5px] uppercase tracking-[0.16em] text-ash/70 transition-colors duration-200 hover:text-gold"
            >
              <span className="flex h-5 w-5 items-center justify-center rounded-full border border-hairline-strong transition-colors duration-200 group-hover:border-gold/50">
                <svg viewBox="0 0 12 12" className="h-2.5 w-2.5" aria-hidden="true" fill="none">
                  <path d="M6 2v8M2 6h8" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
                </svg>
              </span>
              New star
            </button>
            <p className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-ash/35">
              ↑↓ to move · enter to keep
            </p>
          </div>
        )}
      </div>

      <p aria-live="polite" className="sr-only">
        {lastToggled
          ? `${lastToggled.name} ${lastToggled.checked ? 'checked' : 'unchecked'}.${
              lastToggled.checked
                ? ` ${pluralDays(
                    habits.find((habit) => habit.id === lastToggled.habitId)?.streak.current ?? 0,
                  )} in a row.`
                : ''
            }`
          : ''}
      </p>
    </section>
  );
}
