#!/usr/bin/env node
/**
 * Local-only design fixture: fills the running API with plausible habits and
 * history so the sky, panel and record can be judged with real layout.
 *
 *   node tools/seed-demo.mjs [--base http://localhost:5174] [--clear]
 *
 * Creates nothing in production: it talks to whatever API you point it at.
 * Use --clear to delete every habit it (or you) created.
 */
const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const index = args.indexOf(name);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
};

const base = flag('--base', 'http://localhost:5174').replace(/\/$/, '');
const clear = args.includes('--clear');

async function request(path, options) {
  const headers = options?.body === undefined ? {} : { 'content-type': 'application/json' };
  const res = await fetch(`${base}${path}`, {
    ...options,
    headers: { ...headers, ...(options?.headers ?? {}) },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`${options?.method ?? 'GET'} ${path} → ${res.status}`);
  return res.status === 204 ? null : res.json();
}

const habits = [
  { name: 'Morning pages', color: '#a8c3a0', density: 1, streak: 9 },
  { name: 'Strength training', color: '#e0b276', density: 0.62, streak: 0 },
  { name: 'Read twenty pages', color: '#93b4da', density: 0.8, streak: 4 },
  { name: 'No screens after ten', color: '#b49cd2', density: 0.45, streak: 0 },
  { name: 'Evening walk', color: '#d79aa6', density: 0.72, streak: 2 },
];

const dateKey = (date) => date.toISOString().slice(0, 10);

if (clear) {
  const { habits: existing } = await request('/api/habits');
  for (const habit of existing) {
    await request(`/api/habits/${habit.id}`, { method: 'DELETE' });
  }
  console.log(`cleared ${existing.length} habit(s)`);
  process.exit(0);
}

const { today } = await request('/api/habits');
const anchor = new Date(`${today}T12:00:00Z`);
let checkIns = 0;

for (const [index, habit] of habits.entries()) {
  const { habit: created } = await request('/api/habits', {
    method: 'POST',
    body: JSON.stringify({ name: habit.name, color: habit.color }),
  });

  for (let back = 0; back < 150; back += 1) {
    const day = new Date(anchor);
    day.setUTCDate(day.getUTCDate() - back);
    const noise = Math.sin((index + 1) * 97 + back * 13) * 10_000;
    const roll = noise - Math.floor(noise);
    if (back < habit.streak || roll < habit.density) {
      await request(`/api/habits/${created.id}/checkins`, {
        method: 'POST',
        body: JSON.stringify({ date: dateKey(day) }),
      });
      checkIns += 1;
    }
  }
}

console.log(`seeded ${habits.length} habits, ${checkIns} check-ins, anchored to ${today}`);
