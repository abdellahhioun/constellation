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
`server/data/constellation.db` and is seeded with six starter habits on first
run (`SEED=false` to skip).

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
│   │   ├── lib/http.ts     outbound calls, always with a timeout
│   │   └── routes/         habits · checkins · stats · meta
│   └── test/               vitest, in-memory db, injected clock
└── web/
    └── src/
        ├── components/     SkyView · TodayPanel · …
        └── lib/            api client, formatting
```
