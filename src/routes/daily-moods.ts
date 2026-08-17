import { Router } from 'express'
import { z } from 'zod'

import { asyncHandler } from '../config/async-handler.js'
import { AppError } from '../config/errors.js'
import { parseBody, parseParams } from '../config/validate.js'
import { type Emotion, upsertDailyMood } from '../db/repos/moods.js'
import { requireBearer } from '../middleware/auth.js'

const dateParamSchema = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) })
const moodSchema = z
  .object({
    emotion: z.enum(['happy', 'sad', 'anger', 'fearful', 'disgust', 'neutral']),
  })
  .strict()

function validateDate(date: string): void {
  const [year, month, day] = date.split('-').map(Number)
  const parsed = new Date(Date.UTC(year as number, (month as number) - 1, day))
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() + 1 !== month ||
    parsed.getUTCDate() !== day
  ) {
    throw AppError.validation('date must be a valid YYYY-MM-DD date')
  }
}

export const dailyMoodsRouter: Router = Router()

dailyMoodsRouter.use(requireBearer)

dailyMoodsRouter.put(
  '/:date',
  asyncHandler(async (req, res) => {
    const { date } = parseParams(req, dateParamSchema)
    validateDate(date)
    const { emotion } = parseBody(req, moodSchema)
    const mood = await upsertDailyMood(req.auth?.userId as string, date, emotion as Emotion)
    res.json({ mood })
  })
)
