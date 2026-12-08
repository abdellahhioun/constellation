import { fileURLToPath } from 'node:url';
import { buildApp } from './app.js';
import { createDb } from './db.js';
import { seedIfEmpty } from './seed.js';
import { listHabits } from './repo.js';

const port = Number(process.env.PORT ?? 5174);
const host = process.env.HOST ?? '127.0.0.1';
const databaseFile =
  process.env.DATABASE_FILE ?? fileURLToPath(new URL('../data/constellation.db', import.meta.url));

const db = createDb(databaseFile);

/** Demo data is opt-in: a real sky starts empty. Run with SEED=true for a filled sky. */
if (process.env.SEED === 'true' && listHabits(db, true).length === 0) {
  seedIfEmpty(db);
  console.log('[constellation] seeded demo habits (SEED=true)');
}

const app = await buildApp({ db, logger: true });

await app.listen({ port, host });
console.log(`[constellation] api on http://${host}:${port}`);

const shutdown = async (signal: string) => {
  console.log(`[constellation] ${signal} — closing`);
  try {
    await app.close();
  } finally {
    if (db.open) db.close();
    process.exit(0);
  }
};

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
