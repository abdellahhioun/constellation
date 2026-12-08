import { useEffect, useState } from 'react';
import TodayPanel from '../components/TodayPanel';
import type { HabitsStore } from '../hooks/useHabits';
import { greetingIn, longDate, plural, pluralDays } from '../lib/dates';
import { hrefFor } from '../lib/router';

interface SkyPageProps {
  store: HabitsStore;
}

/** Splits "Good evening" so one word can carry the gold italic. */
function splitGreeting(greeting: string): [string, string] {
  const words = greeting.split(' ');
  if (words.length < 2) return [greeting, ''];
  return [words.slice(0, -1).join(' '), words[words.length - 1] ?? ''];
}

/** The engraved measuring rule that runs under the hero. */
function TickRule() {
  return (
    <div aria-hidden="true" className="mt-8 flex h-4 items-end gap-[7px] sm:mt-10">
      {Array.from({ length: 40 }, (_, index) => {
        const tall = index % 5 === 0;
        return (
          <span
            key={index}
            className={tall ? 'w-px bg-gold/45' : 'w-px bg-parchment/15'}
            style={{ height: tall ? 13 : 6 }}
          />
        );
      })}
    </div>
  );
}

interface FigureProps {
  index: string;
  label: string;
  value: number;
  suffix: string;
}

/** One engraved figure: a hairline, an index, a numeral big enough to read across a room. */
function Figure({ index, label, value, suffix }: FigureProps) {
  return (
    <div className="relative flex-1 border-t border-hairline pt-3">
      <span aria-hidden="true" className="absolute -top-px left-0 h-px w-8 bg-gold/70" />
      <div className="flex items-baseline justify-between gap-3">
        <dt className="label">{label}</dt>
        <span aria-hidden="true" className="font-mono text-[9px] tracking-[0.2em] text-ash/40">
          {index}
        </span>
      </div>
      <dd className="mt-2.5 flex items-baseline gap-1.5">
        <span className="numeral text-[clamp(38px,5vw,60px)] leading-none text-parchment">
          {value.toString().padStart(2, '0')}
        </span>
        <span className="label pb-1 text-ash/55">{suffix}</span>
      </dd>
    </div>
  );
}

export default function SkyPage({ store }: SkyPageProps) {
  const timeZone = store.timeZone;
  const [greeting, setGreeting] = useState(() => greetingIn(timeZone));
  const [composerSignal, setComposerSignal] = useState(0);

  // Read the time of day in the app's zone (the one the server dates arrive in),
  // not the machine clock, and re-read it every minute so a page left open still
  // rolls over at 05:00, 12:00 and 18:00 — including across a DST switch.
  useEffect(() => {
    const tick = () => setGreeting(greetingIn(timeZone));
    tick();
    const timer = setInterval(tick, 60_000);
    return () => clearInterval(timer);
  }, [timeZone]);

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

  const { status, habits, today } = store;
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
            ? total === 1
              ? 'Your star is not lit yet tonight.'
              : `None of your ${plural(total, 'star')} are lit yet tonight.`
            : lit === total
              ? total === 1
                ? 'Your star is lit. The sky is complete.'
                : `All ${plural(total, 'star')} are lit. The sky is complete.`
              : `${lit} of ${plural(total, 'star')} ${lit === 1 ? 'is' : 'are'} lit tonight.`;

  const ticker = [
    `${lit} of ${total} ${total === 1 ? 'star' : 'stars'} lit tonight`,
    best > 0 ? `${pluralDays(best)} unbroken` : 'the first night is tonight',
    `best ever ${pluralDays(longest)}`,
    'an almanac of small promises',
    'every night, one promise kept',
  ];

  return (
    <div className="relative flex flex-1 flex-col">
      {/* The spine of the plate, set down the far left edge on wide screens. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-40 hidden flex-col items-center gap-5 xl:flex"
      >
        <span className="h-16 w-px bg-linear-to-b from-transparent to-gold/40" />
        <span className="rail">Constellation · tabula noctis · mmxxvi</span>
        <span className="h-16 w-px bg-linear-to-t from-transparent to-gold/40" />
      </div>

      <div className="grid flex-1 grid-cols-1 items-start gap-x-10 gap-y-12 pt-4 sm:pt-6 lg:grid-cols-[minmax(0,1fr)_minmax(354px,404px)] xl:gap-x-14">
        <section className="relative flex min-w-0 flex-col justify-between pt-1 lg:min-h-[calc(100svh-9rem)] lg:pb-6 lg:pt-4 xl:pl-10">
          <div>
            <div className="fade-in flex items-center gap-3">
              <span aria-hidden="true" className="h-px w-9 bg-gold/55 sm:w-14" />
              <p className="label label-ink">
                Fig. 01<span className="px-2 text-gold/60">/</span>
                <span className="text-parchment/60">
                  {today ? longDate(today) : 'Tonight’s sky'}
                </span>
              </p>
            </div>

            {/* The one loud thing on the page. */}
            <h1 className="display mt-6 sm:mt-8">
              <span className="rise-in block text-[clamp(52px,9.6vw,138px)] leading-[0.8] tracking-[-0.05em] text-parchment">
                {lead}
              </span>
              {tail ? (
                <span className="rise-in-late block text-[clamp(52px,9.6vw,138px)] leading-[0.8] tracking-[-0.05em]">
                  <span className="sheen italic">{tail}</span>
                  <span aria-hidden="true" className="ml-3 align-top text-[0.26em] text-gold/70">
                    ✳
                  </span>
                </span>
              ) : null}
            </h1>

            <p className="mt-5 max-w-[44ch] text-[14.5px] leading-[1.6] text-ash sm:mt-7 sm:text-[16px] sm:leading-[1.65]">
              {summary}
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3 sm:mt-8">
              <button
                type="button"
                onClick={() => setComposerSignal((value) => value + 1)}
                className="group relative inline-flex items-center gap-2.5 overflow-hidden rounded-full border border-gold/45 bg-gold/[0.05] py-2.5 pl-4 pr-5 font-mono text-[10.5px] uppercase tracking-[0.16em] text-gold transition-[background-color,border-color,transform] duration-200 hover:-translate-y-px hover:border-gold/80 hover:bg-gold/12 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60 focus-visible:ring-offset-2 focus-visible:ring-offset-night motion-reduce:hover:translate-y-0"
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

              <a
                href={hrefFor('stats')}
                className="label group hidden items-center gap-2 text-parchment/55 transition-colors hover:text-gold sm:inline-flex"
              >
                The record
                <span
                  aria-hidden="true"
                  className="transition-transform duration-200 group-hover:translate-x-0.5"
                >
                  →
                </span>
              </a>
            </div>

            <TickRule />
          </div>

          {/* Figures sit on the horizon of the hero, not in a card. */}
          {status === 'ready' && total > 0 ? (
            <dl className="mt-10 flex flex-wrap gap-x-8 gap-y-6 sm:gap-x-12 lg:mt-0 lg:pb-14">
              <Figure index="i" label="Lit tonight" value={lit} suffix={`of ${total}`} />
              <Figure index="ii" label="Unbroken" value={best} suffix={pluralDays(best)} />
              <Figure index="iii" label="Longest" value={longest} suffix={pluralDays(longest)} />
            </dl>
          ) : (
            <div className="mt-10 lg:mt-0" />
          )}

          {/* The almanac line, recirculating along the bottom of the sky. */}
          <div className="marquee mt-8 hidden border-t border-hairline pt-4 lg:block">
            <div className="marquee-track">
              {[0, 1].map((half) => (
                <div key={half} className="marquee-group" aria-hidden={half === 1}>
                  {ticker.map((item) => (
                    <span key={item} className="flex items-center gap-6 whitespace-nowrap">
                      <span className="display text-[15px] italic text-parchment/55">{item}</span>
                      <span aria-hidden="true" className="text-[9px] text-gold/70">
                        ✦
                      </span>
                    </span>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </section>

        <aside className="fade-in flex w-full min-w-0 flex-col lg:sticky lg:top-6">
          <div className="mb-3 flex items-center justify-between gap-4">
            <p className="label text-parchment/60">
              Plate ii <span className="px-1 text-gold/60">/</span> tonight
            </p>
            <p className="label text-ash/40">{total > 0 ? `${lit}/${total}` : '—'}</p>
          </div>
          <TodayPanel
            status={status}
            habits={habits}
            today={today}
            timeZone={store.timeZone}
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
        </aside>
      </div>
    </div>
  );
}
