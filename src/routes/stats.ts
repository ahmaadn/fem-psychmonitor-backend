/**
 * `/api/v1/stats/*`
 *
 * The plan deliberately mounts these under `/stats/` rather than
 * `/sessions/stats/` so they sit alongside the sessions endpoint in the
 * resource hierarchy without colliding with `/sessions/:id` (which still has
 * to beat `/sessions/calendar`). The router order in `index.ts` is the
 * load-bearing part — Express 5 matches the first registered route whose
 * path resolves.
 *
 * `tzOffsetMinutes` defaults to 0 (UTC) so a missed query param keeps the
 * endpoint deterministic — clients that don't care can omit it.
 */

import { Router } from 'express'
import { z } from 'zod'

import { asyncHandler } from '../config/async-handler.js'
import { parseQuery } from '../config/validate.js'
import { chartSeries, homeStats, weeklyChart } from '../db/repos/stats.js'
import { requireBearer } from '../middleware/auth.js'

const tzQuerySchema = z.object({
  tzOffsetMinutes: z.coerce
    .number()
    .int()
    .min(-14 * 60)
    .max(14 * 60)
    .default(0),
})

const seriesQuerySchema = tzQuerySchema.extend({
  days: z.coerce.number().int().min(1).max(90).default(7),
})

export const statsRouter: Router = Router()

statsRouter.use(requireBearer)

statsRouter.get(
  '/home',
  asyncHandler(async (req, res) => {
    const { tzOffsetMinutes } = parseQuery(req, tzQuerySchema)
    const stats = await homeStats(req.auth?.userId as string, tzOffsetMinutes)
    res.json({ stats })
  })
)

statsRouter.get(
  '/weekly',
  asyncHandler(async (req, res) => {
    const chart = await weeklyChart(req.auth?.userId as string)
    res.json({ counts: chart })
  })
)

statsRouter.get(
  '/series',
  asyncHandler(async (req, res) => {
    const { days, tzOffsetMinutes } = parseQuery(req, seriesQuerySchema)
    const points = await chartSeries(req.auth?.userId as string, days, tzOffsetMinutes)
    res.json({ points })
  })
)
