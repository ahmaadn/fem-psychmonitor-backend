/**
 * Route coverage for sessions, users, stats, master and sync.
 *
 * All test files share one fork (see `vitest.config.ts`), so they also share
 * the in-memory database. Emails and session ids here are namespaced `api.*`
 * to avoid colliding with `auth.test.ts`.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { boot } from '../src/index.js'

interface ErrorBody {
  error: { code: string; message: string }
}

interface DailyMoodPayload {
  userId: string
  date: string
  emotion: string
  createdAt: number
  updatedAt: number
}

interface SessionPayload {
  id: string
  userId: string
  startedAt: number
  stoppedAt: number
  sourceType: 'live' | 'upload'
  audioFilePath: string | null
  dominantEmotion: string
  dominantConfidence: number
  note: string | null
  correctedEmotion: string | null
  selfReportEmotion: string | null
  results: Array<{
    id: string
    sessionId: string
    startSec: number
    endSec: number
    label: string
    confidence: number
    allProbs: number[]
  }>
}

let baseUrl: string
let server: Awaited<ReturnType<typeof boot>>
let accessToken: string
let userId: string

async function api<T>(
  method: string,
  path: string,
  options: { body?: unknown; token?: string | null | undefined } = {}
): Promise<{ status: number; body: T }> {
  const headers: Record<string, string> = {}
  if (options.body !== undefined) headers['content-type'] = 'application/json'
  // `undefined` means "use the shared fixture token"; `null` means
  // "send no Authorization header at all".
  const token = options.token === undefined ? accessToken : options.token
  if (token) headers['authorization'] = `Bearer ${token}`

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
  })
  const text = await response.text()
  return {
    status: response.status,
    body: (text.length > 0 ? JSON.parse(text) : undefined) as T,
  }
}

/** A full session payload with sensible defaults, overridable per test. */
function sessionFixture(overrides: Partial<SessionPayload> = {}): SessionPayload {
  const id = overrides.id ?? `sess_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
  return {
    id,
    userId,
    startedAt: Date.now() - 60_000,
    stoppedAt: Date.now(),
    sourceType: 'live',
    audioFilePath: null,
    dominantEmotion: 'happy',
    dominantConfidence: 0.82,
    note: null,
    correctedEmotion: null,
    selfReportEmotion: null,
    results: [
      {
        id: `${id}_r0`,
        sessionId: id,
        startSec: 0,
        endSec: 3,
        label: 'happy',
        // Order is EmotionLabelType.values: happy, sad, anger, fearful, disgust, neutral
        confidence: 0.82,
        allProbs: [0.82, 0.04, 0.03, 0.05, 0.02, 0.04],
      },
    ],
    ...overrides,
  }
}

beforeAll(async () => {
  server = await boot()
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('expected numeric port')
  baseUrl = `http://127.0.0.1:${address.port}`

  const registered = await api<{
    user: { id: string }
    accessToken: string
  }>('POST', '/api/v1/auth/register', {
    token: null,
    body: {
      fullName: 'API Fixture',
      email: 'api.fixture@example.com',
      password: 'api-fixture-password-1',
    },
  })
  if (registered.status !== 201) {
    throw new Error(`fixture registration failed: ${registered.status}`)
  }
  accessToken = registered.body.accessToken
  userId = registered.body.user.id
})

afterAll(async () => {
  await new Promise<void>(resolve => server.close(() => resolve()))
})

describe('auth guard', () => {
  it('rejects unauthenticated access to protected routes', async () => {
    for (const path of [
      '/api/v1/users/me',
      '/api/v1/sessions',
      '/api/v1/stats/home',
      '/api/v1/sync',
    ]) {
      const res = await api<ErrorBody>('GET', path, { token: null })
      expect(res.status, `${path} should require auth`).toBe(401)
      expect(res.body.error.code).toBe('AUTH_TOKEN_INVALID')
    }
  })

  it('returns the standard envelope for an unknown route', async () => {
    const res = await api<ErrorBody>('GET', '/api/v1/does-not-exist', { token: null })
    expect(res.status).toBe(404)
    expect(res.body.error.code).toBe('NOT_FOUND')
  })
})

describe('profile image upload contract', () => {
  it('rejects client-controlled avatar URLs on the profile endpoint', async () => {
    const res = await api<ErrorBody>('PUT', '/api/v1/users/me', {
      body: { avatarUrl: 'https://example.com/not-cloudinary.jpg' },
    })
    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('VALIDATION_ERROR')
  })

  it('requires multipart image field before contacting Cloudinary', async () => {
    const response = await fetch(`${baseUrl}/api/v1/users/me/avatar`, {
      method: 'PUT',
      headers: { authorization: `Bearer ${accessToken}` },
      body: new FormData(),
    })
    expect(response.status).toBe(400)
    const body = (await response.json()) as ErrorBody
    expect(body.error.code).toBe('VALIDATION_ERROR')
  })

  it('rejects unsupported multipart file types', async () => {
    const body = new FormData()
    body.append('image', new Blob(['not an image'], { type: 'text/plain' }), 'avatar.txt')
    const response = await fetch(`${baseUrl}/api/v1/users/me/avatar`, {
      method: 'PUT',
      headers: { authorization: `Bearer ${accessToken}` },
      body,
    })
    expect(response.status).toBe(400)
    const result = (await response.json()) as ErrorBody
    expect(result.error.code).toBe('VALIDATION_ERROR')
  })
})

describe('PUT /api/v1/sessions/:id — idempotent upsert', () => {
  it('accepts epoch-ms timestamps and returns them unchanged', async () => {
    const fixture = sessionFixture({ startedAt: 1_723_596_000_000, stoppedAt: 1_723_596_060_000 })
    const res = await api<{ session: SessionPayload }>('PUT', `/api/v1/sessions/${fixture.id}`, {
      body: fixture,
    })
    expect(res.status).toBe(200)
    expect(res.body.session.id).toBe(fixture.id)
    expect(res.body.session.startedAt).toBe(fixture.startedAt)
    expect(res.body.session.stoppedAt).toBe(fixture.stoppedAt)
    expect(res.body.session.dominantEmotion).toBe('happy')
    expect(res.body.session.results).toHaveLength(1)
    expect(res.body.session.results[0]?.allProbs).toHaveLength(6)
  })

  it('normalizes ISO-8601 timestamps to epoch milliseconds', async () => {
    const fixture = sessionFixture()
    const startedAt = '2026-08-14T03:10:17.123'
    const stoppedAt = '2026-08-14T10:11:17.456+07:00'
    const res = await api<{ session: SessionPayload }>('PUT', `/api/v1/sessions/${fixture.id}`, {
      body: { ...fixture, startedAt, stoppedAt },
    })

    expect(res.status).toBe(200)
    expect(res.body.session.startedAt).toBe(Date.parse(startedAt))
    expect(res.body.session.stoppedAt).toBe(Date.parse(stoppedAt))
    expect(typeof res.body.session.startedAt).toBe('number')
    expect(typeof res.body.session.stoppedAt).toBe('number')
  })

  it('is idempotent — the same id twice yields one row, not two', async () => {
    const fixture = sessionFixture()
    await api('PUT', `/api/v1/sessions/${fixture.id}`, { body: fixture })
    await api('PUT', `/api/v1/sessions/${fixture.id}`, { body: fixture })

    const list = await api<{ items: SessionPayload[] }>('GET', '/api/v1/sessions?limit=200')
    const matching = list.body.items.filter(item => item.id === fixture.id)
    expect(matching).toHaveLength(1)
  })

  it('replaces the result set rather than appending on re-PUT', async () => {
    const fixture = sessionFixture()
    await api('PUT', `/api/v1/sessions/${fixture.id}`, { body: fixture })
    await api('PUT', `/api/v1/sessions/${fixture.id}`, {
      body: {
        ...fixture,
        results: [
          ...fixture.results,
          {
            id: `${fixture.id}_r1`,
            sessionId: fixture.id,
            startSec: 3,
            endSec: 6,
            label: 'sad',
            confidence: 0.6,
            allProbs: [0.1, 0.6, 0.1, 0.1, 0.05, 0.05],
          },
        ],
      },
    })
    const res = await api<{ session: SessionPayload }>('GET', `/api/v1/sessions/${fixture.id}`)
    expect(res.body.session.results).toHaveLength(2)
  })

  it('rejects a body id that disagrees with the path id', async () => {
    const fixture = sessionFixture()
    const res = await api<ErrorBody>('PUT', '/api/v1/sessions/some-other-id', { body: fixture })
    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('VALIDATION_ERROR')
  })

  it('rejects a detection result whose sessionId disagrees with the parent session', async () => {
    const fixture = sessionFixture()
    const res = await api<ErrorBody>('PUT', `/api/v1/sessions/${fixture.id}`, {
      body: {
        ...fixture,
        results: [{ ...fixture.results[0], sessionId: 'different-session' }],
      },
    })

    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('VALIDATION_ERROR')

    const after = await api<ErrorBody>('GET', `/api/v1/sessions/${fixture.id}`)
    expect(after.status).toBe(404)
  })

  it('rejects unknown emotions in every PUT emotion field', async () => {
    const fixture = sessionFixture()
    const invalidPayloads = [
      { ...fixture, dominantEmotion: 'joy' },
      { ...fixture, correctedEmotion: 'joy' },
      { ...fixture, selfReportEmotion: 'joy' },
      { ...fixture, results: [{ ...fixture.results[0], label: 'joy' }] },
    ]

    for (const body of invalidPayloads) {
      const res = await api<ErrorBody>('PUT', `/api/v1/sessions/${fixture.id}`, { body })
      expect(res.status).toBe(400)
      expect(res.body.error.code).toBe('VALIDATION_ERROR')
    }
  })

  it('rejects an allProbs array that is not length 6', async () => {
    const fixture = sessionFixture()
    const broken = {
      ...fixture,
      results: [{ ...fixture.results[0], allProbs: [0.5, 0.5] }],
    }
    const res = await api<ErrorBody>('PUT', `/api/v1/sessions/${fixture.id}`, { body: broken })
    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('VALIDATION_ERROR')
  })

  it('rejects an unknown sourceType', async () => {
    const fixture = sessionFixture()
    const res = await api<ErrorBody>('PUT', `/api/v1/sessions/${fixture.id}`, {
      body: { ...fixture, sourceType: 'telepathy' },
    })
    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('VALIDATION_ERROR')
  })

  it('stores audioFilePath verbatim without trying to resolve it', async () => {
    const opaque = '/data/user/0/com.example/cache/rec_1234.m4a'
    const fixture = sessionFixture({ audioFilePath: opaque })
    await api('PUT', `/api/v1/sessions/${fixture.id}`, { body: fixture })
    const res = await api<{ session: SessionPayload }>('GET', `/api/v1/sessions/${fixture.id}`)
    expect(res.body.session.audioFilePath).toBe(opaque)
  })
})

describe('PATCH /api/v1/sessions/:id', () => {
  it('sets correctedEmotion to a different label than dominantEmotion', async () => {
    const fixture = sessionFixture({ dominantEmotion: 'happy' })
    await api('PUT', `/api/v1/sessions/${fixture.id}`, { body: fixture })
    const res = await api<{ session: SessionPayload }>('PATCH', `/api/v1/sessions/${fixture.id}`, {
      body: { correctedEmotion: 'sad' },
    })
    expect(res.status).toBe(200)
    expect(res.body.session.dominantEmotion).toBe('happy')
    expect(res.body.session.correctedEmotion).toBe('sad')
  })

  it('clears the note with an explicit null', async () => {
    const fixture = sessionFixture({ note: 'a note worth clearing' })
    await api('PUT', `/api/v1/sessions/${fixture.id}`, { body: fixture })
    const res = await api<{ session: SessionPayload }>('PATCH', `/api/v1/sessions/${fixture.id}`, {
      body: { note: null },
    })
    expect(res.body.session.note).toBeNull()
  })

  it('treats an empty-string note as a clear, matching the local repo', async () => {
    const fixture = sessionFixture({ note: 'another note' })
    await api('PUT', `/api/v1/sessions/${fixture.id}`, { body: fixture })
    const res = await api<{ session: SessionPayload }>('PATCH', `/api/v1/sessions/${fixture.id}`, {
      body: { note: '   ' },
    })
    expect(res.body.session.note).toBeNull()
  })

  it('leaves the note untouched when the key is absent', async () => {
    const fixture = sessionFixture({ note: 'keep me' })
    await api('PUT', `/api/v1/sessions/${fixture.id}`, { body: fixture })
    const res = await api<{ session: SessionPayload }>('PATCH', `/api/v1/sessions/${fixture.id}`, {
      body: { selfReportEmotion: 'neutral' },
    })
    expect(res.body.session.note).toBe('keep me')
    expect(res.body.session.selfReportEmotion).toBe('neutral')
  })

  it('rejects unknown corrected and self-report emotions', async () => {
    const fixture = sessionFixture()
    await api('PUT', `/api/v1/sessions/${fixture.id}`, { body: fixture })

    for (const body of [{ correctedEmotion: 'joy' }, { selfReportEmotion: 'joy' }]) {
      const res = await api<ErrorBody>('PATCH', `/api/v1/sessions/${fixture.id}`, { body })
      expect(res.status).toBe(400)
      expect(res.body.error.code).toBe('VALIDATION_ERROR')
    }
  })

  it('404s for a session that does not exist', async () => {
    const res = await api<ErrorBody>('PATCH', '/api/v1/sessions/nope_not_here', {
      body: { note: 'x' },
    })
    expect(res.status).toBe(404)
    expect(res.body.error.code).toBe('NOT_FOUND')
  })
})

describe('DELETE /api/v1/sessions/:id', () => {
  it('removes the session and cascades its results', async () => {
    const fixture = sessionFixture()
    await api('PUT', `/api/v1/sessions/${fixture.id}`, { body: fixture })

    const del = await api('DELETE', `/api/v1/sessions/${fixture.id}`)
    expect(del.status).toBe(204)

    const after = await api<ErrorBody>('GET', `/api/v1/sessions/${fixture.id}`)
    expect(after.status).toBe(404)

    // The child results must be gone too, not orphaned.
    const { getRawSqlite } = await import('../src/db/client.js')
    const raw = getRawSqlite()
    if (raw) {
      const row = raw
        .prepare<[string], { c: number }>(
          'SELECT COUNT(*) AS c FROM detection_results WHERE session_id = ?'
        )
        .get(fixture.id)
      expect(row?.c).toBe(0)
    }
  })
})

describe('GET /api/v1/sessions — filtering and route ordering', () => {
  it('does not treat the literal "calendar" segment as an :id', async () => {
    const res = await api<{ year: number; month: number; days: Record<string, string> }>(
      'GET',
      '/api/v1/sessions/calendar?year=2026&month=8'
    )
    expect(res.status).toBe(200)
    expect(res.body.year).toBe(2026)
    expect(res.body.month).toBe(8)
    expect(typeof res.body.days).toBe('object')
  })

  it('honours the limit parameter', async () => {
    for (let i = 0; i < 3; i += 1) {
      const fixture = sessionFixture()
      await api('PUT', `/api/v1/sessions/${fixture.id}`, { body: fixture })
    }
    const res = await api<{ items: SessionPayload[] }>('GET', '/api/v1/sessions?limit=2')
    expect(res.body.items.length).toBeLessThanOrEqual(2)
  })

  it('rejects a malformed `on` date', async () => {
    const res = await api<ErrorBody>('GET', '/api/v1/sessions?on=08-2026')
    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('VALIDATION_ERROR')
  })
})

describe('GET /api/v1/stats/*', () => {
  it('returns home stats with a weekly check-in array of exactly 7 days', async () => {
    const res = await api<{
      stats: {
        currentMood: string
        totalRecordings: number
        streakDays: number
        weeklyCheckins: Array<{ date: number; isCheckedIn: boolean }>
        hasDetection: boolean
      }
    }>('GET', '/api/v1/stats/home')
    expect(res.status).toBe(200)
    expect(res.body.stats.weeklyCheckins).toHaveLength(7)
    expect(res.body.stats.hasDetection).toBe(true)
    expect(res.body.stats.totalRecordings).toBeGreaterThan(0)
  })

  it('uses displayEmotion (correctedEmotion wins) for the weekly counts', async () => {
    // A dedicated user keeps this assertion independent of other tests' data.
    const reg = await api<{ user: { id: string }; accessToken: string }>(
      'POST',
      '/api/v1/auth/register',
      {
        token: null,
        body: {
          fullName: 'Stats User',
          email: 'api.stats@example.com',
          password: 'stats-password-1',
        },
      }
    )
    const token = reg.body.accessToken
    const statsUserId = reg.body.user.id

    const id = `sess_stats_${Date.now()}`
    const payload = {
      ...sessionFixture({ id }),
      userId: statsUserId,
      dominantEmotion: 'happy',
      correctedEmotion: 'anger',
      results: [
        {
          id: `${id}_r0`,
          sessionId: id,
          startSec: 0,
          endSec: 3,
          label: 'happy',
          confidence: 0.9,
          allProbs: [0.9, 0.02, 0.02, 0.02, 0.02, 0.02],
        },
      ],
    }
    await api('PUT', `/api/v1/sessions/${id}`, { body: payload, token })

    const weekly = await api<{ counts: Record<string, number> }>('GET', '/api/v1/stats/weekly', {
      token,
    })
    // The correction must win: counted as anger, not happy.
    expect(weekly.body.counts['anger']).toBe(1)
    expect(weekly.body.counts['happy']).toBe(0)
  })

  it('returns the requested number of series points', async () => {
    const res = await api<{ points: Array<{ date: number; counts: Record<string, number> }> }>(
      'GET',
      '/api/v1/stats/series?days=5'
    )
    expect(res.status).toBe(200)
    expect(res.body.points).toHaveLength(5)
    // All six emotion keys present on every bucket.
    for (const point of res.body.points) {
      expect(Object.keys(point.counts).sort()).toEqual(
        ['anger', 'disgust', 'fearful', 'happy', 'neutral', 'sad'].sort()
      )
    }
  })

  it('shifts day buckets by tzOffsetMinutes', async () => {
    const utc = await api<{ points: Array<{ date: number }> }>(
      'GET',
      '/api/v1/stats/series?days=2&tzOffsetMinutes=0'
    )
    const jakarta = await api<{ points: Array<{ date: number }> }>(
      'GET',
      // UTC+7 reports -420 from Date#getTimezoneOffset
      '/api/v1/stats/series?days=2&tzOffsetMinutes=-420'
    )
    expect(utc.status).toBe(200)
    expect(jakarta.status).toBe(200)
    // The bucket boundaries must differ by 7 hours.
    const utcStart = utc.body.points[0]?.date ?? 0
    const jakartaStart = jakarta.body.points[0]?.date ?? 0
    expect(Math.abs(utcStart - jakartaStart)).toBe(7 * 60 * 60 * 1000)
  })

  it('rejects an out-of-range timezone offset', async () => {
    const res = await api<ErrorBody>('GET', '/api/v1/stats/series?tzOffsetMinutes=9999')
    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('VALIDATION_ERROR')
  })
})

describe('daily moods routes', () => {
  it('creates and updates one user-scoped mood while preserving createdAt', async () => {
    const date = '2026-08-14'
    const created = await api<{ mood: DailyMoodPayload }>('PUT', `/api/v1/daily-moods/${date}`, {
      body: { emotion: 'happy' },
    })
    const updated = await api<{ mood: DailyMoodPayload }>('PUT', `/api/v1/daily-moods/${date}`, {
      body: { emotion: 'sad' },
    })

    expect(created.status).toBe(200)
    expect(created.body.mood).toMatchObject({ userId, date, emotion: 'happy' })
    expect(updated.status).toBe(200)
    expect(updated.body.mood).toMatchObject({ userId, date, emotion: 'sad' })
    expect(updated.body.mood.createdAt).toBe(created.body.mood.createdAt)
    expect(updated.body.mood.updatedAt).toBeGreaterThanOrEqual(created.body.mood.updatedAt)

    const reg = await api<{ user: { id: string }; accessToken: string }>(
      'POST',
      '/api/v1/auth/register',
      {
        token: null,
        body: {
          fullName: 'Mood Scope User',
          email: 'api.mood.scope@example.com',
          password: 'mood-scope-password-1',
        },
      }
    )
    const scoped = await api<{ mood: DailyMoodPayload }>('PUT', `/api/v1/daily-moods/${date}`, {
      token: reg.body.accessToken,
      body: { emotion: 'anger' },
    })
    expect(scoped.body.mood.userId).toBe(reg.body.user.id)
    expect(scoped.body.mood.emotion).toBe('anger')

    const { getRawSqlite } = await import('../src/db/client.js')
    const raw = getRawSqlite()
    if (raw) {
      const row = raw
        .prepare<[string], { c: number }>('SELECT COUNT(*) AS c FROM daily_moods WHERE date = ?')
        .get(date)
      expect(row?.c).toBe(2)
    }
  })

  it('rejects malformed, impossible, and unknown mood values', async () => {
    for (const date of ['14-08-2026', '2026-02-30']) {
      const res = await api<ErrorBody>('PUT', `/api/v1/daily-moods/${date}`, {
        body: { emotion: 'happy' },
      })
      expect(res.status).toBe(400)
      expect(res.body.error.code).toBe('VALIDATION_ERROR')
    }

    const emotion = await api<ErrorBody>('PUT', '/api/v1/daily-moods/2026-08-15', {
      body: { emotion: 'joy' },
    })
    expect(emotion.status).toBe(400)
    expect(emotion.body.error.code).toBe('VALIDATION_ERROR')
  })
})

describe('users routes', () => {
  it('GET /users/me returns the caller profile', async () => {
    const res = await api<{ user: { id: string; email: string } }>('GET', '/api/v1/users/me')
    expect(res.status).toBe(200)
    expect(res.body.user.id).toBe(userId)
    expect(res.body.user.email).toBe('api.fixture@example.com')
  })

  it('PUT /users/me applies a partial update and leaves other fields alone', async () => {
    const res = await api<{ user: { fullName: string; email: string; phone: string | null } }>(
      'PUT',
      '/api/v1/users/me',
      { body: { fullName: 'Renamed Fixture' } }
    )
    expect(res.status).toBe(200)
    expect(res.body.user.fullName).toBe('Renamed Fixture')
    expect(res.body.user.email).toBe('api.fixture@example.com')
  })

  it('PUT /users/me/sync replaces profile and assessment state without adding score logs', async () => {
    const reg = await api<{ user: { id: string }; accessToken: string }>(
      'POST',
      '/api/v1/auth/register',
      {
        token: null,
        body: {
          fullName: 'Sync User',
          email: 'api.user.sync@example.com',
          password: 'user-sync-password-1',
        },
      }
    )
    const token = reg.body.accessToken
    const syncUserId = reg.body.user.id
    const body = {
      fullName: 'Synced User',
      phone: null,
      dateOfBirth: '1994-05-06',
      oceanScores: { O: 4.2, C: 3.1, E: 2.9, A: 4.4, N: 1.8 },
      oceanCompletedAt: '2026-08-14T10:11:17.456+07:00',
      psychScore: 37,
      psychClass: 'rentan',
    }

    const first = await api<{
      user: {
        fullName: string
        dateOfBirth: number | null
        oceanCompletedAt: number | null
        psychScore: number | null
        psychClass: string | null
      }
    }>('PUT', '/api/v1/users/me/sync', { token, body })
    const second = await api('PUT', '/api/v1/users/me/sync', { token, body })

    expect(first.status).toBe(200)
    expect(second.status).toBe(200)
    expect(first.body.user).toMatchObject({
      fullName: 'Synced User',
      dateOfBirth: Date.parse(body.dateOfBirth),
      oceanCompletedAt: Date.parse(body.oceanCompletedAt),
      psychScore: 37,
      psychClass: 'rentan',
    })

    const { getRawSqlite } = await import('../src/db/client.js')
    const raw = getRawSqlite()
    if (raw) {
      const row = raw
        .prepare<[string], { c: number }>(
          'SELECT COUNT(*) AS c FROM mental_score_log WHERE user_id = ?'
        )
        .get(syncUserId)
      expect(row?.c).toBe(0)
    }
  })

  it('PUT /users/me/sync enforces paired nullable assessment fields', async () => {
    const base = {
      fullName: 'Pair Validation',
      phone: null,
      dateOfBirth: null,
      oceanScores: null,
      oceanCompletedAt: null,
      psychScore: null,
      psychClass: null,
    }
    for (const body of [
      { ...base, oceanCompletedAt: Date.now() },
      { ...base, psychScore: 10 },
    ]) {
      const res = await api<ErrorBody>('PUT', '/api/v1/users/me/sync', { body })
      expect(res.status).toBe(400)
      expect(res.body.error.code).toBe('VALIDATION_ERROR')
    }
  })

  it('PUT /users/me/assessment stores scores and appends a mental_score_log row', async () => {
    const res = await api<{
      user: { psychScore: number | null; psychClass: string | null; oceanScores: unknown }
    }>('PUT', '/api/v1/users/me/assessment', {
      body: {
        oceanScores: { O: 3.4, C: 2.8, E: 4.1, A: 3.9, N: 2.2 },
        oceanCompletedAt: Date.now(),
        psychScore: 42,
        psychClass: 'Rentan',
      },
    })
    expect(res.status).toBe(200)
    expect(res.body.user.psychScore).toBe(42)
    expect(res.body.user.psychClass).toBe('Rentan')

    const { getRawSqlite } = await import('../src/db/client.js')
    const raw = getRawSqlite()
    if (raw) {
      const row = raw
        .prepare<[string], { c: number }>(
          "SELECT COUNT(*) AS c FROM mental_score_log WHERE user_id = ? AND reason = 'assessment'"
        )
        .get(userId)
      // The local repo writes exactly one row per completed assessment.
      expect(row?.c).toBe(1)
    }
  })

  it('POST /users/me/password rejects a wrong old password', async () => {
    const res = await api<ErrorBody>('POST', '/api/v1/users/me/password', {
      body: { oldPassword: 'definitely-wrong', newPassword: 'a-brand-new-password' },
    })
    expect(res.status).toBe(401)
    expect(res.body.error.code).toBe('AUTH_INVALID_CREDENTIALS')
  })

  it('POST /users/me/reset clears sessions and nulls the assessment', async () => {
    const reg = await api<{ user: { id: string }; accessToken: string }>(
      'POST',
      '/api/v1/auth/register',
      {
        token: null,
        body: {
          fullName: 'Reset User',
          email: 'api.reset@example.com',
          password: 'reset-password-1',
        },
      }
    )
    const token = reg.body.accessToken
    const resetUserId = reg.body.user.id

    const id = `sess_reset_${Date.now()}`
    await api('PUT', `/api/v1/sessions/${id}`, {
      body: { ...sessionFixture({ id }), userId: resetUserId },
      token,
    })
    await api('PUT', '/api/v1/daily-moods/2026-08-16', {
      token,
      body: { emotion: 'fearful' },
    })
    await api('PUT', '/api/v1/users/me/assessment', {
      token,
      body: {
        oceanScores: { O: 3, C: 3, E: 3, A: 3, N: 3 },
        oceanCompletedAt: Date.now(),
        psychScore: 20,
        psychClass: 'Cukup Sehat',
      },
    })

    const reset = await api('POST', '/api/v1/users/me/reset', { token })
    expect(reset.status).toBe(204)

    const after = await api<{
      user: { psychScore: number | null; psychClass: string | null; oceanScores: unknown }
    }>('GET', '/api/v1/users/me', { token })
    expect(after.body.user.psychScore).toBeNull()
    expect(after.body.user.psychClass).toBeNull()
    expect(after.body.user.oceanScores).toBeNull()

    const sessions = await api<{ items: SessionPayload[] }>('GET', '/api/v1/sessions', { token })
    expect(sessions.body.items).toHaveLength(0)

    const { getRawSqlite } = await import('../src/db/client.js')
    const raw = getRawSqlite()
    if (raw) {
      const row = raw
        .prepare<[string], { c: number }>('SELECT COUNT(*) AS c FROM daily_moods WHERE user_id = ?')
        .get(resetUserId)
      expect(row?.c).toBe(0)
    }
  })

  it('DELETE /users/me removes the account and cascades its sessions', async () => {
    const reg = await api<{ user: { id: string }; accessToken: string }>(
      'POST',
      '/api/v1/auth/register',
      {
        token: null,
        body: {
          fullName: 'Doomed User',
          email: 'api.doomed@example.com',
          password: 'doomed-password-1',
        },
      }
    )
    const token = reg.body.accessToken
    const doomedId = reg.body.user.id
    const id = `sess_doomed_${Date.now()}`
    await api('PUT', `/api/v1/sessions/${id}`, {
      body: { ...sessionFixture({ id }), userId: doomedId },
      token,
    })

    const del = await api('DELETE', '/api/v1/users/me', { token })
    expect(del.status).toBe(204)

    const { getRawSqlite } = await import('../src/db/client.js')
    const raw = getRawSqlite()
    if (raw) {
      const sessionRow = raw
        .prepare<[string], { c: number }>(
          'SELECT COUNT(*) AS c FROM detection_sessions WHERE user_id = ?'
        )
        .get(doomedId)
      expect(sessionRow?.c).toBe(0)
    }
  })
})

describe('GET /api/v1/master/* — public reference data', () => {
  it('serves the OCEAN question bank without authentication', async () => {
    const res = await api<{
      questions: Array<{ id: number; trait: string; keyed: string; statement_en: string }>
    }>('GET', '/api/v1/master/ocean', { token: null })
    expect(res.status).toBe(200)
    expect(res.body.questions.length).toBeGreaterThan(0)
    // `keyed` must round-trip as '+'/'-' so OceanQuestion.fromJson is unchanged.
    for (const question of res.body.questions) {
      expect(['+', '-']).toContain(question.keyed)
    }
  })

  it('serves the psych assessment with options and scoring classes', async () => {
    const res = await api<{
      womens_mental_health_assessment: {
        questions: Array<{ id: number; options: unknown[] }>
        scoring_system: { total_max_score: number; classes: unknown[] }
      }
    }>('GET', '/api/v1/master/psych', { token: null })
    expect(res.status).toBe(200)
    const assessment = res.body.womens_mental_health_assessment
    expect(assessment.questions.length).toBeGreaterThan(0)
    expect(assessment.questions[0]?.options.length).toBeGreaterThan(0)
    expect(assessment.scoring_system.classes.length).toBeGreaterThan(0)
    expect(assessment.scoring_system.total_max_score).toBeGreaterThan(0)
  })
})

describe('GET /api/v1/sync', () => {
  it('returns the caller, their sessions, moods, and a server clock', async () => {
    const date = '2026-08-17'
    await api('PUT', `/api/v1/daily-moods/${date}`, { body: { emotion: 'neutral' } })
    const before = Date.now()
    const res = await api<{
      serverTime: number
      users: Array<{ id: string }>
      sessions: SessionPayload[]
      dailyMoods: DailyMoodPayload[]
    }>('GET', '/api/v1/sync?since=0')
    expect(res.status).toBe(200)
    expect(res.body.serverTime).toBeGreaterThanOrEqual(before)
    expect(res.body.users).toHaveLength(1)
    expect(res.body.users[0]?.id).toBe(userId)
    expect(Array.isArray(res.body.sessions)).toBe(true)
    expect(res.body.dailyMoods).toContainEqual(
      expect.objectContaining({ userId, date, emotion: 'neutral' })
    )
  })

  it('filters by the `since` cursor', async () => {
    const future = Date.now() + 60_000
    const res = await api<{ sessions: SessionPayload[]; dailyMoods: DailyMoodPayload[] }>(
      'GET',
      `/api/v1/sync?since=${future}`
    )
    expect(res.status).toBe(200)
    expect(res.body.sessions).toHaveLength(0)
    expect(res.body.dailyMoods).toHaveLength(0)
  })
})
