import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { fetchWithTimeout, TimeoutError } from '../src/lib/http.js';
import { makeTestApp } from './helpers.js';

interface Stub {
  url: string;
  close: () => Promise<void>;
}

const servers: Stub[] = [];

function startStub(options: { delayMs: number; body?: unknown; status?: number }): Promise<Stub> {
  const server = createServer((_request, response) => {
    setTimeout(() => {
      response.writeHead(options.status ?? 200, { 'content-type': 'application/json' });
      response.end(JSON.stringify(options.body ?? {}));
    }, options.delayMs);
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const address = server.address() as AddressInfo;
      const stub: Stub = {
        url: `http://127.0.0.1:${address.port}/quote`,
        close: () =>
          new Promise<void>((done) => {
            server.closeAllConnections?.();
            server.close(() => done());
          }),
      };
      servers.push(stub);
      resolve(stub);
    });
  });
}

afterEach(async () => {
  while (servers.length > 0) {
    const stub = servers.pop();
    if (stub) await stub.close();
  }
  delete process.env.QUOTE_URL;
});

describe('outbound calls always have a timeout', () => {
  it('aborts a slow request and raises a typed TimeoutError', async () => {
    const stub = await startStub({ delayMs: 400, body: { quote: 'late' } });

    const started = Date.now();
    await expect(fetchWithTimeout(stub.url, { timeoutMs: 40 })).rejects.toBeInstanceOf(TimeoutError);
    expect(Date.now() - started).toBeLessThan(350);
  });

  it('reports how long it waited', async () => {
    const stub = await startStub({ delayMs: 400 });
    await expect(fetchWithTimeout(stub.url, { timeoutMs: 25 })).rejects.toMatchObject({
      code: 'ETIMEDOUT',
      timeoutMs: 25,
    });
  });

  it('rejects a nonsense timeout instead of silently using none', async () => {
    await expect(fetchWithTimeout('http://127.0.0.1:1/', { timeoutMs: 0 })).rejects.toBeInstanceOf(
      RangeError,
    );
  });

  it('lets a fast request through untouched', async () => {
    const stub = await startStub({ delayMs: 0, body: { ok: true } });
    const response = await fetchWithTimeout(stub.url, { timeoutMs: 500 });
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ ok: true });
  });
});

describe('GET /api/meta/quote', () => {
  it('returns the remote line when upstream is healthy', async () => {
    const stub = await startStub({ delayMs: 5, body: { quote: 'Ad astra', author: 'Someone' } });
    process.env.QUOTE_URL = stub.url;

    const { app } = await makeTestApp({ outboundTimeoutMs: 500 });
    const response = await app.inject({ method: 'GET', url: '/api/meta/quote' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ text: 'Ad astra', author: 'Someone', source: 'remote' });
  });

  it('degrades to a local line when upstream hangs — never hangs the app', async () => {
    const stub = await startStub({ delayMs: 800, body: { quote: 'too late' } });
    process.env.QUOTE_URL = stub.url;

    const { app } = await makeTestApp({ outboundTimeoutMs: 60 });
    const started = Date.now();
    const response = await app.inject({ method: 'GET', url: '/api/meta/quote' });
    const elapsed = Date.now() - started;

    expect(response.statusCode).toBe(200);
    expect(elapsed).toBeLessThan(700);
    const body = response.json() as { source: string; text: string; detail?: string };
    expect(body.source).toBe('fallback');
    expect(body.text.length).toBeGreaterThan(0);
    expect(body.detail).toContain('timed out');
  });

  it('degrades when upstream is unreachable', async () => {
    process.env.QUOTE_URL = 'http://127.0.0.1:1/quote';
    const { app } = await makeTestApp({ outboundTimeoutMs: 200 });
    const response = await app.inject({ method: 'GET', url: '/api/meta/quote' });
    expect(response.statusCode).toBe(200);
    expect((response.json() as { source: string }).source).toBe('fallback');
  });
});
