export interface PerfStats {
  fps: number;
  frames: number;
  durationMs: number;
  averageFrameMs: number;
  p95FrameMs: number;
  worstFrameMs: number;
  longTasks: number;
}

function percentile(values: number[], ratio: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.round(ratio * (sorted.length - 1))));
  return sorted[index] ?? 0;
}

/** Measures real animation frames — not a synthetic timer. */
export function measureFps(durationMs = 5000): Promise<PerfStats> {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame !== 'function') {
      resolve({
        fps: 0,
        frames: 0,
        durationMs,
        averageFrameMs: 0,
        p95FrameMs: 0,
        worstFrameMs: 0,
        longTasks: 0,
      });
      return;
    }

    const frameTimes: number[] = [];
    let longTasks = 0;
    let observer: PerformanceObserver | null = null;

    try {
      observer = new PerformanceObserver((list) => {
        longTasks += list.getEntries().length;
      });
      observer.observe({ entryTypes: ['longtask'] });
    } catch {
      observer = null;
    }

    const start = performance.now();
    let last = start;

    const finish = () => {
      observer?.disconnect();
      const elapsed = performance.now() - start;
      resolve({
        fps: Number(((frameTimes.length / elapsed) * 1000).toFixed(1)),
        frames: frameTimes.length,
        durationMs: Math.round(elapsed),
        averageFrameMs: Number(
          (frameTimes.reduce((sum, value) => sum + value, 0) / Math.max(1, frameTimes.length)).toFixed(2),
        ),
        p95FrameMs: Number(percentile(frameTimes, 0.95).toFixed(2)),
        worstFrameMs: Number(Math.max(0, ...frameTimes).toFixed(2)),
        longTasks,
      });
    };

    const tick = (now: number) => {
      frameTimes.push(now - last);
      last = now;
      if (now - start < durationMs) requestAnimationFrame(tick);
      else finish();
    };

    requestAnimationFrame(tick);
  });
}

export interface ConstellationPerfApi {
  perf: (durationMs?: number) => Promise<PerfStats>;
  starCount: () => number;
  setStars: (count: number) => void;
  stars: () => Array<{ id: string; x: number; y: number; brightness: number; radius: number }>;
}

declare global {
  interface Window {
    __constellation?: ConstellationPerfApi;
  }
}

export function starsFromQuery(search: string): number | null {
  const params = new URLSearchParams(search);
  const raw = params.get('stars');
  if (raw === null) return null;
  const value = Number.parseInt(raw, 10);
  return Number.isFinite(value) && value >= 0 ? Math.min(value, 5000) : null;
}

export function installPerfHooks(handlers: {
  starCount: () => number;
  setStars: (count: number) => void;
  stars?: () => Array<{ id: string; x: number; y: number; brightness: number; radius: number }>;
}): void {
  if (typeof window === 'undefined') return;
  window.__constellation = {
    perf: measureFps,
    starCount: handlers.starCount,
    setStars: handlers.setStars,
    stars: handlers.stars ?? (() => []),
  };
}
