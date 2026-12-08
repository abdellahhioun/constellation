import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { createDb, type Db } from '../src/db.js';

export interface TestApp {
  app: FastifyInstance;
  db: Db;
}

const open: TestApp[] = [];

export async function makeTestApp(
  options: { now?: string; timeZone?: string; db?: Db; outboundTimeoutMs?: number } = {},
): Promise<TestApp> {
  const db = options.db ?? createDb(':memory:');
  const app = await buildApp({
    db,
    now: () => new Date(options.now ?? '2025-06-15T12:00:00.000Z'),
    defaultTimeZone: options.timeZone ?? 'UTC',
    outboundTimeoutMs: options.outboundTimeoutMs ?? 3_000,
  });
  const harness = { app, db };
  open.push(harness);
  return harness;
}

afterEach(async () => {
  while (open.length > 0) {
    const harness = open.pop();
    if (harness) await harness.app.close();
  }
});

export interface HabitPayload {
  id: string;
  name: string;
  color: string;
  streak: { current: number; longest: number; checkedToday: boolean; atRisk: boolean };
}

export async function createHabit(app: FastifyInstance, name = 'Read', tz = 'UTC'): Promise<HabitPayload> {
  const response = await app.inject({
    method: 'POST',
    url: `/api/habits?tz=${encodeURIComponent(tz)}`,
    payload: { name },
  });
  if (response.statusCode !== 201) {
    throw new Error(`createHabit failed: ${response.statusCode} ${response.body}`);
  }
  return response.json().habit as HabitPayload;
}

export async function checkIn(
  app: FastifyInstance,
  habitId: string,
  body: Record<string, unknown>,
): Promise<Response_> {
  const response = await app.inject({
    method: 'POST',
    url: `/api/habits/${habitId}/checkins`,
    payload: body,
  });
  return { status: response.statusCode, body: response.json() } as Response_;
}

export interface Response_ {
  status: number;
  body: Record<string, unknown>;
}
