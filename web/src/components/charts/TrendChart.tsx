import { useMemo } from 'react';
import type { RollingPoint } from '../../lib/types';
import { percent, shortDate } from '../../lib/dates';

export interface TrendChartProps {
  /** Rolling completion rates, oldest first. `value` is a 0..1 rate. */
  points: RollingPoint[];
  /** Habit colour used for the line, the area wash and the head dot. */
  color: string;
  /** Habit name, used by the header row and the accessible name. */
  label: string;
  /** Rendered height in px (the viewBox keeps a 300 unit wide design). */
  height?: number;
}

/** Internal design width; the SVG stretches to the card via `width: 100%`. */
const VIEW_WIDTH = 300;
/** Dot radius, also used to inset the plot so the head dot is never clipped. */
const DOT_RADIUS = 3;
const X_INSET = 4;
const TOP_PAD = 6;
const BOTTOM_PAD = 5;
/** Token: `rgba(238, 233, 255, 0.10)` — the app hairline. */
const HAIRLINE = 'rgba(238, 233, 255, 0.10)';

interface Point {
  x: number;
  y: number;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

function round(value: number): string {
  return value.toFixed(2);
}

function safeShortDate(date: string): string {
  try {
    return shortDate(date);
  } catch {
    return date;
  }
}

/** Evenly spaced X positions; a lone measurement sits at the head of the run. */
function xFor(index: number, count: number): number {
  if (count <= 1) return VIEW_WIDTH - X_INSET;
  return X_INSET + (index / (count - 1)) * (VIEW_WIDTH - 2 * X_INSET);
}

/**
 * Fritsch–Carlson tangents: a monotone cubic that never overshoots its own
 * data, so a 0..1 series can never dip below the baseline or above 100%.
 */
function monotoneTangents(xs: number[], ys: number[]): number[] {
  const count = xs.length;
  const tangents: number[] = new Array<number>(count).fill(0);
  if (count < 2) return tangents;

  const slopes: number[] = [];
  for (let i = 0; i < count - 1; i += 1) {
    const dx = (xs[i + 1] ?? 0) - (xs[i] ?? 0);
    slopes.push(dx === 0 ? 0 : ((ys[i + 1] ?? 0) - (ys[i] ?? 0)) / dx);
  }

  const first = slopes[0] ?? 0;
  const lastSlope = slopes[count - 2] ?? 0;
  tangents[0] = first;
  tangents[count - 1] = lastSlope;

  for (let i = 1; i < count - 1; i += 1) {
    const previous = slopes[i - 1] ?? 0;
    const next = slopes[i] ?? 0;
    tangents[i] = previous * next <= 0 ? 0 : (previous + next) / 2;
  }

  for (let i = 0; i < count - 1; i += 1) {
    const slope = slopes[i] ?? 0;
    if (slope === 0) {
      tangents[i] = 0;
      tangents[i + 1] = 0;
      continue;
    }
    let a = (tangents[i] ?? 0) / slope;
    let b = (tangents[i + 1] ?? 0) / slope;
    if (a < 0) {
      tangents[i] = 0;
      a = 0;
    }
    if (b < 0) {
      tangents[i + 1] = 0;
      b = 0;
    }
    const sum = a * a + b * b;
    if (sum > 9) {
      const scale = 3 / Math.sqrt(sum);
      tangents[i] = scale * a * slope;
      tangents[i + 1] = scale * b * slope;
    }
  }

  return tangents;
}

function linePath(points: Point[]): string {
  const first = points[0];
  if (!first) return '';
  if (points.length === 1) {
    // A lone measurement reads as a flat line across the whole window.
    return `M ${round(X_INSET)} ${round(first.y)} L ${round(first.x)} ${round(first.y)}`;
  }

  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const tangents = monotoneTangents(xs, ys);

  let path = `M ${round(first.x)} ${round(first.y)}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const from = points[i];
    const to = points[i + 1];
    if (!from || !to) break;
    const dx = to.x - from.x;
    const control1 = from.y + ((tangents[i] ?? 0) * dx) / 3;
    const control2 = to.y - ((tangents[i + 1] ?? 0) * dx) / 3;
    path += ` C ${round(from.x + dx / 3)} ${round(control1)}, ${round(to.x - dx / 3)} ${round(
      control2,
    )}, ${round(to.x)} ${round(to.y)}`;
  }
  return path;
}

function areaPath(points: Point[], line: string, floorY: number): string {
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last || !line) return '';
  const left = points.length === 1 ? X_INSET : first.x;
  return `${line} L ${round(last.x)} ${round(floorY)} L ${round(left)} ${round(floorY)} Z`;
}

export default function TrendChart({ points, color, label, height = 72 }: TrendChartProps) {
  const geometry = useMemo(() => {
    const top = TOP_PAD;
    const floor = Math.max(top + 1, height - BOTTOM_PAD);
    const coords: Point[] = points.map((point, index) => ({
      x: xFor(index, points.length),
      y: floor - clamp01(point.value) * (floor - top),
    }));
    const line = linePath(coords);
    return {
      floor,
      line,
      area: areaPath(coords, line, floor),
      last: coords[coords.length - 1] ?? null,
    };
  }, [points, height]);

  const firstPoint = points[0];
  const lastPoint = points[points.length - 1];
  const hasData = firstPoint !== undefined && lastPoint !== undefined;
  const toPercent = (value: number) => percent(clamp01(value));

  const accessibleLabel = hasData
    ? `${label} trend, last 30 days, from ${toPercent(firstPoint.value)} to ${toPercent(
        lastPoint.value,
      )}`
    : `${label} trend, last 30 days, no data yet`;

  const title = hasData
    ? `${label} trend, ${safeShortDate(firstPoint.date)} – ${safeShortDate(lastPoint.date)}`
    : `${label} trend, last 30 days, no data yet`;

  return (
    <div className="w-full">
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <p className="label">{label}</p>
        <span className="numeral text-ash text-[13px] leading-none" style={hasData ? { color } : undefined}>
          {hasData ? toPercent(lastPoint.value) : '—'}
        </span>
      </div>

      <svg
        role="img"
        aria-label={accessibleLabel}
        viewBox={`0 0 ${VIEW_WIDTH} ${height}`}
        width="100%"
        height={height}
        preserveAspectRatio="none"
        focusable="false"
        className="block w-full"
      >
        <title>{title}</title>

        {/* Value 0 — the "nothing done" baseline. */}
        <line
          data-testid="trend-baseline"
          x1={0}
          y1={geometry.floor}
          x2={VIEW_WIDTH}
          y2={geometry.floor}
          stroke={HAIRLINE}
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
        />

        {hasData ? (
          <>
            <path
              data-testid="trend-area"
              d={geometry.area}
              fill={color}
              fillOpacity={0.12}
              stroke="none"
            />
            <path
              data-testid="trend-line"
              d={geometry.line}
              fill="none"
              stroke={color}
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
            {geometry.last ? (
              <circle
                data-testid="trend-last-dot"
                cx={geometry.last.x}
                cy={geometry.last.y}
                r={DOT_RADIUS}
                fill={color}
                stroke="none"
              />
            ) : null}
          </>
        ) : (
          <text
            x={VIEW_WIDTH / 2}
            y={height / 2}
            textAnchor="middle"
            dominantBaseline="middle"
            className="label"
            fill="currentColor"
          >
            no data yet
          </text>
        )}
      </svg>
    </div>
  );
}
