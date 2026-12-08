import { useEffect, useState } from 'react';
import TodayPanel from '../components/TodayPanel';
import type { HabitsStore } from '../hooks/useHabits';
import { greetingFor, longDate, plural, pluralDays } from '../lib/dates';

interface SkyPageProps {
  store: HabitsStore;
}

export default function SkyPage({ store }: SkyPageProps) {
  const [greeting, setGreeting] = useState(() => greetingFor(new Date().getHours()));

  useEffect(() => {
    const timer = setInterval(() => setGreeting(greetingFor(new Date().getHours())), 60_000);
    return () => clearInterval(timer);
  }, []);

  const { status, habits, today, timeZone } = store;
  const total = habits.length;
  const lit = habits.filter((habit) => habit.streak.checkedToday).length;
  const best = habits.reduce((value, habit) => Math.max(value, habit.streak.current), 0);
  const longest = habits.reduce((value, habit) => Math.max(value, habit.streak.longest), 0);

  return (
    <div className="flex flex-1 flex-col">
      <div className="min-h-[14svh] flex-1" aria-hidden="true" />

      <div className="grid gap-6 pb-4 md:pb-8 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-end lg:gap-14 lg:pb-12">
        <section className="rise-in max-w-[560px]">
          <p className="label">
            {timeZone ? `${timeZone.replace(/_/g, ' ')} · ` : ''}
            {today ? longDate(today) : 'Finding your sky'}
          </p>

          <h2 className="mt-5 font-display text-[clamp(38px,6vw,64px)] leading-[0.96] tracking-[-0.028em] text-parchment">
            {greeting}
            <span className="text-gold">.</span>
          </h2>

          <p className="mt-5 max-w-[36ch] text-[15px] leading-relaxed text-ash">
            {status === 'loading' && 'Reading the sky…'}
            {status === 'error' && 'The stars are out of reach for a moment.'}
            {status === 'ready' &&
              total === 0 &&
              'An empty sky. Name one habit and it becomes your first star.'}
            {status === 'ready' &&
              total > 0 &&
              (lit === 0
                ? `None of your ${plural(total, 'star')} are lit yet tonight.`
                : lit === total
                  ? `All ${plural(total, 'star')} are lit. The sky is complete.`
                  : `${lit} of ${plural(total, 'star')} are lit tonight.`)}
          </p>

          {status === 'ready' && total > 0 && (
            <dl className="mt-8 flex items-end gap-8 border-t border-hairline pt-5 sm:gap-10">
              <div>
                <dt className="label">Best streak</dt>
                <dd className="numeral mt-2 text-[34px] leading-none text-parchment">
                  {best}
                  <span className="ml-1 font-sans text-[11px] tracking-[0.1em] text-ash">DAYS</span>
                </dd>
              </div>
              <div>
                <dt className="label">Lit tonight</dt>
                <dd className="numeral mt-2 text-[34px] leading-none text-parchment">
                  {lit}
                  <span className="text-ash/60">/{total}</span>
                </dd>
              </div>
              <div className="pb-1">
                <dt className="label">Longest run</dt>
                <dd className="mt-2 text-[12.5px] text-ash">{pluralDays(longest)}</dd>
              </div>
            </dl>
          )}
        </section>

        <div className="mx-auto w-full min-w-0 max-w-[560px] lg:mx-0 lg:max-w-none">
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
            onToggle={(habit) => void store.toggle(habit)}
            onAdd={store.addHabit}
            onDelete={(habit) => void store.remove(habit)}
            onRetry={store.reload}
            onDismissNotice={store.clearNotice}
          />
        </div>
      </div>
    </div>
  );
}
