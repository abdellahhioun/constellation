import { useMemo, useRef } from 'react';
import type { KeyboardEvent } from 'react';
import type { HeatmapDay } from '../../lib/types';
import { addDays, daysBetween, monthShort, parseCivilDate, weekdayShort } from '../../lib/dates';

const CELL_SIZE = 11;
const CELL_GAP = 3;
const CELL_RADIUS = 2;
const MONTH_ROW_HEIGHT = 14;
const WEEKDAY_WIDTH = 26;
const DEFAULT_WEEKS = 26;

/** Monday-first rows, matching the grid's `grid-auto-flow: column` order. */
const WEEKDAY_ROWS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
const LABELLED_WEEKDAYS = new Set([0, 2, 4]);

const KEY_DELTAS: Record<string, number> = {
  ArrowLeft: -7,
  ArrowRight: 7,
  ArrowUp: -1,
  ArrowDown: 1,
};

interface Cell {
  date: string;
  count: number;
  column: number;
  row: number;
}

interface MonthLabel {
  column: number;
  label: string;
}

interface CellPaint {
  background: string;
  boxShadow?: string;
}

function mondayIndex(date: string): number {
  // getUTCDay() is Sunday-first; shift so Monday is row 0.
  return (parseCivilDate(date).getUTCDay() + 6) % 7;
}

/** Intensity ramp: empty → faint lilac, 1–4 → translucent gold, 5+ → glowing gold. */
function paintFor(count: number): CellPaint {
  if (count <= 0) {
    return { background: 'rgba(238, 233, 255, 0.06)' };
  }
  if (count >= 5) {
    return {
      background: '#e7c48d',
      boxShadow: '0 0 10px rgba(231, 196, 141, 0.45)',
    };
  }
  const alpha = 0.18 + ((count - 1) / 4) * 0.82;
  return { background: `rgba(231, 196, 141, ${alpha.toFixed(3)})` };
}

function cellLabel(date: string, count: number): string {
  const dayOfMonth = parseCivilDate(date).getUTCDate();
  const habits = count === 1 ? 'habit' : 'habits';
  return `${weekdayShort(date)} ${dayOfMonth} ${monthShort(date)}: ${count} ${habits}`;
}

export interface HeatmapProps {
  days: HeatmapDay[];
  today: string;
  weeks?: number;
}

/**
 * Calendar heatmap ending on `today`. Every date is derived with UTC maths from
 * the civil dates; the machine clock is never consulted.
 */
export default function Heatmap({ days, today, weeks = DEFAULT_WEEKS }: HeatmapProps) {
  const columns = Number.isFinite(weeks) ? Math.max(1, Math.floor(weeks)) : DEFAULT_WEEKS;
  const todayRow = mondayIndex(today);
  const start = addDays(today, -todayRow - (columns - 1) * 7);
  const nights = daysBetween(start, today) + 1;

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const day of days) {
      map.set(day.date, Math.max(0, Math.round(day.count)));
    }
    return map;
  }, [days]);

  const { cells, monthLabels, activeDays } = useMemo(() => {
    const nextCells: Cell[] = [];
    const labels: MonthLabel[] = [];
    let active = 0;

    for (let column = 0; column < columns; column += 1) {
      let monthLabel: string | null = null;

      for (let row = 0; row < 7; row += 1) {
        const offset = column * 7 + row;
        // The grid ends on `today`, so the final column is padded with nothing.
        if (offset >= nights) break;

        const date = addDays(start, offset);
        const count = counts.get(date) ?? 0;
        if (count > 0) active += 1;
        if (parseCivilDate(date).getUTCDate() === 1) monthLabel = monthShort(date);

        nextCells.push({ date, count, column, row });
      }

      if (monthLabel) labels.push({ column, label: monthLabel });
    }

    return { cells: nextCells, monthLabels: labels, activeDays: active };
  }, [columns, counts, nights, start]);

  const cellRefs = useRef(new Map<string, HTMLDivElement | null>());

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>, date: string) => {
    const delta = KEY_DELTAS[event.key];
    if (delta === undefined) return;

    event.preventDefault();
    const target = addDays(date, delta);
    if (daysBetween(start, target) < 0 || daysBetween(target, today) < 0) return;

    const element = cellRefs.current.get(target);
    if (element?.isConnected) element.focus();
  };

  const caption = `${nights} ${nights === 1 ? 'night' : 'nights'}, ${activeDays} with activity`;

  return (
    <figure className="m-0 text-parchment">
      <figcaption className="sr-only">{caption}</figcaption>

      <div className="flex items-start" style={{ columnGap: 6 }}>
        <div
          aria-hidden="true"
          className="flex shrink-0 flex-col"
          style={{ rowGap: CELL_GAP, paddingTop: MONTH_ROW_HEIGHT }}
        >
          {WEEKDAY_ROWS.map((name, row) => (
            <div
              key={name}
              className="text-right"
              style={{
                width: WEEKDAY_WIDTH,
                height: CELL_SIZE,
                fontSize: 10,
                lineHeight: `${CELL_SIZE}px`,
                color: 'var(--color-ash)',
              }}
            >
              {LABELLED_WEEKDAYS.has(row) ? name : ''}
            </div>
          ))}
        </div>

        <div className="min-w-0">
          <div
            aria-hidden="true"
            className="grid"
            style={{
              gridTemplateColumns: `repeat(${columns}, ${CELL_SIZE}px)`,
              columnGap: CELL_GAP,
              height: MONTH_ROW_HEIGHT,
            }}
          >
            {monthLabels.map(({ column, label }) => (
              <span
                key={column}
                className="label whitespace-nowrap"
                style={{ gridColumn: `${column + 1}`, lineHeight: `${MONTH_ROW_HEIGHT}px` }}
              >
                {label}
              </span>
            ))}
          </div>

          <div
            role="grid"
            aria-label={`Activity over the last ${columns} weeks`}
            style={{
              display: 'grid',
              gridAutoFlow: 'column',
              gridTemplateRows: `repeat(7, ${CELL_SIZE}px)`,
              gridAutoColumns: `${CELL_SIZE}px`,
              gap: CELL_GAP,
            }}
          >
            {cells.map((cell) => {
              const paint = paintFor(cell.count);
              const label = cellLabel(cell.date, cell.count);

              return (
                <div
                  key={cell.date}
                  ref={(element) => {
                    cellRefs.current.set(cell.date, element);
                  }}
                  role="gridcell"
                  tabIndex={0}
                  title={label}
                  aria-label={label}
                  data-date={cell.date}
                  onKeyDown={(event) => handleKeyDown(event, cell.date)}
                  style={{
                    width: CELL_SIZE,
                    height: CELL_SIZE,
                    borderRadius: CELL_RADIUS,
                    background: paint.background,
                    boxShadow: paint.boxShadow,
                  }}
                />
              );
            })}
          </div>

          <div
            aria-hidden="true"
            className="mt-2 flex items-center justify-end"
            style={{ columnGap: 4 }}
          >
            <span className="label">Less</span>
            {[0, 1, 2, 3, 4, 5].map((level) => {
              const paint = paintFor(level);
              return (
                <span
                  key={level}
                  style={{
                    width: CELL_SIZE,
                    height: CELL_SIZE,
                    borderRadius: CELL_RADIUS,
                    background: paint.background,
                    boxShadow: paint.boxShadow,
                  }}
                />
              );
            })}
            <span className="label">More</span>
          </div>
        </div>
      </div>
    </figure>
  );
}
