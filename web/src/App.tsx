import { useCallback, useEffect, useMemo, useState } from 'react';
import SkyCanvas from './components/SkyCanvas';
import SiteHeader from './components/SiteHeader';
import SkyPage from './pages/SkyPage';
import StatsPage from './pages/StatsPage';
import { useHabits } from './hooks/useHabits';
import { useStats } from './hooks/useStats';
import { useRoute } from './lib/router';
import { buildConstellations, buildStars } from './lib/sky';
import { installPerfHooks, starsFromQuery } from './lib/perf';

const initialExtraStars = starsFromQuery(
  typeof window === 'undefined' ? '' : window.location.search,
);

export default function App() {
  const { route } = useRoute();
  const store = useHabits();
  const stats = useStats(182);
  const [extraStars, setExtraStars] = useState(initialExtraStars ?? 0);
  const [pulseId, setPulseId] = useState<string | null>(null);

  const stars = useMemo(() => buildStars(store.habits, extraStars), [store.habits, extraStars]);
  const constellations = useMemo(() => buildConstellations(stars), [stars]);

  useEffect(() => {
    installPerfHooks({
      starCount: () => stars.length,
      setStars: setExtraStars,
      stars: () =>
        stars.map((star) => ({
          id: star.id,
          x: star.x,
          y: star.y,
          brightness: star.brightness,
          radius: star.radius,
        })),
    });
  }, [stars.length]);

  useEffect(() => {
    if (store.lastToggled?.checked) setPulseId(store.lastToggled.habitId);
  }, [store.lastToggled]);

  // The record is real data: reread it whenever the habit set changes or the page opens.
  useEffect(() => {
    if (route === 'stats') stats.reload();
  }, [route, store.revision, stats.reload]);

  const handlePulseHandled = useCallback(() => setPulseId(null), []);

  return (
    <div className="relative flex min-h-[100svh] flex-col overflow-x-hidden">
      <div className="fixed inset-0 z-0">
        <SkyCanvas
          stars={stars}
          constellations={constellations}
          pulseId={pulseId}
          onPulseHandled={handlePulseHandled}
          className="block h-full w-full"
        />
      </div>

      {route === 'stats' && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0 bg-[rgba(7,7,15,0.78)] backdrop-blur-[1px]"
        />
      )}

      <div className="relative z-10 flex min-h-[100svh] flex-1 flex-col">
        <SiteHeader route={route} today={store.today} timeZone={store.timeZone} />

        <main className="flex w-full flex-1 flex-col px-5 sm:px-8 lg:px-12">
          {route === 'stats' ? <StatsPage stats={stats} /> : <SkyPage store={store} />}
        </main>
      </div>
    </div>
  );
}
