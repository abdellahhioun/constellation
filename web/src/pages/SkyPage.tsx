import { useEffect, useState } from 'react';
import TodayPanel from '../components/TodayPanel';
import type { HabitsStore } from '../hooks/useHabits';
import { greetingFor, longDate, plural, pluralDays } from '../lib/dates';

interface SkyPageProps {
  store: HabitsStore;
}

/** Splits "Good evening" so one word can carry the gold italic. */
function splitGreeting(greeting: string): [string, string] {
  const words = greeting.split(' ');
  if (words.length < 2) return [greeting, ''];
  return [words.slice(0, -1).join(' '), words[words.length - 1] ?? ''];
}

export default function SkyPage({ store }: SkyPageProps) {
  const [greeting, setGreeting] = useState(() => greetingFor(new Date().getHours()));
  const [composerSignal, setComposerSignal] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setGreeting(greetingFor(new Date().getHours())), 60_000);
    return () => clearInterval(timer);
  }, []);

  // "N" opens the new-star composer from anywhere on the page, unless the
  // keystroke belongs to a field or a browser shortcut.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      if (event.key.toLowerCase() !== 'n') return;
      event.preventDefault();
      setComposerSignal((value) => value + 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const { status, habits, today, timeZone } = store;
  const total = habits.length;
  const lit = habits.filter((habit) => habit.streak.checkedToday).length;
  const best = habits.reduce((value, habit) => Math.max(value, habit.streak.current), 0);
  const longest = habits.reduce((value, habit) => Math.max(value, habit.streak.longest), 0);
  const [lead, tail] = splitGreeting(greeting);

  const summary =
    status === 'loading'
      ? 'Reading the sky…'
      : status === 'error'
        ? 'The stars are out of reach for a moment.'
        : total === 0
          ? 'An empty sky. Name one habit and it becomes your first star.'
          : lit === 0
            ? `None of your ${plural(total, 'star')} are lit yet tonight.`
            : lit === total
              ? `All ${plural(total, 'star')} are lit. The sky is complete.`
              : `${lit} of ${plural(total, 'star')} are lit tonight.`;

  return (
    <div className="relative flex flex-1 flex-col">
      {/* Plate caption: anchors the top of the sky so the page reads top to bottom. */}
      <div className="flex items-start justify-between gap-6 px-5 pt-6 sm:px-8 sm:pt-9 lg:px-14 lg:pt-10">
        <div className="fade-in flex items-center gap-3">
          <span aria-hidden="true" className="h-px w-8 bg-gold/50 sm:w-12" />
          <p className="label label-ink">
            Fig. 01<span className="px-2 text-gold/60">—</span>
            <span className="text-parchment/70">{today ? longDate(today) : 'Tonight’s sky'}</span>
          </p>
        </div>
        <div className="hidden text-right sm:block">
          <p className="label">Brightness = streak</p>
          <p className="mt-2 font-display text-[12.5px] italic leading-none text-ash/55">
            every habit is a star
          </p>
        </div>
      </div>

      <div className="min-h-[3svh] flex-1 sm:min-h-[8svh]" aria-hidden="true" />

      <div className="grid gap-8 px-5 pb-6 sm:px-8 sm:pb-8 lg:grid-cols-[minmax(0,1fr)_396px] lg:items-end lg:gap-16 lg:px-14 lg:pb-12">
        <section className="rise-in max-w-[620px]">
          <p className="label">
            {timeZone ? `${timeZone.replace(/_/g, ' ')}` : 'Your sky'}
            <span className="px-2 text-gold/50">/</span>
            {status === 'ready' ? `${total} ${total === 1 ? 'star' : 'stars'}` : '—'}
          </p>

          <h2 className="mt-3 text-[31px] font-[400] leading-[0.98] tracking-[-0.03em] text-parchment sm:mt-5 sm:text-[clamp(42px,6.4vw,84px)] sm:leading-[0.92] sm:tracking-[-0.035em]">
            <span className="display">{lead} </span>
            <em className="display font-[400] text-gold-bright">{tail}</em>
            <span className="text-gold">.</span>
          </h2>

          <p className="mt-3 max-w-[42ch] text-[14px] leading-[1.6] text-ash sm:mt-6 sm:text-[16px] sm:leading-[1.65]">
            {summary}
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 sm:mt-7">
            <button
              type="button"
              onClick={() => setComposerSignal((value) => value + 1)}
              className="group inline-flex items-center gap-2.5 rounded-full border border-gold/40 bg-gold/[0.04] py-2 pl-3.5 pr-4 font-mono text-[10.5px] uppercase tracking-[0.16em] text-gold transition-[background-color,border-color,transform] duration-200 hover:-translate-y-px hover:border-gold/70 hover:bg-gold/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60 focus-visible:ring-offset-2 focus-visible:ring-offset-night motion-reduce:hover:translate-y-0"
            >
              <svg viewBox="0 0 16 16" aria-hidden="true" className="h-3 w-3" fill="none">
                <path
                  d="M8 2.5v11M2.5 8h11"
                  stroke="currentColor"
                  strokeWidth="1.2"
                  strokeLinecap="round"
                />
              </svg>
              New star
            </button>
            <p className="label text-ash/45">
              or press{' '}
              <kbd className="rounded-[4px] border border-hairline-strong px-1.5 py-0.5 font-mono text-[10px] normal-case tracking-normal text-parchment/70">
                N
              </kbd>
            </p>
          </div>

          {status === 'ready' && total > 0 && (
            <dl className="mt-7 hidden flex-wrap items-stretch gap-y-5 border-t border-hairline pt-6 sm:mt-9 sm:flex">
              <div className="pr-7 sm:pr-10">
                <dt className="label">Lit tonight</dt>
                <dd className="numeral mt-2.5 text-[32px] leading-none text-parchment sm:text-[38px]">
                  {lit}
                  <span className="text-ash/40">/{total}</span>
                </dd>
              </div>
              <div className="border-l border-hairline px-7 sm:px-10">
                <dt className="label">Best streak</dt>
                <dd className="numeral mt-2.5 text-[32px] leading-none text-gold-bright sm:text-[38px]">
                  {best}
                  <span className="ml-1.5 font-sans text-[10px] uppercase tracking-[0.18em] text-ash/50">
                    {pluralDays(best).split(' ')[1]}
                  </span>
                </dd>
              </div>
              <div className="border-l border-hairline pl-7 sm:pl-10">
                <dt className="label">Longest ever</dt>
                <dd className="numeral mt-2.5 text-[32px] leading-none text-parchment/80 sm:text-[38px]">
                  {longest}
                  <span className="ml-1.5 font-sans text-[10px] uppercase tracking-[0.18em] text-ash/50">
                    {pluralDays(longest).split(' ')[1]}
                  </span>
                </dd>
              </div>
            </dl>
          )}
        </section>

        <div className="rise-in-late lg:pb-1">
          <TodayPanel
            status={status}
            habits={habits}
            today={today}
            timeZone={timeZone}
            error={store.error}
            notice={store.notice}
            pending={store.pending}
            creating={store.creating}
            lastToggled={store.lastToggled}
            onToggle={store.toggle}
            onAdd={store.addHabit}
            onDelete={store.remove}
            onRetry={store.reload}
            onDismissNotice={store.clearNotice}
            composerSignal={composerSignal}
          />
        </div>
      </div>
    </div>
  );
}
