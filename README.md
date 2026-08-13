# fem-psychmonitor-server

Express 5 + Drizzle API for the **Fem-Psychmonitor** Flutter app.

The database driver is switchable by environment variable, so the same code
runs against SQLite (local dev), an in-memory database (tests/CI), or
PostgreSQL (deploy).

> This package is a git submodule (`ahmaadn/fem-psychmonitor-backend`). Commit
> inside `server/`, then update the submodule pointer in the parent repo.

## Quick start

```bash
pnpm install
cp .env.example .env      # then set JWT_SECRET and JWT_REFRESH_SECRET
pnpm dev                  # http://localhost:3000/health
```

Both JWT secrets are required, must be at least 32 characters, and must differ
from each other. Set the public `BACKEND_URL` so reset email links return to this
server. Boot fails fast with an aggregated list of every invalid key.

Profile images are Cloudinary-only. Set `CLOUDINARY_CLOUD_NAME`,
`CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET`; no image is written to local
disk. Production boot requires all three values.

Password email uses `MAIL_TRANSPORT=gmail` with `GOOGLE_MAIL_USER` and a Google
App Password in `GOOGLE_APP_PASSWORD`. `MAIL_TRANSPORT=console` is the local/CI
fallback. A failed Gmail delivery also logs the reset URL as the requested
console fallback.

## Scripts

| Command | Description |
|---------|-------------|
| `pnpm dev` | Watch-mode server (`tsx watch`) |
| `pnpm start` | Run the server once |
| `pnpm typecheck` | `tsc --noEmit` |
| `pnpm lint` / `pnpm lint:fix` | Biome check / autofix |
| `pnpm test` | Vitest (in-memory driver) |
| `pnpm test:coverage` | Vitest + coverage report |
| `pnpm db:generate` | Generate migrations for the current `DB_DRIVER` |
| `pnpm db:migrate` | Apply migrations (Postgres deploy path) |

CI gate order on PR and `main`: **typecheck → lint → test:coverage**.

## Database drivers

`DB_DRIVER` selects the backend:

| Value | Storage | Migrations | Seed |
|-------|---------|------------|------|
| `sqlite` | file at `SQLITE_PATH` (default `./data/app.sqlite`) | on boot | on boot, if empty |
| `memory` | anonymous `:memory:` | on boot | on boot |
| `postgres` | `DATABASE_URL` (required) | `pnpm db:migrate` in deploy — **never** on boot | `pnpm db:seed` (deploy step, not yet implemented) |

SQLite connections set `foreign_keys=ON`, `busy_timeout=5000`, and `journal_mode=WAL`
(skipped for `:memory:`).

### Generating migrations

The emitted SQL is dialect-specific and **not** interchangeable, so each dialect
has its own folder and journal. Generate both when the schema changes:

```bash
DB_DRIVER=sqlite   pnpm db:generate   # -> drizzle/sqlite/
DB_DRIVER=postgres pnpm db:generate   # -> drizzle/pg/
```

`db:generate` only reads schema files, so it works with no database reachable.

## Architecture

```
src/
  env.ts              Zod-validated environment; fails fast at boot
  index.ts            App factory, middleware stack, router mounts, boot()
  config/             errors (wire envelope), logger, validation, asyncHandler
  db/
    client.ts         Driver factory, tables, transactions, health probe
    migrator.ts       Boot migrations (sqlite/memory only)
    seed.ts           Idempotent master-table seeding
    schema/{sqlite,pg}.ts   Per-dialect schemas, structurally equivalent
    repos/            Dialect-agnostic data access (users, sessions, stats)
    seed/*.json       Copies of assets/questions/* (see caveat below)
  middleware/auth.ts  Bearer-token guard, populates req.auth
  routes/             auth, users, sessions, stats, master, sync
  services/           auth (bcrypt/JWT/rotation), mailer, Cloudinary
```

Route handlers talk only to `src/db/repos/*`, never to a dialect-specific
schema. Swapping drivers touches `db/client.ts` alone.

## API

Base path `/api/v1`. API field names are the app's **camelCase**, so the existing
Flutter `fromJson` implementations work unmodified. The reset-password link and
form are HTML served by this same backend; no frontend URL is required.

Errors are always `{ error: { code, message, details? } }` with `code` drawn from
a closed set: `VALIDATION_ERROR`, `AUTH_INVALID_CREDENTIALS`,
`AUTH_TOKEN_INVALID`, `NOT_FOUND`, `CONFLICT`, `RATE_LIMITED`, `INTERNAL`.

**Meta** (unversioned, for probes) — `GET /` · `GET /health`

**Auth** — `POST /auth/register` (201, 409 on duplicate email) ·
`POST /auth/login` · `POST /auth/refresh` · `POST /auth/logout` (204) ·
`POST /auth/forgot-password` (always 202) · `GET /auth/reset-password?token=...`
(backend-hosted form) · `POST /auth/reset-password` (204 for JSON, completion page
for form submission)

**Users** (bearer) — `GET /users/me` · `PUT /users/me` ·
`PUT /users/me/avatar` (multipart `image`, max 5 MB) · `DELETE /users/me/avatar` ·
`POST /users/me/password` · `PUT /users/me/assessment` · `DELETE /users/me` (204) ·
`POST /users/me/reset` (204)

**Sessions** (bearer) — `GET /sessions?limit=&offset=&days=&on=YYYY-MM-DD` ·
`GET /sessions/calendar?year=&month=` · `PUT /sessions/:id` ·
`GET /sessions/:id` · `PATCH /sessions/:id` · `DELETE /sessions/:id` (204)

**Stats** (bearer) — `GET /stats/home` · `GET /stats/weekly` · `GET /stats/series?days=7`

**Master** (public) — `GET /master/ocean` · `GET /master/psych`

**Sync** (bearer) — `GET /sync?since=<epochMs>`

### Notes that matter

- **`PUT /sessions/:id`, not `POST /sessions`.** The client owns the session id,
  which makes a retried sync push idempotent by construction.
- **`note` semantics.** An absent key leaves the note alone; `null` and `""`
  both clear it, matching `sqlite_detection_repository.dart`.
- **`allProbs` is length 6** in `EmotionLabelType` order: happy, sad, anger,
  fearful, disgust, neutral. Do not reorder — see `AGENTS.md`.
- **`displayEmotion = correctedEmotion ?? dominantEmotion`** stays client-side;
  the server stores and returns both columns verbatim. Stats endpoints do apply
  the rule when aggregating, to match the local screens.
- **`tzOffsetMinutes`** on `/stats/*` shifts day bucketing to the client's local
  calendar. It uses the sign convention of `Date#getTimezoneOffset()` (UTC+7 is
  `-420`). Omitted means UTC, which will disagree with a non-UTC user's screen.
- **`audioFilePath` is opaque.** Stored for round-trip fidelity, never resolved.
- **Guests never sync.** `continueAsGuest()` hardcodes `guest_local` /
  `guest@local` on every install, so the server has no guest concept and rejects
  `guest@local` at registration.
- **Refresh tokens rotate strictly** and are stored only as SHA-256 hashes.
  Reusing a revoked token revokes the user's whole family and returns 401.
- **Avatar URLs are server-owned.** `PUT /users/me` does not accept `avatarUrl`;
  clients upload image bytes to the avatar endpoint and receive the Cloudinary
  HTTPS URL in the returned user object.

## Seed data caveat

`src/db/seed/{ocean,psych_localized,saran_ocean}.json` are **copies** of
`assets/questions/*` from the parent Flutter repo. A submodule cannot reach
`../assets/`, and symlinks are unreliable on Windows.

These copies drift silently if the app's JSON changes. Re-sync with:

```bash
cp ../assets/questions/{ocean,psych_localized,saran_ocean}.json src/db/seed/
```

`psych.json` is deliberately excluded — `QuestionSeeder` uses the localised
variant.

## Client wiring status

The Flutter app currently wires `Sqlite*Repository` with no `baseUrl`, so
`SqliteSyncService.isEnabled` is `false` and nothing reaches this server yet.
Implementing `Api*Repository`, filling in `SqliteSyncService._dispatch`, and
setting `baseUrl` is a separate follow-up on the app side.

## License

MIT — see [LICENSE](LICENSE). Contribution workflow in [CONTRIBUTING.md](CONTRIBUTING.md).
