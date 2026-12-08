#!/usr/bin/env node
/**
 * Headless Chrome harness (CDP over WebSocket, no extra deps).
 *
 *   node tools/harness.mjs shot  <url> <out.png> [--w 1280] [--h 800] [--wait 1200] [--full]
 *   node tools/harness.mjs eval  <url> "<js expression>" [--w 1280] [--h 800] [--wait 800]
 *   node tools/harness.mjs perf  <url> [--seconds 5] [--w 1280] [--h 800]
 *   node tools/harness.mjs ramp  <url> --param stars --from 50 --to 500 --step 50 [--seconds 3]
 *
 * Used because the in-app preview browser cannot launch on this machine.
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const CHROME = process.env.CHROME_BIN ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = Number(process.env.CHROME_PORT ?? 19222);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Every CDP-admin call is bounded, same rule as the app: never hang on a socket. */
const CDP_TIMEOUT_MS = 10_000;
const cdpFetch = (url, init = {}) =>
  fetch(url, { ...init, signal: AbortSignal.timeout(CDP_TIMEOUT_MS) });

function parseArgs(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg.startsWith('--')) {
      const key = arg.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) {
        flags[key] = true;
      } else {
        flags[key] = next;
        i += 1;
      }
    } else {
      positional.push(arg);
    }
  }
  return { positional, flags };
}

class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    this.events = [];
    ws.addEventListener('message', (event) => {
      const message = JSON.parse(event.data);
      if (message.id && this.pending.has(message.id)) {
        const { resolve, reject } = this.pending.get(message.id);
        this.pending.delete(message.id);
        if (message.error) reject(new Error(`${message.error.message} (${message.error.code})`));
        else resolve(message.result);
      } else if (message.method) {
        this.events.push(message);
      }
    });
  }

  send(method, params = {}) {
    this.id += 1;
    const id = this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error(`${method} timed out`));
        }
      }, 30_000);
    });
  }

  close() {
    try {
      this.ws.close();
    } catch {
      /* ignore */
    }
  }
}

async function launchChrome() {
  const profile = mkdtempSync(path.join(tmpdir(), 'cst-harness-'));
  const proc = spawn(
    CHROME,
    [
      '--headless=new',
      `--remote-debugging-port=${PORT}`,
      `--user-data-dir=${profile}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--hide-scrollbars',
      '--mute-audio',
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      '--disable-backgrounding-occluded-windows',
      'about:blank',
    ],
    { stdio: 'ignore' },
  );

  for (let attempt = 0; attempt < 100; attempt += 1) {
    try {
      const response = await cdpFetch(`http://127.0.0.1:${PORT}/json/version`);
      if (response.ok) break;
    } catch {
      /* not up yet */
    }
    await sleep(100);
  }

  return {
    proc,
    profile,
    async stop() {
      proc.kill('SIGTERM');
      await sleep(150);
      try {
        rmSync(profile, { recursive: true, force: true });
      } catch {
        /* ignore */
      }
    },
  };
}

async function openPage(url, width, height) {
  const response = await cdpFetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, {
    method: 'PUT',
  });
  if (!response.ok) throw new Error(`could not create target: ${response.status}`);
  const target = await response.json();

  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', () => reject(new Error('websocket failed')), { once: true });
  });

  const cdp = new Cdp(ws);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: false,
  });

  const loaded = new Promise((resolve) => {
    const timer = setInterval(() => {
      if (cdp.events.some((event) => event.method === 'Page.loadEventFired')) {
        clearInterval(timer);
        resolve();
      }
    }, 50);
    setTimeout(() => {
      clearInterval(timer);
      resolve();
    }, 20_000);
  });

  await cdp.send('Page.navigate', { url });
  await loaded;

  return { cdp, targetId: target.id };
}

async function evaluate(cdp, expression) {
  const result = await cdp.send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
    userGesture: true,
  });
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.exception?.description ?? 'evaluate threw');
  }
  return result.result.value;
}

function pageErrors(cdp) {
  return cdp.events
    .filter((event) => event.method === 'Runtime.exceptionThrown')
    .map((event) => event.params.exceptionDetails?.exception?.description ?? 'exception');
}

async function main() {
  const { positional, flags } = parseArgs(process.argv.slice(2));
  const [mode, url] = positional;
  if (!mode || !url) {
    console.error('usage: node tools/harness.mjs <shot|eval|perf|ramp> <url> ...');
    process.exit(2);
  }

  const width = Number(flags.w ?? 1280);
  const height = Number(flags.h ?? 800);
  const wait = Number(flags.wait ?? 1200);
  const chrome = await launchChrome();

  try {
    if (mode === 'ramp') {
      const param = String(flags.param ?? 'stars');
      const from = Number(flags.from ?? 50);
      const to = Number(flags.to ?? 500);
      const step = Number(flags.step ?? 50);
      const seconds = Number(flags.seconds ?? 3);
      const rows = [];

      for (let value = from; value <= to; value += step) {
        const target = new URL(url);
        target.searchParams.set(param, String(value));
        const page = await openPage(target.toString(), width, height);
        await sleep(wait);
        const stats = await evaluate(
          page.cdp,
          `window.__constellation.perf(${seconds * 1000}).then((r) => ({ ...r, stars: window.__constellation.starCount() }))`,
        );
        rows.push({ value, ...stats });
        page.cdp.close();
        await cdpFetch(`http://127.0.0.1:${PORT}/json/close/${page.targetId}`);
      }

      const header = ['count', 'fps', 'p95FrameMs', 'longTasks', 'drawn'];
      console.log(header.join('\t'));
      for (const row of rows) {
        console.log([row.value, row.fps, row.p95FrameMs, row.longTasks, row.stars].join('\t'));
      }
      const limit = rows.filter((row) => row.fps >= 58).map((row) => row.value).pop();
      console.log(`# holds >=58 fps up to ${limit ?? 0} stars`);
      return;
    }

    const page = await openPage(url, width, height);
    await sleep(wait);

    if (mode === 'eval') {
      const expression = flags['expr-file']
        ? readFileSync(String(flags['expr-file']), 'utf8')
        : positional[2];
      if (!expression) throw new Error('eval needs an expression');
      const value = await evaluate(page.cdp, expression);
      console.log(typeof value === 'string' ? value : JSON.stringify(value, null, 2));
    } else if (mode === 'shot') {
      const out = positional[2];
      if (!out) throw new Error('shot needs an output path');
      if (flags.full) {
        const metrics = await page.cdp.send('Page.getLayoutMetrics');
        const content = metrics.cssContentSize ?? metrics.contentSize;
        await page.cdp.send('Emulation.setDeviceMetricsOverride', {
          width,
          height: Math.max(height, Math.ceil(content.height)),
          deviceScaleFactor: 1,
          mobile: false,
        });
        await sleep(400);
      }
      const shot = await page.cdp.send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(out, Buffer.from(shot.data, 'base64'));
      console.log(`${out} (${width}x${height})`);
    } else if (mode === 'perf') {
      const seconds = Number(flags.seconds ?? 5);
      const stats = await evaluate(page.cdp, `window.__constellation.perf(${seconds * 1000})`);
      console.log(JSON.stringify(stats));
    } else {
      throw new Error(`unknown mode ${mode}`);
    }

    const errors = pageErrors(page.cdp);
    if (errors.length > 0) console.error(`page errors:\n${errors.join('\n')}`);
    page.cdp.close();
    await cdpFetch(`http://127.0.0.1:${PORT}/json/close/${page.targetId}`);
  } finally {
    await chrome.stop();
  }
}

main().catch((error) => {
  console.error(`harness failed: ${error.message}`);
  process.exit(1);
});
