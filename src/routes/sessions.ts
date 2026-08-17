/**
 * `/api/v1/sessions/*`
 *
 * Route ordering is load-bearing. Express 5 matches the first registered
 * route whose path resolves; `/sessions/:id` would happily swallow literal
 * `calendar` / `stats` segments as ids. So:
 *
 *   1. GET    /sessions/calendar  (literal segment first)
 *   2. GET    /sessions/stats/home
 *   3. GET    /sessions/stats/weekly
 *   4. GET    /sessions/stats/series
 *   5. POST   /sessions/stats/...  (none currently, but reserved)
 *   6. GET    /sessions?limit=&offset=&days=&on=
 *   7. PUT    /sessions/:id
 *   8. PATCH  /sessions/:id
 *   9. DELETE /sessions/:id
 *
 * `PUT /sessions/:id` is the only writer — the plan made it idempotent
 * (client-supplied id, server never invents one). A retried sync push hits
 * the same row with the same payload and is a no-op.
 */

import { Router } from 'express'
import { z } from 'zod'

import { asyncHandler } from '../config/async-handler.js'
import { AppError } from '../config/errors.js'
import { parseBody, parseParams, parseQuery } from '../config/validate.js'
import {
  deleteSession,
  getSessionById,
  listSessions,
  type PatchSessionInput,
  patchSession,
  type SessionInput,
  type SessionJson,
  upsertSession,
} from '../db/repos/sessions.js'
import { requireBearer } from '../middleware/auth.js'

const emotionSchema = z.enum(['happy', 'sad', 'anger', 'fearful', 'disgust', 'neutral'])

const epochMsSchema = z.union([
  z.number().int().nonnegative(),
  z.iso
    .datetime({ offset: true, local: true })
    .transform(value => Date.parse(value))
    .pipe(z.number().int().nonnegative()),
])

const resultSchema = z.object({
  id: z.string().trim().min(1),
  sessionId: z.string().trim().min(1),
  startSec: z.number(),
  endSec: z.number(),
  label: emotionSchema,
  confidence: z.number(),
  allProbs: z.array(z.number()).length(6),
})

const sessionSchema = z.object({
  id: z.string().trim().min(1),
  userId: z.string().trim().min(1),
  startedAt: epochMsSchema,
  stoppedAt: epochMsSchema,
  sourceType: z.enum(['live', 'upload']),
  audioFilePath: z.string().nullable().optional(),
  dominantEmotion: emotionSchema,
  dominantConfidence: z.number(),
  note: z.string().nullable().optional(),
  correctedEmotion: emotionSchema.nullable().optional(),
  selfReportEmotion: emotionSchema.nullable().optional(),
  results: z.array(resultSchema).default([]),
})

const patchSchema = z.object({
  note: z.string().nullable().optional(),
  correctedEmotion: emotionSchema.nullable().optional(),
  selfReportEmotion: emotionSchema.nullable().optional(),
})

const idParamSchema = z.object({ id: z.string().trim().min(1) })

const historyQuerySchema = z.object({
  limit: z.coerce.number().int().positive().max(200).default(20),
  offset: z.coerce.number().int().nonnegative().default(0),
  days: z.coerce.number().int().positive().optional(),
  on: z.string().trim().optional(),
})

const calendarQuerySchema = z.object({
  year: z.coerce.number().int().min(1970).max(9999),
  month: z.coerce.number().int().min(1).max(12),
})

function parseOnDate(raw: string | undefined): number | undefined {
  if (!raw) return undefined
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw)
  if (!match) throw AppError.validation('`on` must be YYYY-MM-DD')
  const year = Number.parseInt(match[1] as string, 10)
  const month = Number.parseInt(match[2] as string, 10)
  const day = Number.parseInt(match[3] as string, 10)
  return Date.UTC(year, month - 1, day)
}

export const sessionsRouter: Router = Router()

sessionsRouter.use(requireBearer)

sessionsRouter.get(
  '/calendar',
  asyncHandler(async (req, res) => {
    const query = parseQuery(req, calendarQuerySchema)
    const { calendarFor } = await import('../db/repos/sessions.js')
    const map = await calendarFor(req.auth?.userId as string, query.year, query.month)
    res.json({ year: query.year, month: query.month, days: map })
  })
)

sessionsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const query = parseQuery(req, historyQuerySchema)
    const items = await listSessions({
      userId: req.auth?.userId as string,
      limit: query.limit,
      offset: query.offset,
      filterDays: query.days,
      onDate: parseOnDate(query.on),
    })
    res.json({ items })
  })
)

sessionsRouter.put(
  '/:id',
  asyncHandler(async (req, res) => {
    const { id } = parseParams(req, idParamSchema)
    const body = parseBody(req, sessionSchema)
    if (body.id !== id) {
      throw AppError.validation('Body `id` and path `:id` must match')
    }
    if (body.userId !== req.auth?.userId) {
      // Don't let one user overwrite another user's session by id collision.
      throw AppError.auth('Session userId does not match the bearer token')
    }
    if (body.results.some(result => result.sessionId !== id)) {
      throw AppError.validation('Result `sessionId` and path `:id` must match')
    }
    const input: SessionInput = {
      ...body,
      audioFilePath: body.audioFilePath ?? null,
      note: body.note ?? null,
      correctedEmotion: body.correctedEmotion ?? null,
      selfReportEmotion: body.selfReportEmotion ?? null,
    }
    const saved: SessionJson = await upsertSession(input)
    res.json({ session: saved })
  })
)

sessionsRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const { id } = parseParams(req, idParamSchema)
    const session = await getSessionById(id, req.auth?.userId as string)
    if (!session) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Session not found' } })
      return
    }
    res.json({ session })
  })
)

sessionsRouter.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const { id } = parseParams(req, idParamSchema)
    const body = parseBody(req, patchSchema)
    const patch: PatchSessionInput = {
      note: body.note === undefined ? undefined : body.note,
      correctedEmotion: body.correctedEmotion,
      selfReportEmotion: body.selfReportEmotion,
    }
    const updated = await patchSession(id, req.auth?.userId as string, patch)
    res.json({ session: updated })
  })
)

sessionsRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const { id } = parseParams(req, idParamSchema)
    await deleteSession(id, req.auth?.userId as string)
    res.status(204).end()
  })
)
