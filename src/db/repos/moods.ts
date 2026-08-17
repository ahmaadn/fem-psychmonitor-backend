import { and, desc, eq, gte } from 'drizzle-orm'

import { getDb, tables } from '../client.js'

export type Emotion = 'happy' | 'sad' | 'anger' | 'fearful' | 'disgust' | 'neutral'

export interface DailyMoodJson {
  userId: string
  date: string
  emotion: Emotion
  createdAt: number
  updatedAt: number
}

interface DailyMoodRow {
  userId: string
  date: string
  emotion: string
  createdAt: number
  updatedAt: number
}

function mapMood(row: DailyMoodRow): DailyMoodJson {
  return {
    userId: row.userId,
    date: row.date,
    emotion: row.emotion as Emotion,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

export async function upsertDailyMood(
  userId: string,
  date: string,
  emotion: Emotion
): Promise<DailyMoodJson> {
  const now = Date.now()
  await getDb()
    .insert(tables.dailyMoods)
    .values({ userId, date, emotion, createdAt: now, updatedAt: now })
    .onConflictDoUpdate({
      target: [tables.dailyMoods.userId, tables.dailyMoods.date],
      set: { emotion, updatedAt: now },
    })

  const rows = await getDb()
    .select()
    .from(tables.dailyMoods)
    .where(and(eq(tables.dailyMoods.userId, userId), eq(tables.dailyMoods.date, date)))
    .limit(1)
  return mapMood(rows[0] as DailyMoodRow)
}

export async function listDailyMoodsChangedSince(
  userId: string,
  sinceMs: number
): Promise<DailyMoodJson[]> {
  const rows = await getDb()
    .select()
    .from(tables.dailyMoods)
    .where(and(eq(tables.dailyMoods.userId, userId), gte(tables.dailyMoods.updatedAt, sinceMs)))
    .orderBy(desc(tables.dailyMoods.date))
  return rows.map(row => mapMood(row as DailyMoodRow))
}
