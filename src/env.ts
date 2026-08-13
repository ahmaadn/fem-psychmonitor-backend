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

export const MAIL_TRANSPORTS = ['console', 'gmail'] as const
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

    BACKEND_URL: z
      .url()
      .default('http://localhost:3000')
      .transform(value => value.replace(/\/$/, '')),
    MAIL_TRANSPORT: z.enum(MAIL_TRANSPORTS).default('console'),
    MAIL_FROM: optionalTrimmed,
    GOOGLE_MAIL_USER: optionalTrimmed,
    GOOGLE_APP_PASSWORD: optionalTrimmed,

    CLOUDINARY_CLOUD_NAME: optionalTrimmed,
    CLOUDINARY_API_KEY: optionalTrimmed,
    CLOUDINARY_API_SECRET: optionalTrimmed,
    CLOUDINARY_FOLDER: z.string().trim().min(1).default('fem-psychmonitor/avatars'),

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

    if (value.MAIL_TRANSPORT === 'gmail') {
      if (!value.GOOGLE_MAIL_USER) {
        ctx.addIssue({
          code: 'custom',
          path: ['GOOGLE_MAIL_USER'],
          message: 'is required when MAIL_TRANSPORT=gmail',
        })
      }
      if (!value.GOOGLE_APP_PASSWORD) {
        ctx.addIssue({
          code: 'custom',
          path: ['GOOGLE_APP_PASSWORD'],
          message: 'is required when MAIL_TRANSPORT=gmail',
        })
      }
    }

    const cloudinaryValues = [
      value.CLOUDINARY_CLOUD_NAME,
      value.CLOUDINARY_API_KEY,
      value.CLOUDINARY_API_SECRET,
    ]
    const configuredCloudinaryValues = cloudinaryValues.filter(Boolean).length
    if (configuredCloudinaryValues > 0 && configuredCloudinaryValues < cloudinaryValues.length) {
      ctx.addIssue({
        code: 'custom',
        path: ['CLOUDINARY_CLOUD_NAME'],
        message: 'cloud name, API key, and API secret must be configured together',
      })
    }
    if (value.NODE_ENV === 'production' && configuredCloudinaryValues === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['CLOUDINARY_CLOUD_NAME'],
        message: 'Cloudinary credentials are required in production',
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
  backendUrl: string
  mailTransport: MailTransport
  mailFrom: string | undefined
  googleMailUser: string | undefined
  googleAppPassword: string | undefined
  cloudinaryCloudName: string | undefined
  cloudinaryApiKey: string | undefined
  cloudinaryApiSecret: string | undefined
  cloudinaryFolder: string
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
    backendUrl: parsed.BACKEND_URL,
    mailTransport: parsed.MAIL_TRANSPORT,
    mailFrom: parsed.MAIL_FROM,
    googleMailUser: parsed.GOOGLE_MAIL_USER,
    googleAppPassword: parsed.GOOGLE_APP_PASSWORD,
    cloudinaryCloudName: parsed.CLOUDINARY_CLOUD_NAME,
    cloudinaryApiKey: parsed.CLOUDINARY_API_KEY,
    cloudinaryApiSecret: parsed.CLOUDINARY_API_SECRET,
    cloudinaryFolder: parsed.CLOUDINARY_FOLDER,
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
