/**
 * Stats parity with `SqliteDetectionRepository`.
 *
 * The Flutter app computes `currentMood`, `streakDays`, `weeklyCheckins`, and
 * the weekly / series charts from the local SQLite DB. When the user has a
 * server connection, those screens will read the same numbers from here, so
 * online and offline modes must agree.
 *
 * Display rule: `displayEmotion = correctedEmotion ?? dominantEmotion`
 * (`detection_session_model.dart:36`).
 *
 * Bucketing: day boundaries come from the client's local clock. Without a
 * `tzOffsetMinutes` query param, "today" is UTC — that produces a visible
 * mismatch for users not in UTC. The server accepts the offset and shifts
 * its internal `Date.UTC(...)` arithmetic by it. A round-trip with the
 * client always passes the same offset it uses for the local screen.
 *
 * Emotion totals always count the displayed emotion (not the dominant one)
 * to mirror the local path.
 */

import { and, desc, eq, gte, lt, sql } from 'drizzle-orm'

import { getDb, tables } from '../client.js'

interface SessionRow {
  id: string
  userId: string
  startedAt: number
  stoppedAt: number
  dominantEmotion: string
  dominantConfidence: number
  correctedEmotion: string | null
  sourceType: string
}

interface ResultRow {
  sessionId: string
  label: string
  confidence: number
  allProbs: string
}

const MS_PER_DAY = 86_400_000

function displayEmotion(row: Pick<SessionRow, 'correctedEmotion' | 'dominantEmotion'>): string {
  return row.correctedEmotion ?? row.dominantEmotion
}

/**
 * `tzOffsetMinutes` is the client offset from UTC in minutes (matching
 * `Date.now().getTimezoneOffset()`, whose sign is inverted from the ISO
 * offset — JavaScript returns -480 for UTC+8). Convert to a positive-ms
 * shift that we add to UTC midnight to get local midnight.
 */
function tzShiftMs(tzOffsetMinutes: number): number {
  return -tzOffsetMinutes * 60_000
}

function startOfLocalDay(nowMs: number, tzOffsetMinutes: number): number {
  // Convert UTC ms to local ymd, then back to UTC ms at local midnight.
  const shifted = nowMs + tzShiftMs(tzOffsetMinutes)
  const localDate = new Date(shifted)
  const start = Date.UTC(
    localDate.getUTCFullYear(),
    localDate.getUTCMonth(),
    localDate.getUTCDate()
  )
  return start - tzShiftMs(tzOffsetMinutes)
}

function startOfLocalWeek(nowMs: number, tzOffsetMinutes: number): number {
  // ISO week starts on Monday. `Date.getUTCDay()` is 0=Sun..6=Sat.
  const todayLocal = startOfLocalDay(nowMs, tzOffsetMinutes)
  const dow = new Date(todayLocal + tzShiftMs(tzOffsetMinutes)).getUTCDay()
  const daysSinceMonday = (dow + 6) % 7
  return todayLocal - daysSinceMonday * MS_PER_DAY
}

export interface HomeStats {
  currentMood: string
  currentMoodPercentage: number
  moodDescription: string
  totalRecordings: number
  streakDays: number
  weeklyCheckins: Array<{
    date: number
    isCheckedIn: boolean
    dominantEmotion: string | null
  }>
  hasDetection: boolean
}

export async function homeStats(userId: string, tzOffsetMinutes: number): Promise<HomeStats> {
  const db = getDb()
  const nowMs = Date.now()
  const weekStart = startOfLocalWeek(nowMs, tzOffsetMinutes)

  const weeklyCheckins: HomeStats['weeklyCheckins'] = []
  for (let i = 0; i < 7; i += 1) {
    const dayStart = weekStart + i * MS_PER_DAY
    const dayEnd = dayStart + MS_PER_DAY
    const rows = (await db
      .select({
        dominantEmotion: tables.detectionSessions.dominantEmotion,
        correctedEmotion: tables.detectionSessions.correctedEmotion,
      })
      .from(tables.detectionSessions)
      .where(
        and(
          eq(tables.detectionSessions.userId, userId),
          gte(tables.detectionSessions.startedAt, dayStart),
          lt(tables.detectionSessions.startedAt, dayEnd)
        )
      )
      .orderBy(desc(tables.detectionSessions.startedAt))
      .limit(1)) as Array<Pick<SessionRow, 'dominantEmotion' | 'correctedEmotion'>>
    const row = rows[0]
    if (!row) {
      weeklyCheckins.push({ date: dayStart, isCheckedIn: false, dominantEmotion: null })
      continue
    }
    weeklyCheckins.push({
      date: dayStart,
      isCheckedIn: true,
      dominantEmotion: displayEmotion(row),
    })
  }
  const streakDays = weeklyCheckins.filter(c => c.isCheckedIn).length

  // `count(*)` without a cast: `::int` is Postgres-only syntax and a hard
  // syntax error on SQLite. Both dialects can return the value as a string or
  // a number depending on driver, so coerce explicitly.
  const totalRow = (await db
    .select({ c: sql<number>`count(*)` })
    .from(tables.detectionSessions)
    .where(eq(tables.detectionSessions.userId, userId))) as { c: number | string }[]
  const totalRecordings = Number(totalRow[0]?.c ?? 0)

  const recent = (await db
    .select()
    .from(tables.detectionSessions)
    .where(eq(tables.detectionSessions.userId, userId))
    .orderBy(desc(tables.detectionSessions.startedAt))
    .limit(1)) as SessionRow[]

  if (recent.length === 0) {
    return {
      currentMood: 'neutral',
      currentMoodPercentage: 0,
      moodDescription: 'Belum ada deteksi. Mulai rekam suara pertamamu!',
      totalRecordings,
      streakDays,
      weeklyCheckins,
      hasDetection: false,
    }
  }
  const recentSession = recent[0] as SessionRow
  const displayed = displayEmotion(recentSession)

  // Mean confidence for the displayed label across the session's result
  // windows. Mirrors `confidenceForEmotion` in the Flutter model.
  const results = (await db
    .select({
      confidence: tables.detectionResults.confidence,
      label: tables.detectionResults.label,
    })
    .from(tables.detectionResults)
    .where(eq(tables.detectionResults.sessionId, recentSession.id))) as Array<
    Pick<ResultRow, 'confidence' | 'label'>
  >
  let percentage = 0
  const matching = results.filter(r => r.label === displayed)
  if (matching.length > 0) {
    const sum = matching.reduce((acc, r) => acc + r.confidence, 0)
    percentage = Math.round((sum / matching.length) * 100)
  } else {
    percentage = Math.round(recentSession.dominantConfidence * 100)
  }

  return {
    currentMood: displayed,
    currentMoodPercentage: percentage,
    moodDescription: 'Berdasarkan analisis suara terakhir, kondisi emosionalmu terdeteksi.',
    totalRecordings,
    streakDays,
    weeklyCheckins,
    hasDetection: totalRecordings > 0,
  }
}

export async function weeklyChart(userId: string): Promise<Record<string, number>> {
  const db = getDb()
  const cutoff = Date.now() - 7 * MS_PER_DAY
  const rows = (await db
    .select({
      dominantEmotion: tables.detectionSessions.dominantEmotion,
      correctedEmotion: tables.detectionSessions.correctedEmotion,
    })
    .from(tables.detectionSessions)
    .where(
      and(
        eq(tables.detectionSessions.userId, userId),
        gte(tables.detectionSessions.startedAt, cutoff)
      )
    )) as Array<Pick<SessionRow, 'dominantEmotion' | 'correctedEmotion'>>

  const counts: Record<string, number> = {
    happy: 0,
    sad: 0,
    anger: 0,
    fearful: 0,
    disgust: 0,
    neutral: 0,
  }
  for (const row of rows) {
    const emotion = displayEmotion(row)
    counts[emotion] = (counts[emotion] ?? 0) + 1
  }
  return counts
}

export interface SeriesPoint {
  date: number
  counts: Record<string, number>
}

export async function chartSeries(
  userId: string,
  days: number,
  tzOffsetMinutes: number
): Promise<SeriesPoint[]> {
  const db = getDb()
  const nowMs = Date.now()
  const todayStart = startOfLocalDay(nowMs, tzOffsetMinutes)
  const points: SeriesPoint[] = []

  for (let i = days - 1; i >= 0; i -= 1) {
    const dayStart = todayStart - i * MS_PER_DAY
    const dayEnd = dayStart + MS_PER_DAY
    const rows = (await db
      .select({
        dominantEmotion: tables.detectionSessions.dominantEmotion,
        correctedEmotion: tables.detectionSessions.correctedEmotion,
      })
      .from(tables.detectionSessions)
      .where(
        and(
          eq(tables.detectionSessions.userId, userId),
          gte(tables.detectionSessions.startedAt, dayStart),
          lt(tables.detectionSessions.startedAt, dayEnd)
        )
      )) as Array<Pick<SessionRow, 'dominantEmotion' | 'correctedEmotion'>>

    const counts: Record<string, number> = {
      happy: 0,
      sad: 0,
      anger: 0,
      fearful: 0,
      disgust: 0,
      neutral: 0,
    }
    for (const row of rows) {
      const emotion = displayEmotion(row)
      counts[emotion] = (counts[emotion] ?? 0) + 1
    }
    points.push({ date: dayStart, counts })
  }
  return points
}
