import 'dotenv/config'

import { z } from 'zod'

/**
 * Database driver selector.
 *
 * - `sqlite`   — file-backed better-sqlite3 at {@link Env.sqlitePath}
 * - `memory`   — better-sqlite3 `:memory:`; migrations + seed run on every boot
 * - `postgres` — node-postgres pool; requires `DATABASE_URL`
 */
export const DB_DRIVERS = ['sqlite', 'memory', 'postgres'] as const
export type DbDriver = (typeof DB_DRIVERS)[number]

export const MAIL_TRANSPORTS = ['logger', 'smtp'] as const
export type MailTransport = (typeof MAIL_TRANSPORTS)[number]

const optionalTrimmed = z
  .string()
  .trim()
  .optional()
  .transform(value => (value === undefined || value.length === 0 ? undefined : value))

const commaSeparatedList = z
  .string()
  .optional()
  .transform(value =>
    (value ?? '')
      .split(',')
      .map(entry => entry.trim())
      .filter(entry => entry.length > 0)
  )

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),

    DB_DRIVER: z.enum(DB_DRIVERS).default('sqlite'),
    SQLITE_PATH: z.string().trim().min(1).default('./data/app.sqlite'),
    DATABASE_URL: optionalTrimmed,

    // 0 is valid and means "let the OS assign a free port" — required so tests
    // can boot a real server without racing over a fixed port.
    PORT: z.coerce.number().int().min(0).max(65535).default(3000),
    // 0.0.0.0 so the Android emulator can reach the host via 10.0.2.2.
    HOST: z.string().trim().min(1).default('0.0.0.0'),
    LEVEL_LOG: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),

    JWT_SECRET: z.string().min(32, 'must be at least 32 characters'),
    JWT_REFRESH_SECRET: z.string().min(32, 'must be at least 32 characters'),
    JWT_ACCESS_EXPIRATION: z.string().trim().min(1).default('60m'),
    JWT_REFRESH_EXPIRATION: z.string().trim().min(1).default('7d'),

    MAIL_TRANSPORT: z.enum(MAIL_TRANSPORTS).default('logger'),
    MAIL_FROM: optionalTrimmed,

    CORS_ORIGINS: commaSeparatedList,
  })
  .superRefine((value, ctx) => {
    if (value.DB_DRIVER === 'postgres' && !value.DATABASE_URL) {
      ctx.addIssue({
        code: 'custom',
        path: ['DATABASE_URL'],
        message: 'is required when DB_DRIVER=postgres',
      })
    }

    if (value.JWT_SECRET === value.JWT_REFRESH_SECRET) {
      ctx.addIssue({
        code: 'custom',
        path: ['JWT_REFRESH_SECRET'],
        message: 'must differ from JWT_SECRET',
      })
    }
  })

export type Env = {
  nodeEnv: 'development' | 'test' | 'production'
  isProduction: boolean
  dbDriver: DbDriver
  sqlitePath: string
  databaseUrl: string | undefined
  port: number
  host: string
  logLevel: string
  jwtSecret: string
  jwtRefreshSecret: string
  jwtAccessExpiration: string
  jwtRefreshExpiration: string
  mailTransport: MailTransport
  mailFrom: string | undefined
  corsOrigins: string[]
}

/**
 * Parse `source` into a validated {@link Env}.
 *
 * Throws a single aggregated error listing *every* invalid key rather than
 * failing on the first one, so a misconfigured deploy is fixed in one pass.
 */
export function parseEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema.safeParse(source)

  if (!result.success) {
    const details = result.error.issues
      .map(issue => `  - ${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('\n')
    throw new Error(`Invalid environment configuration:\n${details}`)
  }

  const parsed = result.data

  return {
    nodeEnv: parsed.NODE_ENV,
    isProduction: parsed.NODE_ENV === 'production',
    dbDriver: parsed.DB_DRIVER,
    sqlitePath: parsed.SQLITE_PATH,
    databaseUrl: parsed.DATABASE_URL,
    port: parsed.PORT,
    host: parsed.HOST,
    logLevel: parsed.LEVEL_LOG,
    jwtSecret: parsed.JWT_SECRET,
    jwtRefreshSecret: parsed.JWT_REFRESH_SECRET,
    jwtAccessExpiration: parsed.JWT_ACCESS_EXPIRATION,
    jwtRefreshExpiration: parsed.JWT_REFRESH_EXPIRATION,
    mailTransport: parsed.MAIL_TRANSPORT,
    mailFrom: parsed.MAIL_FROM,
    corsOrigins: parsed.CORS_ORIGINS,
  }
}

let _env: Env | undefined

/**
 * Override the cached env. Test-only: lets a test force config without
 * re-parsing or polluting global env. Pass `undefined` to reset.
 */
export function setEnvOverride(value: Env | undefined): void {
  _env = value
}

/**
 * Lazy env singleton — every module pulls from this so we can override env in
 * tests without the parse step running at import time.
 */
export function getEnv(): Env {
  if (!_env) {
    _env = parseEnv()
  }
  return _env
}

// Convenience export for application code; throws if env is invalid.
export const env = new Proxy({} as Env, {
  get(_target, prop) {
    return Reflect.get(getEnv() as object, prop)
  },
})
