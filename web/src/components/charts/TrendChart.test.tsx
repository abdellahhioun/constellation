import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import TrendChart from './TrendChart';
import type { RollingPoint } from '../../lib/types';

function series(values: number[]): RollingPoint[] {
  return values.map((value, index) => ({
    date: `2025-01-${String(index + 1).padStart(2, '0')}`,
    value,
  }));
}

const COLOR = '#e7c48d';

describe('TrendChart', () => {
  it('renders an accessible image whose label carries the from/to percentages', () => {
    render(<TrendChart points={series([0.4, 0.55, 0.8])} color={COLOR} label="Stretch" />);

    const chart = screen.getByRole('img', {
      name: 'Stretch trend, last 30 days, from 40% to 80%',
    });

    expect(chart.tagName.toLowerCase()).toBe('svg');
    expect(chart).toHaveAttribute('viewBox', '0 0 300 72');
    expect(chart).toHaveAttribute('width', '100%');
    expect(chart).toHaveAttribute('preserveAspectRatio', 'none');
    expect(chart.querySelector('title')).toHaveTextContent('Stretch trend');
  });

  it('handles an empty series without throwing', () => {
    expect(() =>
      render(<TrendChart points={[]} color={COLOR} label="Read" />),
    ).not.toThrow();

    const chart = screen.getByRole('img', { name: 'Read trend, last 30 days, no data yet' });
    expect(screen.getByText('no data yet')).toBeInTheDocument();
    expect(screen.getByTestId('trend-baseline')).toBeInTheDocument();
    expect(chart.querySelector('[data-testid="trend-line"]')).toBeNull();
    expect(chart.querySelector('[data-testid="trend-area"]')).toBeNull();
    expect(chart.querySelector('[data-testid="trend-last-dot"]')).toBeNull();
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('still draws a flat line and a head dot for a single point', () => {
    render(<TrendChart points={series([0.62])} color={COLOR} label="Water" />);

    const line = screen.getByTestId('trend-line');
    const d = line.getAttribute('d') ?? '';
    expect(d).toMatch(/^M \d+(\.\d+)? \d+(\.\d+)? L \d+(\.\d+)? \d+(\.\d+)?$/);
    expect(d).not.toContain('NaN');
    // Flat: both endpoints share the same y.
    const ys = [...d.matchAll(/[ML] [-\d.]+ ([-\d.]+)/g)].map((match) => match[1]);
    expect(new Set(ys).size).toBe(1);
    expect(screen.getByTestId('trend-last-dot')).toBeInTheDocument();
  });

  it('paints the last-point dot in the habit colour', () => {
    render(<TrendChart points={series([0.2, 0.4, 0.9])} color="#d79aa6" label="Journal" />);

    const dot = screen.getByTestId('trend-last-dot');
    expect(dot).toHaveAttribute('fill', '#d79aa6');
    expect(dot).toHaveAttribute('r', '3');
    // 90% sits just under the 6 unit top padding of the 72 unit tall viewBox.
    expect(Number(dot.getAttribute('cy'))).toBeLessThan(20);
    expect(Number(dot.getAttribute('cy'))).toBeGreaterThan(6);
  });

  it('clamps out-of-range values when building the label and the geometry', () => {
    render(<TrendChart points={series([1.4, 0.5])} color={COLOR} label="Sleep" />);

    expect(
      screen.getByRole('img', { name: 'Sleep trend, last 30 days, from 100% to 50%' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('140%')).toBeNull();
    // The leading 1.4 is clamped to 1, so the curve is pinned to the top padding
    // (y = 6 in the 72 unit tall viewBox) instead of running off the canvas.
    const d = screen.getByTestId('trend-line').getAttribute('d') ?? '';
    const [, firstY] = /^M [-\d.]+ ([-\d.]+)/.exec(d) ?? [];
    expect(Number(firstY)).toBeCloseTo(6, 2);
    expect(d).not.toContain('NaN');
  });

  it('clamps negative values to 0%', () => {
    render(<TrendChart points={series([-0.4, 0.5])} color={COLOR} label="Focus" />);

    expect(
      screen.getByRole('img', { name: 'Focus trend, last 30 days, from 0% to 50%' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('-40%')).toBeNull();
    // The leading -0.4 is clamped to 0, i.e. down onto the baseline (y = 67).
    const d = screen.getByTestId('trend-line').getAttribute('d') ?? '';
    const [, firstY] = /^M [-\d.]+ ([-\d.]+)/.exec(d) ?? [];
    expect(Number(firstY)).toBeCloseTo(67, 2);
  });

  it('draws a flat path without divide-by-zero when every value is identical', () => {
    render(<TrendChart points={series([0.5, 0.5, 0.5, 0.5])} color={COLOR} label="Walk" />);

    const d = screen.getByTestId('trend-line').getAttribute('d') ?? '';
    expect(d).not.toContain('NaN');
    expect(d).not.toContain('Infinity');
    // Every command is x-first, so the odd numbers are the y coordinates: a flat
    // series must produce exactly one distinct y (no NaN, no drift).
    const numbers = [...d.matchAll(/-?\d+(?:\.\d+)?/g)].map((match) => Number(match[0]));
    const ys = numbers.filter((_, index) => index % 2 === 1);
    expect(ys.length).toBeGreaterThan(0);
    expect(new Set(ys.map((y) => y.toFixed(2))).size).toBe(1);
    expect(screen.getByTestId('trend-area').getAttribute('d')).not.toContain('NaN');
  });

  it('honours a custom height', () => {
    render(<TrendChart points={series([0.1, 0.2])} color={COLOR} label="Read" height={120} />);

    expect(screen.getByRole('img')).toHaveAttribute('viewBox', '0 0 300 120');
  });
});
