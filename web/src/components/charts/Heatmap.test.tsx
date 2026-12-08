import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import Heatmap from './Heatmap';
import type { HeatmapDay } from '../../lib/types';

function entries(...pairs: Array<[string, number]>): HeatmapDay[] {
  return pairs.map(([date, count]) => ({ date, count }));
}

describe('Heatmap', () => {
  it('renders an empty window without crashing', () => {
    // 2024-03-10 is a Sunday, so 26 full weeks run back to 2023-09-11.
    render(<Heatmap days={[]} today="2024-03-10" />);

    expect(screen.getByRole('grid')).toBeInTheDocument();
    expect(screen.getByText('182 nights, 0 with activity')).toBeInTheDocument();
    expect(screen.getAllByRole('gridcell')).toHaveLength(182);
  });

  it('renders one cell per night and labels a day with its habit count', () => {
    render(
      <Heatmap
        days={entries(['2024-03-08', 2], ['2024-03-09', 1], ['2024-02-26', 3])}
        today="2024-03-10"
        weeks={2}
      />,
    );

    // 2024-02-26 (Mon) through 2024-03-10 (Sun) inclusive.
    expect(screen.getAllByRole('gridcell')).toHaveLength(14);
    expect(screen.getByRole('gridcell', { name: 'Fri 8 Mar: 2 habits' })).toBeInTheDocument();
    expect(screen.getByRole('gridcell', { name: 'Sat 9 Mar: 1 habit' })).toBeInTheDocument();
  });

  it('pads the final column so the grid ends on today', () => {
    // Wednesday: the last column only reaches row 2, so 10 of 14 slots are real.
    render(<Heatmap days={[]} today="2024-03-06" weeks={2} />);

    const cells = screen.getAllByRole('gridcell');
    expect(cells).toHaveLength(10);
    expect(cells.at(-1)).toHaveAttribute('aria-label', 'Wed 6 Mar: 0 habits');
  });

  it('moves focus one week with ArrowRight', async () => {
    const user = userEvent.setup();
    render(<Heatmap days={entries(['2024-03-04', 1])} today="2024-03-17" weeks={2} />);

    const start = screen.getByRole('gridcell', { name: 'Mon 4 Mar: 1 habit' });
    start.focus();
    expect(start).toHaveFocus();

    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('gridcell', { name: 'Mon 11 Mar: 0 habits' })).toHaveFocus();
  });

  it('counts active days in the caption, ignoring days outside the window', () => {
    render(
      <Heatmap
        days={entries(['2024-03-04', 1], ['2024-03-05', 4], ['2024-03-06', 2], ['2024-02-01', 9])}
        today="2024-03-06"
        weeks={2}
      />,
    );

    expect(screen.getByText('10 nights, 3 with activity')).toBeInTheDocument();
  });
});
