import Heatmap from '../components/charts/Heatmap';
import TrendChart from '../components/charts/TrendChart';
import type { StatsState } from '../hooks/useStats';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { percent, plural, pluralDays, shortDate } from '../lib/dates';

interface StatsPageProps {
  stats: StatsState;
}

function StatCell({
  label,
  value,
  suffix,
  accent,
}: {
  label: string;
  value: string;
  suffix?: string;
  accent?: boolean;
}) {
  return (
    <div className="px-1 sm:px-0">
      <dt className="label">{label}</dt>
      <dd
        className={`numeral mt-3 text-[36px] leading-none sm:text-[44px] ${
          accent ? 'text-gold-bright' : 'text-parchment'
        }`}
      >
        {value}
        {suffix && (
          <span className="ml-2 font-sans text-[9.5px] uppercase tracking-[0.16em] text-ash/60">
            {suffix}
          </span>
        )}
      </dd>
    </div>
  );
}

/** Corner ticks: they frame a plate without drawing a full box. */
function PlateMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 12 12" aria-hidden="true" className={className} fill="none">
      <path d="M1 5V1h4M7 1h4v4M11 7v4H7M5 11H1V7" stroke="currentColor" strokeWidth="0.9" />
    </svg>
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
        <h2 className="display mt-5 text-[clamp(32px,4.4vw,48px)] leading-[1.02] tracking-[-0.03em] text-parchment">
          The archive is closed.
        </h2>
        <p className="mt-4 max-w-[40ch] text-[14.5px] leading-relaxed text-ash">
          {error ?? 'Your stats could not be loaded.'}
        </p>
        <button
          type="button"
          onClick={reload}
          className="mt-6 w-fit rounded-full border border-gold/40 px-5 py-2 font-mono text-[10.5px] uppercase tracking-[0.16em] text-gold transition-colors duration-200 hover:border-gold/70 hover:bg-gold/10"
        >
          Try again
        </button>
      </div>
    );
  }

  const { summary, longestStreak, heatmap, habits, range } = data;
  const nightsWithActivity = summary.activeDays;

  return (
    <div className="flex flex-1 flex-col pb-14 lg:pb-20">
      <div className="min-h-[4svh]" aria-hidden="true" />

      <section className="rise-in max-w-[760px]">
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className="h-px w-8 bg-gold/50 sm:w-12" />
          <p className="label label-ink">
            The record
            <span className="px-2 text-gold/60">—</span>
            {plural(range.days, 'night')}
          </p>
        </div>
        <h2 className="display mt-5 text-[clamp(38px,5.6vw,64px)] leading-[0.95] tracking-[-0.035em] text-parchment">
          What kept you up<span className="text-gold">.</span>
        </h2>
        <p className="mt-5 max-w-[50ch] text-[15px] leading-[1.65] text-ash">
          {summary.habits === 0
            ? 'No habits yet — the record starts with your first star.'
            : `${plural(summary.checkIns, 'check-in')} across ${plural(nightsWithActivity, 'night')}. ${
                nightsWithActivity > 0 ? 'Patterns show up after a few weeks.' : 'Nothing lit yet.'
              }`}
        </p>
      </section>

      <section aria-labelledby="headline-stats" className="mt-10 lg:mt-14">
        <h3 id="headline-stats" className="sr-only">
          Headline numbers
        </h3>
        <dl className="grid grid-cols-2 gap-y-8 border-t border-hairline pt-7 sm:grid-cols-4 sm:divide-x sm:divide-hairline">
          <StatCell label="Longest streak" value={String(longestStreak.length)} suffix="days" accent />
          <div className="sm:pl-8">
            <StatCell label="Nights with light" value={String(nightsWithActivity)} />
          </div>
          <div className="sm:pl-8">
            <StatCell label="Check-ins" value={String(summary.checkIns)} />
          </div>
          <div className="sm:pl-8">
            <StatCell label="Completion" value={percent(summary.completionRate)} />
          </div>
        </dl>
      </section>

      <div className="mt-10 grid gap-6 lg:mt-12 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:items-stretch">
        <section aria-labelledby="heatmap-heading" className="glass relative rounded-[24px] p-5 sm:p-6">
          <PlateMark className="pointer-events-none absolute right-4 top-4 h-3 w-3 text-parchment/15" />
          <div className="flex items-baseline justify-between gap-4">
            <div>
              <p className="label">Fig. 02</p>
              <h3 id="heatmap-heading" className="display mt-2 text-[21px] leading-tight text-parchment">
                Every night
              </h3>
            </div>
            <p className="label">{range.days} days</p>
          </div>

          <div className="mt-6 -mx-1 overflow-x-auto px-1 pb-1">
            <Heatmap days={heatmap} today={data.today} weeks={weeks} />
          </div>

          <div className="mt-5 flex items-center justify-between gap-4 border-t border-hairline pt-4">
            <p className="font-display text-[12px] italic leading-none text-ash/60">
              {nightsWithActivity === 0 ? 'No light recorded yet' : 'One square, one night kept'}
            </p>
            <div className="flex items-center gap-2">
              <span className="label text-[9px]">Quiet</span>
              <span aria-hidden="true" className="flex gap-1">
                {[0.14, 0.34, 0.56, 0.8, 1].map((step) => (
                  <span
                    key={step}
                    className="h-2.5 w-2.5 rounded-[2px]"
                    style={{ backgroundColor: `rgba(230,192,136,${step})` }}
                  />
                ))}
              </span>
              <span className="label text-[9px]">Lit</span>
            </div>
          </div>
        </section>

        <section aria-labelledby="streak-heading" className="glass relative flex flex-col justify-between rounded-[24px] p-5 sm:p-6">
          <PlateMark className="pointer-events-none absolute right-4 top-4 h-3 w-3 text-parchment/15" />
          <div>
            <p className="label">The long one</p>
            <p className="numeral mt-5 text-[62px] leading-[0.86] text-gold-bright sm:text-[68px]">
              {longestStreak.length}
              <span className="ml-2 font-sans text-[9.5px] uppercase tracking-[0.2em] text-ash/60">
                days
              </span>
            </p>
            <p className="display mt-5 text-[21px] leading-snug text-parchment">
              {longestStreak.habitName ?? 'Nothing yet'}
            </p>
            <p className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-ash/60">
              {longestStreak.end ? `Ended ${shortDate(longestStreak.end)}` : 'Check a habit to start'}
            </p>
          </div>
          <p className="mt-6 border-t border-hairline pt-4 text-[12px] leading-relaxed text-ash/80">
            A streak survives a missed morning, never a missed day. Days roll over in{' '}
            <span className="text-parchment/80">{data.timeZone.replace(/_/g, ' ')}</span>.
          </p>
        </section>
      </div>

      <section aria-labelledby="trends-heading" className="mt-10 lg:mt-14">
        <div className="flex items-baseline justify-between gap-4 border-t border-hairline pt-6">
          <div className="flex items-baseline gap-3">
            <p className="label">Fig. 03</p>
            <h3 id="trends-heading" className="display text-[23px] text-parchment">
              Each star
            </h3>
          </div>
          <p className="label">7-night average</p>
        </div>

        {habits.length === 0 ? (
          <p className="mt-6 font-display text-[15px] italic text-ash">Nothing to plot yet.</p>
        ) : (
          <ul className="mt-2">
            {habits.map((habit) => (
              <li
                key={habit.id}
                className="group grid gap-4 border-b border-hairline py-5 transition-colors duration-200 hover:bg-white/[0.018] sm:grid-cols-[minmax(0,200px)_minmax(0,1fr)_auto] sm:items-center sm:gap-8 sm:px-2"
              >
                <div className="min-w-0">
                  <p className="flex items-center gap-2.5 truncate text-[14px] text-parchment">
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 shrink-0 rounded-full"
                      style={{ backgroundColor: habit.color, boxShadow: `0 0 12px ${habit.color}70` }}
                    />
                    {habit.name}
                  </p>
                  <p className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-ash/60">
                    {pluralDays(habit.current)} now
                    <span className="px-1.5 text-hairline-strong">/</span>
                    best {habit.longest}
                  </p>
                </div>

                <TrendChart
                  points={habit.rolling}
                  color={habit.color}
                  label={habit.name}
                  height={64}
                />

                <p className="numeral text-[20px] text-parchment sm:min-w-[64px] sm:text-right">
                  {percent(habit.completionRate)}
                  <span className="ml-1 font-sans text-[9.5px] uppercase tracking-[0.12em] text-ash/60">
                    30d
                  </span>
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
