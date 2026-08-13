/**
 * Vitest setup — runs before every test file.
 *
 * We force a deterministic in-memory database and known JWT secrets so a
 * fresh checkout can run `pnpm test` with no external services and no
 * environment file. The lazy `env` proxy in `src/env.ts` reads `process.env`
 * at first access, so any source module that touches `env.*` inside a test
 * picks up these values.
 *
 * Order matters: this file is loaded by Vitest before any `import` of source
 * modules (via the `setupFiles` setting in `vitest.config.ts`), so the
 * overrides below take effect before the first parse.
 */

process.env['DB_DRIVER'] = 'memory'
process.env['JWT_SECRET'] = 'test_jwt_secret_at_least_32_characters_long_xx'
process.env['JWT_REFRESH_SECRET'] = 'test_refresh_secret_at_least_32_characters_long_yy'
process.env['LEVEL_LOG'] = 'silent'
process.env['MAIL_TRANSPORT'] = 'console'
process.env['BACKEND_URL'] = 'http://localhost:3000'
// Port 0 lets the OS assign a free port, so parallel test files never collide.
process.env['PORT'] = '0'
process.env['HOST'] = '127.0.0.1'
// MAIL_FROM and CORS_ORIGINS stay empty (valid for tests).
