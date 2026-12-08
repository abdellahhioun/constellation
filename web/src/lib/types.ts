export interface StreakSummary {
  /** Consecutive days up to today, or up to yesterday when today is not checked. */
  current: number;
  longest: number;
  lastCheckIn: string | null;
  checkedToday: boolean;
}

export interface Habit {
  id: string;
  name: string;
  color: string;
  glyph: string;
  sortOrder: number;
  createdAt: string;
  archivedAt: string | null;
  streak: StreakSummary;
}

export interface HabitsResponse {
  today: string;
  timeZone: string;
  habits: Habit[];
}

export interface CheckInResponse {
  habitId: string;
  date: string;
  created: boolean;
  timeZone: string;
  streak: StreakSummary;
}

export interface TrendPoint {
  date: string;
  done: number;
}

export interface RollingPoint {
  date: string;
  value: number;
}

export interface HabitStats {
  id: string;
  name: string;
  color: string;
  glyph: string;
  current: number;
  longest: number;
  total: number;
  completionRate: number;
  trend: TrendPoint[];
  rolling: RollingPoint[];
}

export interface HeatmapDay {
  date: string;
  count: number;
}

export interface LongestStreak {
  habitId: string | null;
  habitName: string | null;
  length: number;
  end: string | null;
}

export interface StatsSummary {
  habits: number;
  activeDays: number;
  completionRate: number;
  checkIns: number;
}

export interface StatsResponse {
  today: string;
  timeZone: string;
  range: { from: string; to: string; days: number };
  longestStreak: LongestStreak;
  summary: StatsSummary;
  heatmap: HeatmapDay[];
  habits: HabitStats[];
}

export interface HealthResponse {
  ok: boolean;
  service: string;
  timeZone: string;
}
