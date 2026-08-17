import 'dotenv/config'

import { defineConfig } from 'drizzle-kit'

import { DB_DRIVERS, type DbDriver } from './src/env.js'

function readDriver(): DbDriver {
  const raw = process.env['DB_DRIVER']
  if (!raw) return 'sqlite'
  if ((DB_DRIVERS as readonly string[]).includes(raw)) return raw as DbDriver
  throw new Error(
    `Unsupported DB_DRIVER for drizzle-kit: ${raw} (expected ${DB_DRIVERS.join(' | ')})`
  )
}

const driver = readDriver()
// The `memory` driver shares the SQLite dialect; only its target differs.
const isPg = driver === 'postgres'
const databaseUrl = process.env['DATABASE_URL']

// `generate` only reads the schema files and writes SQL, so it must work with
// no database reachable. `migrate` actually connects, so that path needs a real
// URL. Guarding on the subcommand keeps offline migration authoring possible
// without silently accepting a bogus URL for commands that will use it.
const isGenerate = process.argv.includes('generate')

if (isPg && !databaseUrl && !isGenerate) {
  throw new Error('DATABASE_URL is required to run drizzle-kit against DB_DRIVER=postgres')
}

export default defineConfig({
  // Dialect-specific output: the generated SQL is not interchangeable, so each
  // dialect keeps its own folder and journal.
  out: isPg ? './drizzle/pg' : './drizzle/sqlite',
  schema: isPg ? './src/db/schema/pg.ts' : './src/db/schema/sqlite.ts',
  dialect: isPg ? 'postgresql' : 'sqlite',
  dbCredentials: isPg
    ? { url: databaseUrl ?? 'postgresql://generate-only/placeholder' }
    : { url: process.env['SQLITE_PATH'] ?? './data/app.sqlite' },
  verbose: true,
  strict: true,
})
