import type { FastifyInstance } from 'fastify';
import type { AppContext } from '../context.js';
import { fetchJsonWithTimeout, TimeoutError } from '../lib/http.js';

/**
 * A nightly line for the stats page. This is the only outbound call in the
 * product, and it is strictly optional: it is bounded by an explicit timeout
 * and every failure mode degrades to a local line instead of an error.
 */

const FALLBACK_LINES = [
  'We are all in the gutter, but some of us are looking at the stars.',
  'The nitrogen in our DNA came from the stars. We are made of star-stuff.',
  'Somewhere, something incredible is waiting to be known.',
  'For small creatures such as we, the vastness is bearable only through love.',
];

interface QuoteResult {
  text: string;
  author: string;
  source: 'remote' | 'fallback';
  detail?: string;
}

interface DummyJsonQuote {
  quote?: unknown;
  author?: unknown;
}

export function registerMetaRoutes(app: FastifyInstance, ctx: AppContext): void {
  app.get('/api/meta/quote', async () => {
    const url = process.env.QUOTE_URL ?? 'https://dummyjson.com/quotes/random';
    const fallback: QuoteResult = {
      text: FALLBACK_LINES[Math.floor(Math.random() * FALLBACK_LINES.length)] ?? FALLBACK_LINES[0]!,
      author: 'Anonymous',
      source: 'fallback',
    };

    try {
      const payload = await fetchJsonWithTimeout<DummyJsonQuote>(url, {
        timeoutMs: ctx.outboundTimeoutMs,
      });
      if (typeof payload.quote === 'string' && payload.quote.trim() !== '') {
        return {
          text: payload.quote,
          author: typeof payload.author === 'string' ? payload.author : 'Anonymous',
          source: 'remote',
        } satisfies QuoteResult;
      }
      return { ...fallback, detail: 'Upstream returned an unexpected shape' };
    } catch (error) {
      if (error instanceof TimeoutError) {
        return { ...fallback, detail: `Upstream timed out after ${error.timeoutMs}ms` };
      }
      return { ...fallback, detail: 'Upstream unavailable' };
    }
  });
}
