/**
 * `/api/v1/sync` — pull endpoint for the offline-first client.
 *
 * `GET /sync?since=<epochMs>` returns everything belonging to the caller that
 * changed at or after `since`, plus the server's clock. The client persists
 * `serverTime` as the next cursor rather than using its own `Date.now()`,
 * which keeps a skewed device clock from silently skipping records.
 *
 * Push is *not* a bulk endpoint: `SqliteSyncService._dispatch` drains its
 * queue one entity at a time and maps each to an existing route
 * (`PUT /users/me`, `PUT /sessions/:id`, `DELETE /sessions/:id`). See the
 * dispatch table in the plan, Task 8.
 *
 * Guests never reach here — `is_guest` rows are filtered client-side before
 * dispatch, and the server has no guest concept at all.
 */

import { Router } from 'express'
import { z } from 'zod'

import { asyncHandler } from '../config/async-handler.js'
import { parseQuery } from '../config/validate.js'
import { listDailyMoodsChangedSince } from '../db/repos/moods.js'
import { listChangedSince } from '../db/repos/sessions.js'
import { findUserById } from '../db/repos/users.js'
import { requireBearer } from '../middleware/auth.js'

const syncQuerySchema = z.object({
  since: z.coerce.number().int().nonnegative().default(0),
})

export const syncRouter: Router = Router()

syncRouter.use(requireBearer)

syncRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const { since } = parseQuery(req, syncQuerySchema)
    const userId = req.auth?.userId as string

    // Read the clock once, before querying, so a record written during this
    // request is picked up by the *next* pull rather than being skipped.
    const serverTime = Date.now()

    const [user, sessions, dailyMoods] = await Promise.all([
      findUserById(userId),
      listChangedSince(userId, since),
      listDailyMoodsChangedSince(userId, since),
    ])

    res.json({
      serverTime,
      users: user ? [user] : [],
      sessions,
      dailyMoods,
    })
  })
)
