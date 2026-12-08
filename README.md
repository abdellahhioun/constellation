# Constellation

A local habit tracker shaped like a night sky. Each habit is a star; the
brighter it burns, the longer your streak, and habits burning on the same day
are joined into constellations.

Everything runs on your machine. The only outbound call in the whole product is
an optional nightly quote on the stats page, and it is bounded by an explicit
timeout with a local fallback.

## Stack

| Layer    | Choice                                                        |
| -------- | ------------------------------------------------------------- |
| Front    | Vite · React 19 · TypeScript · Tailwind v4                    |
| Back     | Node · Fastify 5 · SQLite (better-sqlite3)                     |
| Tests    | Vitest on both sides                                          |
| Monorepo | pnpm workspaces — `web/` and `server/`                        |

## Run it

```bash
pnpm install
pnpm dev          # api on :5174, web on :5173 (proxied /api)
```

`pnpm dev` starts both packages in parallel. The database lives in
`server/data/constellation.db` and starts empty — every habit and check-in in it
is yours. Demo data is opt-in: run `SEED=true pnpm dev` the very first time to
get six starter habits (it only seeds an empty database).

**Timezone.** A day is the user's day: the web client sends `?tz=` (the browser's
zone) and the server falls back to the machine's zone. `pnpm dev` and `pnpm start`
therefore run in the OS zone on purpose — do not set `TZ` there, or a check-in at
00:30 in Paris would land on the previous day. The server tests are the opposite
case: they pin `TZ=UTC` in `server/package.json` so every instant in the suite is
reproducible on any machine.

## Scripts

| Command           | What it does                              |
| ----------------- | ----------------------------------------- |
| `pnpm dev`        | both apps, watch mode                     |
| `pnpm test`       | Vitest in every package                   |
| `pnpm test:server`| backend only                              |
| `pnpm test:web`   | frontend only                             |
| `pnpm typecheck`  | `tsc --noEmit` everywhere                 |
| `pnpm build`      | production build                          |

## API

All endpoints live under `/api`. Times are civil dates (`YYYY-MM-DD`) in the
caller's timezone, never UTC midnight.

| Method   | Path                              | Notes                                              |
| -------- | --------------------------------- | -------------------------------------------------- |
| `GET`    | `/health`                         | liveness + server timezone                         |
| `GET`    | `/habits?tz=`                     | habits with `current`/`longest` streaks            |
| `POST`   | `/habits`                         | `{ name, color?, glyph? }`                         |
| `PATCH`  | `/habits/:id`                     | rename, recolour, archive                          |
| `DELETE` | `/habits/:id`                     | removes the habit and its check-ins                |
| `GET`    | `/habits/:id/checkins?from&to`    | check-in dates for one habit                       |
| `POST`   | `/habits/:id/checkins`            | `{ at?, date?, tz? }` — omitted = today            |
| `DELETE` | `/habits/:id/checkins/:date`      | un-check                                           |
| `GET`    | `/stats?tz&days`                  | heatmap, longest streak, per-habit trend           |
| `GET`    | `/settings` · `PUT /settings`     | stored timezone preference                         |
| `GET`    | `/meta/quote`                     | nightly line, 3s timeout, local fallback           |

## Why dates are stored as `YYYY-MM-DD`

A check-in is a civil fact, not an instant. Storing the local date means streak
maths only ever adds calendar days, so a 23-hour spring-forward day and a
25-hour fall-back day both count as exactly one day. The instant is converted
to a local date at the edge, in the user's zone, and that conversion is what the
tests pin down (midnight, DST, month end, year end).

## Layout

```
constellation/
├── server/
│   ├── src/
│   │   ├── app.ts          fastify app factory (clock + db injected)
│   │   ├── db.ts           sqlite schema
│   │   ├── repo.ts         data access
│   │   ├── lib/time.ts     civil-date arithmetic
│   │   ├── lib/streaks.ts  streak maths
│   │   ├── lib/insights.ts per-habit streak insights (stats)
│   │   ├── lib/http.ts     outbound calls, always with a timeout
│   │   └── routes/         habits · checkins · stats · meta
│   └── test/               vitest, in-memory db, injected clock
└── web/
    └── src/
        ├── components/     SkyCanvas · TodayPanel · charts/
        ├── lib/            api client, sky model, formatting
        └── hooks/          habits · stats · media query
```

## Design — Nocturne

Warm serif editorial on near-black indigo: Fraunces for display and streak
numerals, Inter for controls, gold as the single accent, glass panels rather than
drop shadows. The brief — with the type scale, palette roles and what was measured
on linear.app and are.na — is in [DESIGN.md](./DESIGN.md).

## Sky performance

Measured with headless Chrome at 1440×900, six seconds per sample, `?stars=N` adding
synthetic field stars:

| Stars drawn | FPS  | p95 frame | Long tasks |
| ----------- | ---- | --------- | ---------- |
| 100         | 60.2 | 16.8 ms   | 0          |
| 250         | 60.1 | 16.8 ms   | 0          |
| 500         | 60.3 | 16.8 ms   | 0          |

60 fps holds at 100 stars and never drops across the whole ramp to 500 — the limit
sits past the tested range. Two draw calls per star off cached gradient sprites, a
nebula painted once per resize, one rAF loop that pauses when the tab is hidden and
respects `prefers-reduced-motion`.

Responsive pass was checked at 390×844, 834×1112 and 1440×900: no horizontal
overflow, no clipped panel, no editorial/panel overlap at any of the three.

## Local measuring tools

The in-app preview browser does not launch on this machine, so the project carries
its own headless Chrome harness (CDP over WebSocket, no dependencies):

```bash
node tools/harness.mjs shot  http://localhost:5173/ .shots/desktop.png --w 1440 --h 900
node tools/harness.mjs eval  http://localhost:5173/ --expr-file tools/audit.page.js --w 390 --h 844
node tools/harness.mjs perf  "http://localhost:5173/?stars=100" --seconds 6
node tools/harness.mjs ramp  http://localhost:5173/ --param stars --from 50 --to 500 --step 50
```

`tools/audit.page.js` reports overflow, clipping, overlap and font loading for any
viewport, so layout claims are measured rather than eyeballed.
