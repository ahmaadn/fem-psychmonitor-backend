/**
 * Detection-session repository — dialect-agnostic CRUD over `detection_sessions`
 * and `detection_results`.
 *
 * Behavioural contract (see PLAN.md §4 + §6):
 *  - Sessions are upserted by client-supplied id (`PUT /sessions/:id`). The
 *    server never invents ids, which makes a retried sync push naturally
 *    idempotent.
 *  - `allProbs` is a length-6 JSON array in `EmotionLabelType` order:
 *    happy, sad, anger, fearful, disgust, neutral. AGENTS.md forbids
 *    reordering the enum.
 *  - `displayEmotion` lives client-side (`correctedEmotion ?? dominantEmotion`,
 *    `detection_session_model.dart:36`); the server stores both columns
 *    verbatim and serves them back.
 *  - `note` is nullable; clearing the note is `note: null`. The server
 *    treats both `note: null` and `note: ''` as clear, since the Flutter
 *    SQLite repo does (`sqlite_detection_repository.dart:378-381`).
 *  - `audioFilePath` is opaque to the server — stored verbatim for
 *    round-trip fidelity, never resolved.
 *  - `correctedEmotion` may be set to a different label than `dominantEmotion`;
 *    the server stores it as-is.
 *  - Deleting a session cascades its results (`ON DELETE CASCADE` on the FK).
 */

import { and, asc, desc, eq, gte, inArray, lt } from 'drizzle-orm'

import { AppError } from '../../config/errors.js'
import { getDb, tables } from '../client.js'

export interface SessionInput {
  id: string
  userId: string
  startedAt: number
  stoppedAt: number
  sourceType: 'live' | 'upload'
  audioFilePath: string | null
  dominantEmotion: string
  dominantConfidence: number
  results: Array<{
    id: string
    sessionId: string
    startSec: number
    endSec: number
    label: string
    confidence: number
    allProbs: number[]
  }>
  note: string | null
  correctedEmotion: string | null
  selfReportEmotion: string | null
}

export interface SessionJson {
  id: string
  userId: string
  startedAt: number
  stoppedAt: number
  sourceType: 'live' | 'upload'
  audioFilePath: string | null
  dominantEmotion: string
  dominantConfidence: number
  results: SessionInput['results']
  note: string | null
  correctedEmotion: string | null
  selfReportEmotion: string | null
}

interface SessionRow {
  id: string
  userId: string
  startedAt: number
  stoppedAt: number
  sourceType: string
  audioFilePath: string | null
  dominantEmotion: string
  dominantConfidence: number
  note: string | null
  correctedEmotion: string | null
  selfReportEmotion: string | null
  createdAt: number
  updatedAt: number
}

interface ResultRow {
  id: string
  sessionId: string
  startSec: number
  endSec: number
  label: string
  confidence: number
  allProbs: string
}

function normaliseNote(note: string | null | undefined): string | null {
  if (note === undefined || note === null) return null
  const trimmed = note.trim()
  return trimmed.length === 0 ? null : trimmed
}

async function loadResults(sessionId: string): Promise<SessionInput['results']> {
  const rows = await getDb()
    .select()
    .from(tables.detectionResults)
    .where(eq(tables.detectionResults.sessionId, sessionId))
    .orderBy(asc(tables.detectionResults.startSec))
  return rows.map(row => {
    const r = row as ResultRow
    return {
      id: r.id,
      sessionId: r.sessionId,
      startSec: r.startSec,
      endSec: r.endSec,
      label: r.label,
      confidence: r.confidence,
      allProbs: JSON.parse(r.allProbs) as number[],
    }
  })
}

export async function upsertSession(input: SessionInput): Promise<SessionJson> {
  const db = getDb()
  const note = normaliseNote(input.note)
  const now = Date.now()

  // Idempotent upsert. The row's `created_at` is preserved on conflict; only
  // `updated_at` and the user-supplied payload move forward.
  await db
    .insert(tables.detectionSessions)
    .values({
      id: input.id,
      userId: input.userId,
      startedAt: input.startedAt,
      stoppedAt: input.stoppedAt,
      sourceType: input.sourceType,
      audioFilePath: input.audioFilePath,
      dominantEmotion: input.dominantEmotion,
      dominantConfidence: input.dominantConfidence,
      note,
      correctedEmotion: input.correctedEmotion,
      selfReportEmotion: input.selfReportEmotion,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: tables.detectionSessions.id,
      set: {
        userId: input.userId,
        startedAt: input.startedAt,
        stoppedAt: input.stoppedAt,
        sourceType: input.sourceType,
        audioFilePath: input.audioFilePath,
        dominantEmotion: input.dominantEmotion,
        dominantConfidence: input.dominantConfidence,
        note,
        correctedEmotion: input.correctedEmotion,
        selfReportEmotion: input.selfReportEmotion,
        updatedAt: now,
      },
    })

  // Replace results wholesale. The session owns its results and a PUT is the
  // canonical "this is the full set".
  await db.delete(tables.detectionResults).where(eq(tables.detectionResults.sessionId, input.id))
  if (input.results.length > 0) {
    await db.insert(tables.detectionResults).values(
      input.results.map(r => ({
        id: r.id,
        sessionId: r.sessionId,
        startSec: r.startSec,
        endSec: r.endSec,
        label: r.label,
        confidence: r.confidence,
        allProbs: JSON.stringify(r.allProbs),
      }))
    )
  }

  return getSessionById(input.id, input.userId) as Promise<SessionJson>
}

export async function getSessionById(id: string, userId: string): Promise<SessionJson | null> {
  const rows = await getDb()
    .select()
    .from(tables.detectionSessions)
    .where(and(eq(tables.detectionSessions.id, id), eq(tables.detectionSessions.userId, userId)))
    .limit(1)
  const row = rows[0] as SessionRow | undefined
  if (!row) return null
  const results = await loadResults(row.id)
  return {
    id: row.id,
    userId: row.userId,
    startedAt: row.startedAt,
    stoppedAt: row.stoppedAt,
    sourceType: row.sourceType as 'live' | 'upload',
    audioFilePath: row.audioFilePath,
    dominantEmotion: row.dominantEmotion,
    dominantConfidence: row.dominantConfidence,
    results,
    note: row.note,
    correctedEmotion: row.correctedEmotion,
    selfReportEmotion: row.selfReportEmotion,
  }
}

export interface HistoryFilters {
  userId: string
  limit?: number | undefined
  offset?: number | undefined
  filterDays?: number | undefined
  onDate?: number | undefined // epoch ms at the start of the requested day
}

export async function listSessions(filters: HistoryFilters): Promise<SessionJson[]> {
  const conds = [eq(tables.detectionSessions.userId, filters.userId)]
  if (typeof filters.filterDays === 'number') {
    const cutoff = Date.now() - filters.filterDays * 86_400_000
    conds.push(gte(tables.detectionSessions.startedAt, cutoff))
  }
  if (typeof filters.onDate === 'number') {
    conds.push(gte(tables.detectionSessions.startedAt, filters.onDate))
    conds.push(lt(tables.detectionSessions.startedAt, filters.onDate + 86_400_000))
  }

  const rows = await getDb()
    .select()
    .from(tables.detectionSessions)
    .where(and(...conds))
    .orderBy(desc(tables.detectionSessions.startedAt))
    .limit(filters.limit ?? 20)
    .offset(filters.offset ?? 0)

  if (rows.length === 0) return []
  const ids = rows.map(row => (row as SessionRow).id)
  const allResults = await getDb()
    .select()
    .from(tables.detectionResults)
    .where(inArray(tables.detectionResults.sessionId, ids))
    .orderBy(asc(tables.detectionResults.startSec))

  const bySession = new Map<string, SessionInput['results']>()
  for (const r of allResults) {
    const row = r as ResultRow
    const list = bySession.get(row.sessionId) ?? []
    list.push({
      id: row.id,
      sessionId: row.sessionId,
      startSec: row.startSec,
      endSec: row.endSec,
      label: row.label,
      confidence: row.confidence,
      allProbs: JSON.parse(row.allProbs) as number[],
    })
    bySession.set(row.sessionId, list)
  }

  return rows.map(row => {
    const r = row as SessionRow
    return {
      id: r.id,
      userId: r.userId,
      startedAt: r.startedAt,
      stoppedAt: r.stoppedAt,
      sourceType: r.sourceType as 'live' | 'upload',
      audioFilePath: r.audioFilePath,
      dominantEmotion: r.dominantEmotion,
      dominantConfidence: r.dominantConfidence,
      results: bySession.get(r.id) ?? [],
      note: r.note,
      correctedEmotion: r.correctedEmotion,
      selfReportEmotion: r.selfReportEmotion,
    }
  })
}

/**
 * A `PATCH` payload. `undefined` means "key absent — leave the column alone";
 * `null` means "explicitly clear". Keeping those distinct is why every field
 * is `?: T | null | undefined` rather than just optional.
 */
export interface PatchSessionInput {
  note?: string | null | undefined
  correctedEmotion?: string | null | undefined
  selfReportEmotion?: string | null | undefined
}

export async function patchSession(
  id: string,
  userId: string,
  patch: PatchSessionInput
): Promise<SessionJson> {
  const db = getDb()
  // Read-then-write rather than relying on `.returning()`, whose row shape
  // differs between the better-sqlite3 and node-postgres drivers.
  const existing = await getSessionById(id, userId)
  if (!existing) {
    throw AppError.notFound('Session not found')
  }

  const set: Partial<typeof tables.detectionSessions.$inferInsert> = { updatedAt: Date.now() }
  if (patch.note !== undefined) {
    // Both `null` and `''` mean "clear", matching the local repo
    // (`sqlite_detection_repository.dart:378-381`).
    set.note = normaliseNote(patch.note)
  }
  if (patch.correctedEmotion !== undefined) {
    set.correctedEmotion = patch.correctedEmotion
  }
  if (patch.selfReportEmotion !== undefined) {
    set.selfReportEmotion = patch.selfReportEmotion
  }

  await db
    .update(tables.detectionSessions)
    .set(set)
    .where(and(eq(tables.detectionSessions.id, id), eq(tables.detectionSessions.userId, userId)))

  return getSessionById(id, userId) as Promise<SessionJson>
}

export async function deleteSession(id: string, userId: string): Promise<void> {
  const db = getDb()
  // Scope the delete by userId so one user can never remove another's session.
  // Results disappear via `ON DELETE CASCADE` — SQLite honours it because the
  // connection sets `foreign_keys = ON` (see db/client.ts), and Postgres
  // always does.
  await db
    .delete(tables.detectionSessions)
    .where(and(eq(tables.detectionSessions.id, id), eq(tables.detectionSessions.userId, userId)))
}

export async function calendarFor(
  userId: string,
  year: number,
  month: number
): Promise<Record<string, string>> {
  // `month` is 1-12 in the Flutter API; convert to start of month UTC.
  const monthStart = Date.UTC(year, month - 1, 1)
  const nextMonth = Date.UTC(year, month, 1)
  const rows = await getDb()
    .select({
      startedAt: tables.detectionSessions.startedAt,
      dominantEmotion: tables.detectionSessions.dominantEmotion,
      correctedEmotion: tables.detectionSessions.correctedEmotion,
    })
    .from(tables.detectionSessions)
    .where(
      and(
        eq(tables.detectionSessions.userId, userId),
        gte(tables.detectionSessions.startedAt, monthStart),
        lt(tables.detectionSessions.startedAt, nextMonth)
      )
    )

  const counts = new Map<string, Map<string, number>>()
  for (const row of rows) {
    const emotion = row.correctedEmotion ?? row.dominantEmotion
    const day = new Date(Number(row.startedAt))
    const key = `${day.getUTCFullYear()}-${String(day.getUTCMonth() + 1).padStart(2, '0')}-${String(day.getUTCDate()).padStart(2, '0')}`
    const map = counts.get(key) ?? new Map<string, number>()
    map.set(emotion, (map.get(emotion) ?? 0) + 1)
    counts.set(key, map)
  }

  const out: Record<string, string> = {}
  for (const [key, map] of counts) {
    let best = 'neutral'
    let bestCount = -1
    for (const [emotion, count] of map) {
      if (count > bestCount) {
        best = emotion
        bestCount = count
      }
    }
    out[key] = best
  }
  return out
}

export async function listChangedSince(userId: string, sinceMs: number): Promise<SessionJson[]> {
  const rows = await getDb()
    .select()
    .from(tables.detectionSessions)
    .where(
      and(
        eq(tables.detectionSessions.userId, userId),
        gte(tables.detectionSessions.updatedAt, sinceMs)
      )
    )
    .orderBy(desc(tables.detectionSessions.startedAt))
  if (rows.length === 0) return []
  const ids = rows.map(row => (row as SessionRow).id)
  const allResults = await getDb()
    .select()
    .from(tables.detectionResults)
    .where(inArray(tables.detectionResults.sessionId, ids))
    .orderBy(asc(tables.detectionResults.startSec))

  const bySession = new Map<string, SessionInput['results']>()
  for (const r of allResults) {
    const row = r as ResultRow
    const list = bySession.get(row.sessionId) ?? []
    list.push({
      id: row.id,
      sessionId: row.sessionId,
      startSec: row.startSec,
      endSec: row.endSec,
      label: row.label,
      confidence: row.confidence,
      allProbs: JSON.parse(row.allProbs) as number[],
    })
    bySession.set(row.sessionId, list)
  }

  return rows.map(row => {
    const r = row as SessionRow
    return {
      id: r.id,
      userId: r.userId,
      startedAt: r.startedAt,
      stoppedAt: r.stoppedAt,
      sourceType: r.sourceType as 'live' | 'upload',
      audioFilePath: r.audioFilePath,
      dominantEmotion: r.dominantEmotion,
      dominantConfidence: r.dominantConfidence,
      results: bySession.get(r.id) ?? [],
      note: r.note,
      correctedEmotion: r.correctedEmotion,
      selfReportEmotion: r.selfReportEmotion,
    }
  })
}
