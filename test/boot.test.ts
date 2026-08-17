/* Boot smoke: prove /health returns 200 against DB_DRIVER=memory. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { closeDb, getRawSqlite } from '../src/db/client.js'
import { boot } from '../src/index.js'

let baseUrl: string
let server: Awaited<ReturnType<typeof boot>>

beforeAll(async () => {
  server = await boot()
  const address = server.address()
  if (!address || typeof address === 'string') {
    throw new Error('expected a numeric port for an in-memory boot')
  }
  baseUrl = `http://127.0.0.1:${address.port}`
})

afterAll(async () => {
  await new Promise<void>(resolve => server.close(() => resolve()))
  await closeDb()
})

interface MasterRow {
  name: string
}

describe('health probe', () => {
  it('reports the driver and a healthy db', async () => {
    const response = await fetch(`${baseUrl}/health`)
    expect(response.status).toBe(200)
    const body = (await response.json()) as { ok: boolean; driver: string; db: string }
    expect(body.ok).toBe(true)
    expect(body.driver).toBe('memory')
    expect(body.db).toBe('connected')
  })

  it('root route returns the app name', async () => {
    const response = await fetch(`${baseUrl}/`)
    expect(response.status).toBe(200)
    const body = (await response.json()) as { name: string; status: string }
    expect(body.name).toBe('fem-psychmonitor-server')
    expect(body.status).toBe('running')
  })

  it('migrated the memory database with all 14 user tables', () => {
    const raw = getRawSqlite()
    if (!raw) throw new Error('expected better-sqlite3 handle for memory driver')
    const rows = raw
      .prepare<[], MasterRow>(`SELECT name FROM sqlite_master WHERE type='table' ORDER BY name`)
      .all()
    const names = rows.map(row => row.name)
    expect(names).toEqual(
      expect.arrayContaining([
        'users',
        'refresh_tokens',
        'password_resets',
        'detection_sessions',
        'detection_results',
        'daily_moods',
        'mental_score_log',
        'ocean_questions',
        'psych_questions',
        'psych_options',
        'psych_classes',
        'psych_meta',
        'saran_ocean',
        'saran_default_neutral',
      ])
    )
  })
})
