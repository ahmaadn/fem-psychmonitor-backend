/**
 * Idempotent master-table seeder.
 *
 * Source JSON files are copied into `src/db/seed/` at build/clone time — the
 * server is a submodule and can't reach `../assets/`. When the asset files
 * change, the copies must be re-synchronised.
 *
 * Behaviour:
 *  - Each master table is checked for emptiness before being loaded. Re-runs
 *    on the same database do nothing.
 *  - Inserts go through the dialect-agnostic Drizzle surface so the same
 *    seeder works for SQLite and Postgres.
 *  - Postgres in-process seeding is intentionally a no-op for now: it should
 *    move to a `pnpm db:seed` CLI step in deploy. The seed-runner logic is
 *    here to keep the contract identical for callers regardless of driver.
 */

import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { sql } from 'drizzle-orm'
import { logger } from '../config/logger.js'
import { getDb, getDriver, getRawSqlite, tables } from './client.js'

const SEED_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'seed')

interface OceanSeedQuestion {
  id: number
  trait: string
  keyed: string
  statement_en: string
  statement_id: string
}

interface PsychSeedQuestion {
  id: number
  code: string
  category: { id: string; en: string }
  question: { id: string; en: string }
  options: Array<{
    code: string
    score: number
    answer: { id: string; en: string }
  }>
}

interface PsychSeed {
  womens_mental_health_assessment: {
    questions: PsychSeedQuestion[]
    scoring_system: {
      total_max_score: number
      display_max_score: number
      calculation: string
      classes: Array<{
        class_level: number
        class_name: { id: string; en: string }
        display_range: string
        score_range: string
        description: { id: string; en: string }
        recommendation: { id: string; en: string }
      }>
    }
  }
}

interface SaranSeed {
  recommendations: Array<{
    id: number
    trait: string
    level: string
    emotion: string
    order: number
    text_id: string
    text_en: string
  }>
  default_neutral?: Array<{ order?: number; text_id: string; text_en: string }>
}

type MasterTable = 'ocean_questions' | 'psych_questions' | 'saran_ocean'

async function rowCount(table: MasterTable): Promise<number> {
  // Better-sqlite3 exposes a direct, fast count. Postgres goes through
  // Drizzle's typed SQL helper.
  const raw = getRawSqlite()
  if (raw) {
    const row = raw.prepare<[], { c: number }>(`SELECT COUNT(*) AS c FROM ${table}`).get()
    return row?.c ?? 0
  }
  const result = await getDb().get<{ c: number | string }>(
    sql.raw(`SELECT COUNT(*) AS c FROM ${table}`)
  )
  return Number(result?.c ?? 0)
}

async function seedOceanIfEmpty(): Promise<boolean> {
  if ((await rowCount('ocean_questions')) > 0) return false
  const raw = JSON.parse(await readFile(path.join(SEED_DIR, 'ocean.json'), 'utf8')) as {
    questions: OceanSeedQuestion[]
  }
  const rows = raw.questions.map(q => ({
    id: q.id,
    trait: q.trait,
    positiveKeyed: q.keyed === '+',
    statementEn: q.statement_en,
    statementId: q.statement_id,
  }))
  await getDb().insert(tables.oceanQuestions).values(rows)
  return true
}

async function seedPsychIfEmpty(): Promise<boolean> {
  if ((await rowCount('psych_questions')) > 0) return false
  const raw = JSON.parse(
    await readFile(path.join(SEED_DIR, 'psych_localized.json'), 'utf8')
  ) as PsychSeed
  const assessment = raw.womens_mental_health_assessment

  await getDb()
    .insert(tables.psychQuestions)
    .values(
      assessment.questions.map(q => ({
        id: q.id,
        code: q.code,
        categoryEn: q.category.en,
        categoryId: q.category.id,
        questionEn: q.question.en,
        questionId: q.question.id,
      }))
    )

  const optionRows = assessment.questions.flatMap(q =>
    q.options.map(o => ({
      questionId: q.id,
      code: o.code,
      answerEn: o.answer.en,
      answerId: o.answer.id,
      score: o.score,
    }))
  )
  if (optionRows.length > 0) {
    await getDb().insert(tables.psychOptions).values(optionRows)
  }

  await getDb()
    .insert(tables.psychClasses)
    .values(
      assessment.scoring_system.classes.map(c => ({
        classLevel: c.class_level,
        classNameEn: c.class_name.en,
        classNameId: c.class_name.id,
        displayRange: c.display_range,
        scoreRange: c.score_range,
        descriptionEn: c.description.en,
        descriptionId: c.description.id,
        recommendationEn: c.recommendation.en,
        recommendationId: c.recommendation.id,
      }))
    )

  await getDb()
    .insert(tables.psychMeta)
    .values([
      { key: 'total_max_score', value: String(assessment.scoring_system.total_max_score) },
      { key: 'display_max_score', value: String(assessment.scoring_system.display_max_score) },
      { key: 'calculation', value: assessment.scoring_system.calculation },
    ])
  return true
}

async function seedSaranIfEmpty(): Promise<boolean> {
  if ((await rowCount('saran_ocean')) > 0) return false
  const raw = JSON.parse(
    await readFile(path.join(SEED_DIR, 'saran_ocean.json'), 'utf8')
  ) as SaranSeed

  await getDb()
    .insert(tables.saranOcean)
    .values(
      raw.recommendations.map(r => ({
        id: r.id,
        trait: r.trait.toUpperCase(),
        level: r.level,
        emotion: r.emotion.toLowerCase(),
        sortOrder: r.order,
        textId: r.text_id,
        textEn: r.text_en,
      }))
    )

  const defaults = raw.default_neutral ?? []
  if (defaults.length > 0) {
    await getDb()
      .insert(tables.saranDefaultNeutral)
      .values(
        defaults.map((d, index) => ({
          id: index + 1,
          sortOrder: d.order ?? index + 1,
          textId: d.text_id,
          textEn: d.text_en,
        }))
      )
  }
  return true
}

/**
 * Seed master tables when they are empty. Idempotent.
 *
 * Postgres in-process seeding is currently a no-op — a future CLI step
 * (`pnpm db:seed`) is the documented deploy path for the Postgres driver.
 * Surfacing that fact here lets the boot stay fast and lets a follow-up PR
 * own the seed runner without affecting the SQLite happy path.
 */
export async function seedIfEmpty(): Promise<void> {
  if (getDriver() === 'postgres') {
    logger.debug('postgres driver: skipping in-process seed (use `pnpm db:seed` in deploy)')
    return
  }
  const ocean = await seedOceanIfEmpty()
  const psych = await seedPsychIfEmpty()
  const saran = await seedSaranIfEmpty()
  if (ocean || psych || saran) {
    logger.info({ ocean, psych, saran }, 'seeded master tables')
  } else {
    logger.debug('master tables already seeded; skipping')
  }
}
