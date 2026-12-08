import { useEffect, useState } from 'react';

interface Health {
  ok: boolean;
  service: string;
  timeZone: string;
}

export default function App() {
  const [health, setHealth] = useState<Health | null>(null);

  useEffect(() => {
    let alive = true;
    fetch('/api/health')
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error('offline'))))
      .then((data: Health) => alive && setHealth(data))
      .catch(() => alive && setHealth(null));
    return () => {
      alive = false;
    };
  }, []);

  return (
    <main className="grid min-h-dvh place-items-center bg-[#05070f] text-slate-200">
      <div className="text-center">
        <p className="font-mono text-[11px] uppercase tracking-[0.4em] text-slate-500">Local habit sky</p>
        <h1 className="mt-4 text-5xl tracking-tight">Constellation</h1>
        <p className="mt-3 text-sm text-slate-400">
          {health ? `api online · ${health.timeZone}` : 'waiting for the api…'}
        </p>
      </div>
    </main>
  );
}
