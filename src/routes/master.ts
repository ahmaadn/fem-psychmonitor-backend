/**
 * `/api/v1/master/*` — public, read-only reference data.
 *
 * These are the asset-seeded question banks the app needs to render the
 * assessment. They contain no user data, so they are deliberately unauthenticated:
 * a client should be able to fetch them before registering.
 *
 * Shapes mirror the JSON the Flutter models already parse
 * (`OceanQuestion.fromJson`, `PsychData.fromJson`), so the same `fromJson`
 * works against either the bundled asset or this endpoint.
 */

import { asc } from 'drizzle-orm'
import { Router } from 'express'

import { asyncHandler } from '../config/async-handler.js'
import { getDb, tables } from '../db/client.js'

export const masterRouter: Router = Router()

masterRouter.get(
  '/ocean',
  asyncHandler(async (_req, res) => {
    const rows = await getDb()
      .select()
      .from(tables.oceanQuestions)
      .orderBy(asc(tables.oceanQuestions.id))
    res.json({
      questions: rows.map(row => ({
        id: row.id,
        trait: row.trait,
        // The asset uses '+'/'-'; keep that encoding so `OceanQuestion.fromJson`
        // is unchanged.
        keyed: row.positiveKeyed ? '+' : '-',
        statement_en: row.statementEn,
        statement_id: row.statementId,
      })),
    })
  })
)

masterRouter.get(
  '/psych',
  asyncHandler(async (_req, res) => {
    const db = getDb()
    const [questions, options, classes, meta] = await Promise.all([
      db.select().from(tables.psychQuestions).orderBy(asc(tables.psychQuestions.id)),
      db.select().from(tables.psychOptions).orderBy(asc(tables.psychOptions.id)),
      db.select().from(tables.psychClasses).orderBy(asc(tables.psychClasses.classLevel)),
      db.select().from(tables.psychMeta),
    ])

    const optionsByQuestion = new Map<number, typeof options>()
    for (const option of options) {
      const list = optionsByQuestion.get(option.questionId) ?? []
      list.push(option)
      optionsByQuestion.set(option.questionId, list)
    }

    const metaByKey = new Map(meta.map(row => [row.key, row.value]))

    res.json({
      womens_mental_health_assessment: {
        questions: questions.map(question => ({
          id: question.id,
          code: question.code,
          category: { id: question.categoryId, en: question.categoryEn },
          question: { id: question.questionId, en: question.questionEn },
          options: (optionsByQuestion.get(question.id) ?? []).map(option => ({
            code: option.code,
            score: option.score,
            answer: { id: option.answerId, en: option.answerEn },
          })),
        })),
        scoring_system: {
          total_max_score: Number(metaByKey.get('total_max_score') ?? 0),
          display_max_score: Number(metaByKey.get('display_max_score') ?? 0),
          calculation: metaByKey.get('calculation') ?? '',
          classes: classes.map(row => ({
            class_level: row.classLevel,
            class_name: { id: row.classNameId, en: row.classNameEn },
            display_range: row.displayRange,
            score_range: row.scoreRange,
            description: { id: row.descriptionId, en: row.descriptionEn },
            recommendation: { id: row.recommendationId, en: row.recommendationEn },
          })),
        },
      },
    })
  })
)
