/**
 * Single entry point for the database connection.
 *
 * Behaviour is selected by `env.dbDriver`; route handlers never touch the
 * driver. They consume {@link getDb}, {@link tables} and {@link runInTransaction},
 * which together form a dialect-agnostic surface — so swapping drivers touches
 * only this file.
 *
 * Why `tables` is cast: the SQLite and Postgres schemas are declared with
 * identical table and column names, so the Drizzle query-builder calls in the
 * repositories are literally the same code for both dialects. Only the static
 * types differ. We therefore type the repositories against the SQLite schema and
 * substitute the Postgres tables at runtime. The cast is confined to this file.
 */

import fs from 'node:fs'
import path from 'node:path'

import Database from 'better-sqlite3'
import { type BetterSQLite3Database, drizzle as drizzleSqlite } from 'drizzle-orm/better-sqlite3'
import { drizzle as drizzlePg, type NodePgDatabase } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'

import { type DbDriver, env } from '../env.js'
import * as pgSchema from './schema/pg.js'
import * as sqliteSchema from './schema/sqlite.js'

export type Schema = typeof sqliteSchema
export type SqliteDb = BetterSQLite3Database<typeof sqliteSchema>
export type PgDb = NodePgDatabase<typeof pgSchema>

/**
 * The database handle as seen by repositories. Typed as the SQLite flavour;
 * see the file header for why this is sound given identical schemas.
 */
export type Db = SqliteDb

/** Dialect-agnostic table references. */
export const tables: Schema = (env.dbDriver === 'postgres'
  ? pgSchema
  : sqliteSchema) as unknown as Schema

interface SqliteHandle {
  kind: 'sqlite'
  db: SqliteDb
  raw: Database.Database
}

interface PgHandle {
  kind: 'pg'
  db: PgDb
  pool: Pool
}

let cached: SqliteHandle | PgHandle | undefined
let cachedDriver: DbDriver | undefined

function resolveSqliteTarget(): string {
  // The `memory` driver always uses an anonymous in-memory database, regardless
  // of SQLITE_PATH, so tests and ephemeral boots never touch the filesystem.
  if (env.dbDriver === 'memory') return ':memory:'
  if (env.sqlitePath === ':memory:') return ':memory:'
  return path.resolve(process.cwd(), env.sqlitePath)
}

function openSqlite(): SqliteHandle {
  const target = resolveSqliteTarget()
  if (target !== ':memory:') {
    fs.mkdirSync(path.dirname(target), { recursive: true })
  }
  const raw = new Database(target)
  raw.pragma('foreign_keys = ON')
  if (target !== ':memory:') {
    // WAL is meaningless for an in-memory database.
    raw.pragma('journal_mode = WAL')
  }
  raw.pragma('busy_timeout = 5000')
  return { kind: 'sqlite', db: drizzleSqlite(raw, { schema: sqliteSchema }), raw }
}

function openPg(): PgHandle {
  if (!env.databaseUrl) {
    throw new Error('DATABASE_URL is required for DB_DRIVER=postgres')
  }
  const pool = new Pool({
    connectionString: env.databaseUrl,
    ...(env.isProduction ? { ssl: { rejectUnauthorized: false } } : {}),
  })
  return { kind: 'pg', db: drizzlePg(pool, { schema: pgSchema }), pool }
}

function handle(): SqliteHandle | PgHandle {
  if (cached && cachedDriver === env.dbDriver) return cached
  const next = env.dbDriver === 'postgres' ? openPg() : openSqlite()
  cached = next
  cachedDriver = env.dbDriver
  return next
}

export function getDb(): Db {
  return handle().db as Db
}

export function getDriver(): DbDriver {
  return env.dbDriver
}

/** Raw better-sqlite3 handle. Present only for the sqlite/memory drivers. */
export function getRawSqlite(): Database.Database | undefined {
  const current = handle()
  return current.kind === 'sqlite' ? current.raw : undefined
}

/**
 * Driver-aware liveness probe: `select 1` for Postgres, `PRAGMA user_version`
 * for SQLite. Throws when the database is unreachable.
 */
export async function pingDb(): Promise<void> {
  const current = handle()
  if (current.kind === 'pg') {
    await current.pool.query('select 1')
    return
  }
  current.raw.pragma('user_version')
}

// better-sqlite3 executes synchronously and shares one connection, so two
// interleaved async callers could otherwise nest inside one BEGIN/COMMIT.
// Serialising transactions keeps them atomic per caller.
let sqliteTxChain: Promise<unknown> = Promise.resolve()

/**
 * Run `fn` inside a transaction on either dialect.
 *
 * Postgres uses Drizzle's native async transaction. better-sqlite3 cannot run
 * an async transaction callback (it rejects promise-returning functions), so we
 * drive BEGIN/COMMIT manually and serialise callers through a queue.
 */
export async function runInTransaction<T>(fn: (tx: Db) => Promise<T>): Promise<T> {
  const current = handle()

  if (current.kind === 'pg') {
    return current.db.transaction(tx => fn(tx as unknown as Db)) as Promise<T>
  }

  const run = async (): Promise<T> => {
    const { raw, db } = current
    raw.exec('BEGIN')
    try {
      const result = await fn(db as Db)
      raw.exec('COMMIT')
      return result
    } catch (error) {
      // ROLLBACK itself can throw if the transaction already aborted; the
      // original error is the one worth surfacing.
      try {
        raw.exec('ROLLBACK')
      } catch {
        /* transaction already unwound */
      }
      throw error
    }
  }

  const queued = sqliteTxChain.then(run, run)
  // Keep the chain alive but never let a rejection poison later callers.
  sqliteTxChain = queued.catch(() => undefined)
  return queued
}

/** Close the cached driver. Idempotent; safe to call during shutdown. */
export async function closeDb(): Promise<void> {
  const current = cached
  cached = undefined
  cachedDriver = undefined
  if (!current) return
  if (current.kind === 'pg') {
    await current.pool.end()
  } else {
    current.raw.close()
  }
}
