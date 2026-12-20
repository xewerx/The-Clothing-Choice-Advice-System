# The Clothing Choice Advice System

A responsive web app built from *Requirements specification v1.0*. A user sends a photo of an
outfit, other users (Advisors) rate it, and if nobody answers in time an AI Tool does.

**Stack:** Node.js + TypeScript (Express, Prisma, Socket.IO) · React + TypeScript (Vite) · PostgreSQL · Docker Compose

## Run locally

```bash
cp .env.example .env          # optional: put ANTHROPIC_API_KEY here
docker compose up -d --build
```

Open **http://localhost:8080**. On first start, with an empty database, the backend creates demo data:
**12 users** from 9 countries and **15 outfit queries** with illustrated photos. Some queries are still waiting
for Advisors, some have ratings and comments, and some were answered by the AI Tool. Every account uses the password `password123`:

| email | country | languages | notes |
|---|---|---|---|
| anna@demo.local | PL | pl, en | has a waiting query and an AI-evaluated one |
| piotr@demo.local | PL | pl | availability on – Polish queries in the feed |
| john@demo.local | GB | en | availability on |
| emma@demo.local | GB | en, fr | AI evaluation followed by a human rating |
| olena@demo.local | UA | uk, pl, en | most priority points |
| marie, lukas, sofia, giulia, tomas, jan, kasia `@demo.local` | FR, DE, ES, IT, CZ, NL, PL | | |

Seed commands:
- `docker compose exec backend npm run seed` creates missing demo users and adds the sample queries if they aren't there yet.
- Add `-- --force` to add the sample queries again.
- `docker compose down -v && docker compose up -d --build` starts over from an empty database.

The seed photos in `backend/seed/images` are original flat illustrations made by `backend/scripts/generate-seed-images.py` (Pillow).
Waiting queries are seeded with real deadlines, so the AI Tool answers them a few minutes after start if no one rates them first.

To act as Customer and Advisor at the same time, open a second browser or a private window and log in as another user.

To stop the app run `docker compose down`. Add `-v` to also delete the database and the photos.

### AI Tool (FR07)
- If `ANTHROPIC_API_KEY` is set, the backend sends the photo and description to Claude (`claude-opus-5-5`) and asks for 3 ratings with short advice in the query's language. It uses structured JSON output, and server-side refusal fallback is on.
- If no key is set, a built-in **mock** returns random ratings with canned advice. Use it for development and demos.
- To choose a provider explicitly, set `AI_PROVIDER=auto|claude|mock`.

### Development without Docker
```bash
docker compose up -d db                       # or any PostgreSQL
export DATABASE_URL=postgresql://ccas:ccas@localhost:5432/ccas
cd backend && npm install && npx prisma migrate deploy
SEED_DEMO=true npm run dev
cd frontend && npm install && npm run dev     # http://localhost:5173 (proxies /api to :4000)
npm test  # in backend/ – unit tests of routing, ordering, stats, moderation
```
To use this setup, expose the db port first by adding `ports: ["5432:5432"]` to the `db` service.

## Project layout
```
docker-compose.yml        db (postgres) · backend (API + websockets) · frontend (nginx serving the SPA, proxies /api, /socket.io)
backend/
  config/                 app-config.json (waiting times, matching weights, points rules…), banned-words.json
  prisma/                 schema + migrations
  src/routes/             auth, me (profile), queries (queries, feed, ratings, reports, photos)
  src/services/           matching (FR04/05), points (FR08), ai + aiScheduler (FR07), moderation, realtime, stats
frontend/src/pages/       Auth, NewQuery (Ask), MyQueries, QueryDetail, Advise, Profile
```

## Requirements traceability

| Req | Implementation |
|---|---|
| FR01 | Register (email, password, name, country, languages) and log in. One account covers both roles. JWT in an httpOnly cookie for the web, `Authorization: Bearer` for other clients. |
| FR02 | Pick languages (at least 1) on the profile page and use the availability switch on the Advise page. *Available* means a websocket is connected **and** the switch is on. An unavailable Advisor's feed is empty. |
| FR03 | Photo from the camera (`capture`) or the gallery, downscaled in the browser. Description up to 200 characters. Language is one of the user's own or 🌐 *any*. Answer type ⭐ (default) or 👍/👎. Waiting time 5/10/15 min. |
| FR04 | `services/matching.ts`: queries go first to Advisors who know the language (all Advisors for *any*), with the author's country ranked first. If no available Advisor knows the language, other Advisors get it as a fallback. Authors never see their own queries. |
| FR05 | The feed updates live over Socket.IO. Order: language match, same country, author's priority, then time. You can give a rating, a comment or both. *Any* queries take a rating only. One rating per Advisor per query (DB unique constraint). |
| FR06 | Live average ⭐ or 👍/👎 counts, plus the number of ratings, pushed over websocket. Advisors are anonymous. |
| FR07 | A scheduler checks every 10 s for queries with no answer past their deadline and calls the AI Tool. Its results get an **AI** badge and the note "not a human opinion". Advisors can still rate afterwards. |
| FR08 | Points for each rating (+1 for a comment) are shown on the profile. Priority is saved with each query. More points move the query higher in feeds and keep it visible longer. |
| NFR02 | The AI evaluation arrives no later than the sweep interval (10 s) after the deadline, well under 60 s. |
| NFR03 | Every function is available as a REST API under `/api` (see below). |
| NFR04 | Mobile-first CSS with a bottom tab bar on phones. Tested at 360 px with no horizontal scrolling. |
| NFR06 | The UI relies on icons, flags, stars and thumbs. Free text appears only in the description and the comment. |
| NFR10 | Passwords are hashed with bcrypt (cost 12). |
| NFR11 | *Delete account* (password required) removes the user, their queries, ratings and photos. |
| NFR12 | Rate limits on login, queries, ratings and reports. Points are capped per day and per author per day, and ratings less than 5 s apart earn no points. |
| NFR13 | A banned-word filter (with basic de-obfuscation) blocks comments. Customers can report 🚩 a comment, which hides it and saves the report. |
| NFR14 | `backend/config/*.json` is mounted into the container and reloaded automatically when it changes. No rebuild needed. |

Not covered by the code, because they belong to production infrastructure: **NFR07** (99.5 % availability monitoring), **NFR08** (daily backups of the `db-data` and `uploads` volumes, e.g. `pg_dump` from cron), **NFR09** (TLS: put a reverse proxy such as Caddy or Traefik in front of `frontend` and set `COOKIE_SECURE=true`), **NFR16** (horizontal scaling: add the Socket.IO Redis adapter and move presence to Redis; the AI scheduler already claims queries atomically, so several instances are safe).

## REST API (NFR03)

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/auth/register`, `/api/auth/login`, `/api/auth/logout` | FR01 |
| GET/PATCH/DELETE | `/api/me` | profile, languages, delete account |
| PUT | `/api/me/availability` | `{ available }` |
| GET | `/api/me/points` | balance + history |
| GET | `/api/config` | waiting times, languages, countries, limits |
| POST | `/api/queries` | multipart: `photo`, `description?`, `language`, `answerType`, `waitingMinutes` |
| GET | `/api/queries/mine`, `/api/queries/:id` | own queries with stats, ratings, AI evaluations |
| DELETE | `/api/queries/:id` | delete own query |
| GET | `/api/feed` | Advisor feed |
| POST | `/api/queries/:id/recommendations` | `{ rating?, comment? }` |
| POST | `/api/recommendations/:id/report` | report a comment |
| GET | `/api/photos/:file` | photo (authenticated) |

Websocket events (`/socket.io`, authenticated by cookie or `auth.token`): `feed:changed` (to Advisors) and `query:updated` (to the author, carrying fresh stats).
