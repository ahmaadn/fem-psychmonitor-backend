/**
 * SQLite Drizzle schema for the fem-psychmonitor API.
 *
 * Logical equivalence with `pg.ts` is required — both dialects expose the same
 * table names and column names so route handlers can stay dialect-agnostic.
 *
 * Conventions
 *  - All ids are TEXT and **client-generated** (refresh tokens, sessions,
 *    password-resets, users). Server never auto-generates primary keys.
 *  - All timestamps are `INTEGER` epoch-ms, matching the app's
 *    `millisecondsSinceEpoch` convention.
 *  - The app already lowercases emails (`UserRow.toRow`); the column therefore
 *    holds a lowercased value and uniqueness is enforced with a plain UNIQUE.
 *  - Booleans are `INTEGER` (0/1) for SQLite (Drizzle `integer({ mode: 'boolean' })`).
 */

import {
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core'

// ── users ───────────────────────────────────────────────────────────────
export const users = sqliteTable(
  'users',
  {
    id: text('id').primaryKey(),
    fullName: text('full_name').notNull(),
    email: text('email').notNull(),
    phone: text('phone'),
    dateOfBirth: integer('date_of_birth'),
    avatarUrl: text('avatar_url'),
    passwordHash: text('password_hash').notNull(),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
    oceanO: real('ocean_o'),
    oceanC: real('ocean_c'),
    oceanE: real('ocean_e'),
    oceanA: real('ocean_a'),
    oceanN: real('ocean_n'),
    oceanCompletedAt: integer('ocean_completed_at'),
    psychScore: integer('psych_score'),
    psychClass: text('psych_class'),
  },
  table => [uniqueIndex('users_email_unique').on(table.email)]
)

// ── refresh_tokens ──────────────────────────────────────────────────────
export const refreshTokens = sqliteTable(
  'refresh_tokens',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** SHA-256 hex of the opaque refresh token (never the raw token). */
    tokenHash: text('token_hash').notNull().unique(),
    issuedAt: integer('issued_at').notNull(),
    expiresAt: integer('expires_at').notNull(),
    revokedAt: integer('revoked_at'),
  },
  table => [
    index('refresh_tokens_user_idx').on(table.userId),
    index('refresh_tokens_issued_idx').on(table.userId, table.issuedAt),
  ]
)

// ── password_resets ─────────────────────────────────────────────────────
export const passwordResets = sqliteTable(
  'password_resets',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: integer('expires_at').notNull(),
    usedAt: integer('used_at'),
  },
  table => [index('password_resets_user_idx').on(table.userId)]
)

// ── detection_sessions ──────────────────────────────────────────────────
export const detectionSessions = sqliteTable(
  'detection_sessions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    startedAt: integer('started_at').notNull(),
    stoppedAt: integer('stopped_at').notNull(),
    sourceType: text('source_type', { enum: ['live', 'upload'] }).notNull(),
    audioFilePath: text('audio_file_path'),
    dominantEmotion: text('dominant_emotion').notNull(),
    dominantConfidence: real('dominant_confidence').notNull(),
    note: text('note'),
    correctedEmotion: text('corrected_emotion'),
    selfReportEmotion: text('self_report_emotion'),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  table => [index('detection_sessions_user_started_idx').on(table.userId, table.startedAt)]
)

// ── detection_results ───────────────────────────────────────────────────
export const detectionResults = sqliteTable(
  'detection_results',
  {
    id: text('id').primaryKey(),
    sessionId: text('session_id')
      .notNull()
      .references(() => detectionSessions.id, { onDelete: 'cascade' }),
    startSec: real('start_sec').notNull(),
    endSec: real('end_sec').notNull(),
    label: text('label').notNull(),
    confidence: real('confidence').notNull(),
    /** JSON array of length 6 in EmotionLabelType order (happy, sad, anger, fearful, disgust, neutral). */
    allProbs: text('all_probs').notNull(),
  },
  table => [index('detection_results_session_idx').on(table.sessionId)]
)

// ── daily_moods ─────────────────────────────────────────────────────────
export const dailyMoods = sqliteTable(
  'daily_moods',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    date: text('date').notNull(),
    emotion: text('emotion').notNull(),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  table => [primaryKey({ columns: [table.userId, table.date] })]
)

// ── mental_score_log ────────────────────────────────────────────────────
export const mentalScoreLog = sqliteTable(
  'mental_score_log',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    atMs: integer('at_ms').notNull(),
    score: integer('score').notNull(),
    reason: text('reason').notNull(),
  },
  table => [index('mental_score_log_user_at_idx').on(table.userId, table.atMs)]
)

// ── master / asset-seeded ───────────────────────────────────────────────
// (read-only at runtime; seeded by db/seed.ts)

export const oceanQuestions = sqliteTable('ocean_questions', {
  id: integer('id').primaryKey(),
  trait: text('trait').notNull(),
  positiveKeyed: integer('positive_keyed', { mode: 'boolean' }).notNull(),
  statementEn: text('statement_en').notNull(),
  statementId: text('statement_id').notNull(),
})

export const psychQuestions = sqliteTable('psych_questions', {
  id: integer('id').primaryKey(),
  code: text('code').notNull(),
  categoryEn: text('category_en').notNull(),
  categoryId: text('category_id').notNull(),
  questionEn: text('question_en').notNull(),
  questionId: text('question_id').notNull(),
})

export const psychOptions = sqliteTable('psych_options', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  questionId: integer('question_id')
    .notNull()
    .references(() => psychQuestions.id, { onDelete: 'cascade' }),
  code: text('code').notNull(),
  answerEn: text('answer_en').notNull(),
  answerId: text('answer_id').notNull(),
  score: integer('score').notNull(),
})

export const psychClasses = sqliteTable('psych_classes', {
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

export const psychMeta = sqliteTable('psych_meta', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
})

export const saranOcean = sqliteTable('saran_ocean', {
  id: integer('id').primaryKey(),
  trait: text('trait').notNull(),
  level: text('level').notNull(),
  emotion: text('emotion').notNull(),
  sortOrder: integer('sort_order').notNull(),
  textId: text('text_id').notNull(),
  textEn: text('text_en').notNull(),
})

export const saranDefaultNeutral = sqliteTable('saran_default_neutral', {
  id: integer('id').primaryKey(),
  sortOrder: integer('sort_order').notNull(),
  textId: text('text_id').notNull(),
  textEn: text('text_en').notNull(),
})
