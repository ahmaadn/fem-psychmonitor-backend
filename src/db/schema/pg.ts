/**
 * PostgreSQL Drizzle schema for the fem-psychmonitor API.
 *
 * Must stay structurally equivalent to `sqlite.ts` (same table names, same
 * column names). Route handlers talk to repositories which use a dialect-agnostic
 * surface, so swapping drivers touches exactly one file.
 *
 * Postgres specifics:
 *  - `users.id` is TEXT (client-generated, matching Flutter).
 *  - Email uniqueness is a functional unique index on `lower(email)`.
 *  - Timestamps use `bigint` epoch-ms to match the app's
 *    `millisecondsSinceEpoch` convention; Postgres `timestamptz` is *not* used
 *    so cross-dialect SQL stays identical.
 */

import { sql } from 'drizzle-orm'
import {
  bigint,
  boolean,
  doublePrecision,
  index,
  integer,
  pgTable,
  primaryKey,
  serial,
  text,
  uniqueIndex,
} from 'drizzle-orm/pg-core'

// ── users ───────────────────────────────────────────────────────────────
export const users = pgTable(
  'users',
  {
    id: text('id').primaryKey(),
    fullName: text('full_name').notNull(),
    email: text('email').notNull(),
    phone: text('phone'),
    dateOfBirth: bigint('date_of_birth', { mode: 'number' }),
    avatarUrl: text('avatar_url'),
    passwordHash: text('password_hash').notNull(),
    createdAt: bigint('created_at', { mode: 'number' }).notNull(),
    updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
    oceanO: doublePrecision('ocean_o'),
    oceanC: doublePrecision('ocean_c'),
    oceanE: doublePrecision('ocean_e'),
    oceanA: doublePrecision('ocean_a'),
    oceanN: doublePrecision('ocean_n'),
    oceanCompletedAt: bigint('ocean_completed_at', { mode: 'number' }),
    psychScore: integer('psych_score'),
    psychClass: text('psych_class'),
  },
  table => [uniqueIndex('users_lower_email_idx').on(sql`lower(${table.email})`)]
)

// ── refresh_tokens ──────────────────────────────────────────────────────
export const refreshTokens = pgTable(
  'refresh_tokens',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    issuedAt: bigint('issued_at', { mode: 'number' }).notNull(),
    expiresAt: bigint('expires_at', { mode: 'number' }).notNull(),
    revokedAt: bigint('revoked_at', { mode: 'number' }),
  },
  table => [
    index('refresh_tokens_user_idx').on(table.userId),
    index('refresh_tokens_issued_idx').on(table.userId, table.issuedAt),
  ]
)

// ── password_resets ─────────────────────────────────────────────────────
export const passwordResets = pgTable(
  'password_resets',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: bigint('expires_at', { mode: 'number' }).notNull(),
    usedAt: bigint('used_at', { mode: 'number' }),
  },
  table => [index('password_resets_user_idx').on(table.userId)]
)

// ── detection_sessions ──────────────────────────────────────────────────
export const detectionSessions = pgTable(
  'detection_sessions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    startedAt: bigint('started_at', { mode: 'number' }).notNull(),
    stoppedAt: bigint('stopped_at', { mode: 'number' }).notNull(),
    sourceType: text('source_type', { enum: ['live', 'upload'] }).notNull(),
    audioFilePath: text('audio_file_path'),
    dominantEmotion: text('dominant_emotion').notNull(),
    dominantConfidence: doublePrecision('dominant_confidence').notNull(),
    note: text('note'),
    correctedEmotion: text('corrected_emotion'),
    selfReportEmotion: text('self_report_emotion'),
    createdAt: bigint('created_at', { mode: 'number' }).notNull(),
    updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
  },
  table => [index('detection_sessions_user_started_idx').on(table.userId, table.startedAt)]
)

// ── detection_results ───────────────────────────────────────────────────
export const detectionResults = pgTable(
  'detection_results',
  {
    id: text('id').primaryKey(),
    sessionId: text('session_id')
      .notNull()
      .references(() => detectionSessions.id, { onDelete: 'cascade' }),
    startSec: doublePrecision('start_sec').notNull(),
    endSec: doublePrecision('end_sec').notNull(),
    label: text('label').notNull(),
    confidence: doublePrecision('confidence').notNull(),
    /** JSON array of length 6 in EmotionLabelType order. */
    allProbs: text('all_probs').notNull(),
  },
  table => [index('detection_results_session_idx').on(table.sessionId)]
)

// ── daily_moods ─────────────────────────────────────────────────────────
export const dailyMoods = pgTable(
  'daily_moods',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    date: text('date').notNull(),
    emotion: text('emotion').notNull(),
    createdAt: bigint('created_at', { mode: 'number' }).notNull(),
    updatedAt: bigint('updated_at', { mode: 'number' }).notNull(),
  },
  table => [primaryKey({ columns: [table.userId, table.date] })]
)

// ── mental_score_log ────────────────────────────────────────────────────
export const mentalScoreLog = pgTable(
  'mental_score_log',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    atMs: bigint('at_ms', { mode: 'number' }).notNull(),
    score: integer('score').notNull(),
    reason: text('reason').notNull(),
  },
  table => [index('mental_score_log_user_at_idx').on(table.userId, table.atMs)]
)

// ── master / asset-seeded ───────────────────────────────────────────────

export const oceanQuestions = pgTable('ocean_questions', {
  id: integer('id').primaryKey(),
  trait: text('trait').notNull(),
  positiveKeyed: boolean('positive_keyed').notNull(),
  statementEn: text('statement_en').notNull(),
  statementId: text('statement_id').notNull(),
})

export const psychQuestions = pgTable('psych_questions', {
  id: integer('id').primaryKey(),
  code: text('code').notNull(),
  categoryEn: text('category_en').notNull(),
  categoryId: text('category_id').notNull(),
  questionEn: text('question_en').notNull(),
  questionId: text('question_id').notNull(),
})

export const psychOptions = pgTable('psych_options', {
  id: serial('id').primaryKey(),
  questionId: integer('question_id')
    .notNull()
    .references(() => psychQuestions.id, { onDelete: 'cascade' }),
  code: text('code').notNull(),
  answerEn: text('answer_en').notNull(),
  answerId: text('answer_id').notNull(),
  score: integer('score').notNull(),
})

export const psychClasses = pgTable('psych_classes', {
  classLevel: integer('class_level').primaryKey(),
  classNameEn: text('class_name_en').notNull(),
  classNameId: text('class_name_id').notNull(),
  displayRange: text('display_range').notNull(),
  scoreRange: text('score_range').notNull(),
  descriptionEn: text('description_en').notNull(),
  descriptionId: text('description_id').notNull(),
  recommendationEn: text('recommendation_en').notNull(),
  recommendationId: text('recommendation_id').notNull(),
})

export const psychMeta = pgTable('psych_meta', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
})

export const saranOcean = pgTable('saran_ocean', {
  id: integer('id').primaryKey(),
  trait: text('trait').notNull(),
  level: text('level').notNull(),
  emotion: text('emotion').notNull(),
  sortOrder: integer('sort_order').notNull(),
  textId: text('text_id').notNull(),
  textEn: text('text_en').notNull(),
})

export const saranDefaultNeutral = pgTable('saran_default_neutral', {
  id: integer('id').primaryKey(),
  sortOrder: integer('sort_order').notNull(),
  textId: text('text_id').notNull(),
  textEn: text('text_en').notNull(),
})
