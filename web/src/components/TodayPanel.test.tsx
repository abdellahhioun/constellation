import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import TodayPanel from './TodayPanel';
import type { Habit } from '../lib/types';

function habit(id: string, name: string, current: number, checkedToday: boolean): Habit {
  return {
    id,
    name,
    color: '#a8c3a0',
    glyph: '',
    sortOrder: 0,
    createdAt: '2024-03-01T00:00:00.000Z',
    archivedAt: null,
    streak: {
      current,
      longest: Math.max(current, 5),
      lastCheckIn: checkedToday ? '2024-03-10' : '2024-03-09',
      checkedToday,
    },
  };
}

const baseProps = {
  status: 'ready' as const,
  habits: [] as Habit[],
  today: '2024-03-10',
  timeZone: 'Europe/Paris',
  error: null,
  notice: null,
  pending: new Set<string>(),
  creating: false,
  lastToggled: null,
  onToggle: () => {},
  onAdd: async () => true,
  onDelete: () => {},
  onRetry: () => {},
  onDismissNotice: () => {},
};

describe('TodayPanel', () => {
  it('lists today\'s habits with their streaks', () => {
    render(
      <TodayPanel
        {...baseProps}
        habits={[habit('1', 'Meditate', 12, true), habit('2', 'Read', 3, false)]}
      />,
    );

    expect(screen.getByRole('heading', { name: /Sunday 10 March/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Meditate/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Read/ })).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '1');
  });

  it('toggles a habit with a click and with the keyboard', async () => {
    const onToggle = vi.fn();
    const user = userEvent.setup();
    const meditate = habit('1', 'Meditate', 12, true);

    render(<TodayPanel {...baseProps} habits={[meditate]} onToggle={onToggle} />);

    await user.click(screen.getByRole('button', { name: /^Meditate/ }));
    expect(onToggle).toHaveBeenCalledTimes(1);

    screen.getByRole('button', { name: /^Meditate/ }).focus();
    await user.keyboard('{Enter}');
    expect(onToggle).toHaveBeenCalledTimes(2);

    await user.keyboard(' ');
    expect(onToggle).toHaveBeenCalledTimes(3);
  });

  it('moves focus between rows with the arrow keys', async () => {
    const user = userEvent.setup();
    render(
      <TodayPanel
        {...baseProps}
        habits={[habit('1', 'Meditate', 2, false), habit('2', 'Read', 4, false)]}
      />,
    );

    const first = screen.getByRole('button', { name: /^Meditate/ });
    first.focus();
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Read/ }));
    await user.keyboard('{ArrowUp}');
    expect(document.activeElement).toBe(first);
  });

  it('shows a skeleton while loading', () => {
    render(<TodayPanel {...baseProps} status="loading" habits={[]} />);
    expect(screen.getByRole('region', { name: /Sunday 10 March/ })).toHaveAttribute(
      'aria-busy',
      'true',
    );
  });

  it('shows an error with a retry action', async () => {
    const onRetry = vi.fn();
    const user = userEvent.setup();
    render(
      <TodayPanel
        {...baseProps}
        status="error"
        error="The server is unreachable."
        onRetry={onRetry}
      />,
    );

    const alert = screen.getByRole('alert');
    expect(within(alert).getByText('The server is unreachable.')).toBeInTheDocument();
    await user.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalled();
  });

  it('offers a first habit when the sky is empty', async () => {
    const onAdd = vi.fn(async () => true);
    const user = userEvent.setup();
    render(<TodayPanel {...baseProps} onAdd={onAdd} />);

    expect(screen.getByText('An empty sky')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /New star/ }));
    await user.type(screen.getByLabelText('New habit name'), 'Stretch{Enter}');

    expect(onAdd).toHaveBeenCalledWith('Stretch');
  });

  it('announces a check-off politely', () => {
    render(
      <TodayPanel
        {...baseProps}
        habits={[habit('1', 'Meditate', 6, true)]}
        lastToggled={{ habitId: '1', name: 'Meditate', checked: true }}
      />,
    );

    expect(screen.getByText('Meditate checked. 6 days in a row.')).toBeInTheDocument();
  });

  it('asks before deleting, and Escape keeps the habit', async () => {
    const onDelete = vi.fn();
    const user = userEvent.setup();
    render(
      <TodayPanel
        {...baseProps}
        habits={[habit('1', 'Meditate', 6, true)]}
        onDelete={onDelete}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Remove Meditate' }));
    expect(screen.getByText('Remove “Meditate”?')).toBeInTheDocument();
    expect(onDelete).not.toHaveBeenCalled();

    await user.keyboard('{Escape}');
    expect(screen.queryByText('Remove “Meditate”?')).not.toBeInTheDocument();
    expect(onDelete).not.toHaveBeenCalled();
  });

  it('puts focus on Keep, then deletes only on Remove', async () => {
    const onDelete = vi.fn();
    const user = userEvent.setup();
    render(
      <TodayPanel
        {...baseProps}
        habits={[habit('1', 'Meditate', 6, true)]}
        onDelete={onDelete}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Remove Meditate' }));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Keep' }));

    await user.click(screen.getByRole('button', { name: 'Remove' }));
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(onDelete).toHaveBeenCalledWith(expect.objectContaining({ id: '1', name: 'Meditate' }));
  });

  it('names the history that goes with a deleted habit', async () => {
    const user = userEvent.setup();
    render(
      <TodayPanel {...baseProps} habits={[habit('1', 'Meditate', 6, true)]} onDelete={() => {}} />,
    );

    await user.click(screen.getByRole('button', { name: 'Remove Meditate' }));
    expect(screen.getByText('6 days of history goes with it.')).toBeInTheDocument();
  });

  it('opens the composer and focuses it when the page asks for a new star', () => {
    // A non-empty sky keeps the composer closed until it is asked for.
    const habits = [habit('1', 'Meditate', 2, false)];
    const { rerender } = render(
      <TodayPanel {...baseProps} habits={habits} composerSignal={0} />,
    );

    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();

    rerender(<TodayPanel {...baseProps} habits={habits} composerSignal={1} />);

    const field = screen.getByRole('textbox');
    expect(field).toHaveFocus();
    expect(field).toHaveAttribute('placeholder', 'Read twenty pages…');
  });
});
