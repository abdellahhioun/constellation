import Heatmap from '../components/charts/Heatmap';
import TrendChart from '../components/charts/TrendChart';
import type { StatsState } from '../hooks/useStats';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { percent, plural, pluralDays, shortDate } from '../lib/dates';

interface StatsPageProps {
  stats: StatsState;
}

function StatCell({ label, value, suffix }: { label: string; value: string; suffix?: string }) {
  return (
    <div>
      <dt className="label">{label}</dt>
      <dd className="numeral mt-2 text-[38px] leading-none text-parchment sm:text-[44px]">
        {value}
        {suffix && (
          <span className="ml-1.5 font-sans text-[10px] tracking-[0.14em] text-ash">{suffix}</span>
        )}
      </dd>
    </div>
  );
}

export default function StatsPage({ stats }: StatsPageProps) {
  const { status, data, error, reload } = stats;
  const narrow = useMediaQuery('(max-width: 639px)');
  const weeks = narrow ? 20 : 26;

  if (status === 'loading' && !data) {
    return (
      <div className="flex flex-1 flex-col justify-center pb-16" aria-busy="true">
        <p className="label">The record</p>
        <div className="mt-6 h-[46px] w-[min(420px,80%)] animate-pulse rounded-lg bg-white/[0.06]" />
        <div className="mt-10 grid gap-6 sm:grid-cols-3">
          {[0, 1, 2].map((index) => (
            <div key={index} className="h-[86px] animate-pulse rounded-2xl bg-white/[0.04]" />
          ))}
        </div>
        <div className="mt-10 h-[180px] animate-pulse rounded-2xl bg-white/[0.04]" />
      </div>
    );
  }

  if (status === 'error' || !data) {
    return (
      <div className="flex flex-1 flex-col justify-center pb-16">
        <p className="label">The record</p>
        <h2 className="mt-5 font-display text-[clamp(32px,4.4vw,48px)] leading-[1.02] tracking-[-0.02em] text-parchment">
          The archive is closed.
        </h2>
        <p className="mt-4 max-w-[40ch] text-[14px] leading-relaxed text-ash">
          {error ?? 'Your stats could not be loaded.'}
        </p>
        <button
          type="button"
          onClick={reload}
          className="mt-6 w-fit rounded-full border border-hairline px-4 py-2 text-[12.5px] text-parchment transition-colors duration-150 hover:bg-white/5"
        >
          Try again
        </button>
      </div>
    );
  }

  const { summary, longestStreak, heatmap, habits, range } = data;
  const nightsWithActivity = summary.activeDays;

  return (
    <div className="flex flex-1 flex-col pb-12 lg:pb-16">
      <div className="min-h-[6svh]" aria-hidden="true" />

      <section className="rise-in max-w-[720px]">
        <p className="label">The record · {plural(range.days, 'night')}</p>
        <h2 className="mt-5 font-display text-[clamp(34px,5vw,54px)] leading-[0.98] tracking-[-0.025em] text-parchment">
          What kept you up
          <span className="text-gold">.</span>
        </h2>
        <p className="mt-4 max-w-[46ch] text-[14.5px] leading-relaxed text-ash">
          {summary.habits === 0
            ? 'No habits yet — the record starts with your first star.'
            : `${plural(summary.checkIns, 'check-in')} across ${plural(nightsWithActivity, 'night')}. ${
                nightsWithActivity > 0 ? 'Patterns show up after a few weeks.' : 'Nothing lit yet.'
              }`}
        </p>
      </section>

      <section aria-labelledby="headline-stats" className="mt-10 lg:mt-12">
        <h3 id="headline-stats" className="sr-only">
          Headline numbers
        </h3>
        <dl className="grid gap-8 border-t border-hairline pt-6 sm:grid-cols-3">
          <StatCell label="Longest streak" value={String(longestStreak.length)} suffix="DAYS" />
          <StatCell label="Nights with activity" value={String(nightsWithActivity)} />
          <StatCell label="Completion" value={percent(summary.completionRate)} />
        </dl>
      </section>

      <div className="mt-10 grid gap-6 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] lg:items-stretch">
        <section
          aria-labelledby="heatmap-heading"
          className="glass rounded-[22px] p-5 sm:p-6"
        >
          <div className="flex items-baseline justify-between gap-4">
            <h3 id="heatmap-heading" className="font-display text-[19px] leading-tight text-parchment">
              Every night
            </h3>
            <p className="label">{range.days} days</p>
          </div>
          <div className="mt-5 -mx-1 overflow-x-auto px-1 pb-1">
            <Heatmap days={heatmap} today={data.today} weeks={weeks} />
          </div>
        </section>

        <section
          aria-labelledby="streak-heading"
          className="glass flex flex-col justify-between rounded-[22px] p-5 sm:p-6"
        >
          <div>
            <h3 id="streak-heading" className="label">
              The long one
            </h3>
            <p className="numeral mt-4 text-[56px] leading-[0.9] text-parchment">
              {longestStreak.length}
              <span className="ml-2 font-sans text-[10px] tracking-[0.16em] text-ash">DAYS</span>
            </p>
            <p className="mt-3 font-display text-[22px] leading-snug text-parchment">
              {longestStreak.habitName ?? 'Nothing yet'}
            </p>
            <p className="mt-1.5 text-[12.5px] text-ash">
              {longestStreak.end ? `Ended ${shortDate(longestStreak.end)}` : 'Check a habit to start'}
            </p>
          </div>
          <p className="mt-6 border-t border-hairline pt-4 text-[12px] leading-relaxed text-ash">
            A streak survives a missed morning, never a missed day. Timezone:{' '}
            {data.timeZone.replace(/_/g, ' ')}.
          </p>
        </section>
      </div>

      <section aria-labelledby="trends-heading" className="mt-10">
        <div className="flex items-baseline justify-between gap-4 border-t border-hairline pt-6">
          <h3 id="trends-heading" className="font-display text-[22px] text-parchment">
            Each star
          </h3>
          <p className="label">7-night average</p>
        </div>

        {habits.length === 0 ? (
          <p className="mt-6 text-[13.5px] text-ash">Nothing to plot yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-white/[0.06]">
            {habits.map((habit) => (
              <li
                key={habit.id}
                className="grid gap-4 py-5 sm:grid-cols-[minmax(0,190px)_minmax(0,1fr)_auto] sm:items-center sm:gap-6"
              >
                <div className="min-w-0">
                  <p className="flex items-center gap-2 truncate text-[14px] text-parchment">
                    <span
                      aria-hidden="true"
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: habit.color, boxShadow: `0 0 10px ${habit.color}70` }}
                    />
                    {habit.name}
                  </p>
                  <p className="mt-1 text-[11.5px] text-ash">
                    {pluralDays(habit.current)} now · best {habit.longest}
                  </p>
                </div>

                <TrendChart
                  points={habit.rolling}
                  color={habit.color}
                  label={habit.name}
                  height={64}
                />

                <p className="numeral text-[20px] text-parchment sm:text-right">
                  {percent(habit.completionRate)}
                  <span className="ml-1 font-sans text-[10px] tracking-[0.12em] text-ash">30D</span>
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
