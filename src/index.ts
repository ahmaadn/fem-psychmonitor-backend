import { createServer, type Server } from 'node:http'

import cors from 'cors'
import express, { type Express, type NextFunction, type Request, type Response } from 'express'
import { rateLimit } from 'express-rate-limit'
import * as helmet from 'helmet'

import { AppError, errorBody, wrapError } from './config/errors.js'
import { logger } from './config/logger.js'
import { closeDb, getDriver, pingDb } from './db/client.js'
import { runMigrations } from './db/migrator.js'
import { seedIfEmpty } from './db/seed.js'
import { env } from './env.js'
import { authRouter } from './routes/auth.js'
import { dailyMoodsRouter } from './routes/daily-moods.js'
import { masterRouter } from './routes/master.js'
import { sessionsRouter } from './routes/sessions.js'
import { statsRouter } from './routes/stats.js'
import { syncRouter } from './routes/sync.js'
import { usersRouter } from './routes/users.js'

/**
 * Build the Express app. Pure factory — no `listen()`, no process-level
 * signal handlers — so tests can mount it and exercise the full middleware
 * stack without owning the process lifecycle.
 */
export function createApp(): Express {
  const app = express()

  // ── Hardening ─────────────────────────────────────────────────────────
  app.disable('x-powered-by')
  app.use(helmet.default())

  // CORS is an allowlist. An empty CORS_ORIGINS blocks *browser* origins
  // outright; non-browser clients (the Flutter app) send no Origin header and
  // are unaffected either way.
  app.use(
    cors({
      origin: env.corsOrigins.length > 0 ? env.corsOrigins : false,
      credentials: true,
    })
  )

  // A session with many result windows is still only a few KB; 1mb is
  // generous headroom while still bounding a hostile request.
  app.use(express.json({ limit: '1mb' }))
  app.use(express.urlencoded({ extended: false, limit: '16kb' }))

  app.use((req: Request, _res: Response, next: NextFunction) => {
    logger.debug({ method: req.method, path: req.path }, 'request')
    next()
  })

  // ── Meta (unversioned, so probes don't need to know the prefix) ────────
  app.get('/', (_req: Request, res: Response) => {
    res.json({ name: 'fem-psychmonitor-server', status: 'running' })
  })

  app.get('/health', async (_req: Request, res: Response) => {
    try {
      await pingDb()
      res.json({ ok: true, driver: getDriver(), db: 'connected', uptime: process.uptime() })
    } catch (error) {
      res.status(500).json({
        ok: false,
        driver: getDriver(),
        db: 'disconnected',
        error: error instanceof Error ? error.message : 'Unknown error',
      })
    }
  })

  // ── API v1 ────────────────────────────────────────────────────────────
  // JSON only; field names are the app's camelCase so `fromJson` works
  // unmodified against these payloads.
  //
  // Auth endpoints are rate-limited: they are the ones worth brute-forcing.
  // Disabled under NODE_ENV=test so the suite isn't throttled into flakes.
  if (env.nodeEnv !== 'test') {
    app.use(
      '/api/v1/auth',
      rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: 50,
        standardHeaders: 'draft-7',
        legacyHeaders: false,
        handler: (_req, res) => {
          const error = AppError.rateLimited()
          res.status(error.status).json(errorBody(error))
        },
      })
    )
  }

  app.use('/api/v1/auth', authRouter)
  app.use('/api/v1/users', usersRouter)
  // `/stats` is mounted separately from `/sessions` so the literal `stats`
  // segment can never be captured by `/sessions/:id`.
  app.use('/api/v1/stats', statsRouter)
  app.use('/api/v1/sessions', sessionsRouter)
  app.use('/api/v1/daily-moods', dailyMoodsRouter)
  app.use('/api/v1/master', masterRouter)
  app.use('/api/v1/sync', syncRouter)

  // ── 404 ───────────────────────────────────────────────────────────────
  // Anything that reaches here matched no route. Returning the standard
  // envelope keeps clients on a single error-parsing path.
  app.use((_req: Request, res: Response) => {
    const error = AppError.notFound('Route not found')
    res.status(error.status).json(errorBody(error))
  })

  // ── Error handler ─────────────────────────────────────────────────────
  // Must take four args for Express to treat it as an error handler.
  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const wrapped = wrapError(error)
    if (wrapped.code === 'INTERNAL') {
      // Unexpected: log the stack so it is diagnosable, but never send it.
      logger.error(
        { err: error instanceof Error ? error.stack : String(error) },
        'unhandled internal error'
      )
    } else {
      logger.warn({ code: wrapped.code, message: wrapped.message }, 'request error')
    }
    res.status(wrapped.status).json(errorBody(wrapped))
  })

  return app
}

// Vercel invokes the exported Express app as a serverless function.
export default createApp()

/**
 * Boot the API: migrate, seed, then listen. Returns the server so the caller
 * owns shutdown.
 */
export async function boot(): Promise<Server> {
  await runMigrations()
  await seedIfEmpty()
  const app = createApp()
  const server = createServer(app)
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(env.port, env.host, () => resolve())
  })
  logger.info({ driver: env.dbDriver, port: env.port, host: env.host }, 'server listening')
  return server
}

// Only take over the process when run directly (`tsx src/index.ts`), never
// when imported by a test.
const entrypoint = process.argv[1]?.replace(/\\/g, '/') ?? ''
const isEntrypoint = entrypoint.length > 0 && import.meta.url.endsWith(entrypoint)

if (isEntrypoint) {
  const server = await boot()
  const shutdown = async (signal: NodeJS.Signals): Promise<void> => {
    logger.info({ signal }, 'shutdown initiated')
    await new Promise<void>(resolve => server.close(() => resolve()))
    await closeDb()
    process.exit(0)
  }
  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
}
