/**
 * User CRUD + auth-credential mutation. Dialect-agnostic via `tables`/`getDb`.
 *
 * The `users` table is owned by the server-side schema; the app never writes
 * directly to it. All passwords stored here are bcrypt hashes over the
 * plaintext received over TLS — the local-only `sha256(salt+password)` used by
 * the SQLite repo must not be sent across the wire.
 */

import { eq } from 'drizzle-orm'

import { AppError } from '../../config/errors.js'
import { hashPassword, verifyPassword } from '../../services/auth.js'
import { type Db, getDb, runInTransaction, tables } from '../client.js'

export interface UserRowJson {
  id: string
  fullName: string
  email: string
  phone: string | null
  dateOfBirth: number | null
  avatarUrl: string | null
  createdAt: number
  isGuest: false
  oceanScores: { O: number; C: number; E: number; A: number; N: number } | null
  oceanCompletedAt: number | null
  psychScore: number | null
  psychClass: string | null
}

interface DbUser {
  id: string
  fullName: string
  email: string
  phone: string | null
  dateOfBirth: number | null
  avatarUrl: string | null
  passwordHash: string
  createdAt: number
  updatedAt: number
  oceanO: number | null
  oceanC: number | null
  oceanE: number | null
  oceanA: number | null
  oceanN: number | null
  oceanCompletedAt: number | null
  psychScore: number | null
  psychClass: string | null
}

function mapRowToJson(row: DbUser): UserRowJson {
  const ocean =
    row.oceanO !== null &&
    row.oceanC !== null &&
    row.oceanE !== null &&
    row.oceanA !== null &&
    row.oceanN !== null
      ? { O: row.oceanO, C: row.oceanC, E: row.oceanE, A: row.oceanA, N: row.oceanN }
      : null
  return {
    id: row.id,
    fullName: row.fullName,
    email: row.email,
    phone: row.phone,
    dateOfBirth: row.dateOfBirth,
    avatarUrl: row.avatarUrl,
    createdAt: row.createdAt,
    isGuest: false,
    oceanScores: ocean,
    oceanCompletedAt: row.oceanCompletedAt,
    psychScore: row.psychScore,
    psychClass: row.psychClass,
  }
}

export async function findUserById(id: string): Promise<UserRowJson | null> {
  const db = getDb()
  const rows = await db.select().from(tables.users).where(eq(tables.users.id, id)).limit(1)
  const row = rows[0]
  return row ? mapRowToJson(row as DbUser) : null
}

export async function findUserByEmail(
  email: string
): Promise<(UserRowJson & { passwordHash: string }) | null> {
  const db = getDb()
  // App layer always lowercases emails before sending; the column is a unique
  // index on the lowercased value, so we re-lowercase defensively.
  const normalised = email.trim().toLowerCase()
  const rows = await db
    .select()
    .from(tables.users)
    .where(eq(tables.users.email, normalised))
    .limit(1)
  const row = rows[0] as DbUser | undefined
  if (!row) return null
  return { ...mapRowToJson(row), passwordHash: row.passwordHash }
}

export interface CreateUserInput {
  id: string
  fullName: string
  email: string
  passwordHash: string
  phone?: string | null
  dateOfBirth?: number | null
  avatarUrl?: string | null
}

export async function createUser(input: CreateUserInput): Promise<UserRowJson> {
  const db = getDb()
  const normalisedEmail = input.email.trim().toLowerCase()
  const existing = await findUserByEmail(normalisedEmail)
  if (existing) {
    throw AppError.conflict('An account with this email already exists')
  }
  const now = Date.now()
  await db.insert(tables.users).values({
    id: input.id,
    fullName: input.fullName,
    email: normalisedEmail,
    phone: input.phone ?? null,
    dateOfBirth: input.dateOfBirth ?? null,
    avatarUrl: input.avatarUrl ?? null,
    passwordHash: input.passwordHash,
    createdAt: now,
    updatedAt: now,
    oceanO: null,
    oceanC: null,
    oceanE: null,
    oceanA: null,
    oceanN: null,
    oceanCompletedAt: null,
    psychScore: null,
    psychClass: null,
  })
  const created = await findUserById(input.id)
  if (!created) throw AppError.internal('User was not persisted')
  return created
}

export interface UpdateProfileInput {
  fullName?: string | undefined
  phone?: string | null | undefined
  dateOfBirth?: number | null | undefined
}

export async function updateProfile(
  userId: string,
  patch: UpdateProfileInput
): Promise<UserRowJson> {
  const db = getDb()
  const existing = await findUserById(userId)
  if (!existing) throw AppError.notFound('User not found')

  // Typed as a partial of the table's insert shape rather than a loose record,
  // so these stay real property accesses and every key is checked.
  const set: Partial<typeof tables.users.$inferInsert> = { updatedAt: Date.now() }
  if (patch.fullName !== undefined) set.fullName = patch.fullName
  if (patch.phone !== undefined) set.phone = patch.phone
  if (patch.dateOfBirth !== undefined) set.dateOfBirth = patch.dateOfBirth
  await db.update(tables.users).set(set).where(eq(tables.users.id, userId))
  const after = await findUserById(userId)
  if (!after) throw AppError.internal('User vanished during update')
  return after
}

export interface SyncUserInput {
  fullName: string
  phone: string | null
  dateOfBirth: number | null
  oceanScores: { O: number; C: number; E: number; A: number; N: number } | null
  oceanCompletedAt: number | null
  psychScore: number | null
  psychClass: string | null
}

export async function syncUserState(userId: string, input: SyncUserInput): Promise<UserRowJson> {
  const existing = await findUserById(userId)
  if (!existing) throw AppError.notFound('User not found')

  await getDb()
    .update(tables.users)
    .set({
      fullName: input.fullName,
      phone: input.phone,
      dateOfBirth: input.dateOfBirth,
      oceanO: input.oceanScores?.O ?? null,
      oceanC: input.oceanScores?.C ?? null,
      oceanE: input.oceanScores?.E ?? null,
      oceanA: input.oceanScores?.A ?? null,
      oceanN: input.oceanScores?.N ?? null,
      oceanCompletedAt: input.oceanCompletedAt,
      psychScore: input.psychScore,
      psychClass: input.psychClass,
      updatedAt: Date.now(),
    })
    .where(eq(tables.users.id, userId))

  const after = await findUserById(userId)
  if (!after) throw AppError.internal('User vanished during sync')
  return after
}

export async function updateAvatar(userId: string, avatarUrl: string | null): Promise<UserRowJson> {
  const existing = await findUserById(userId)
  if (!existing) throw AppError.notFound('User not found')

  await getDb()
    .update(tables.users)
    .set({ avatarUrl, updatedAt: Date.now() })
    .where(eq(tables.users.id, userId))
  const after = await findUserById(userId)
  if (!after) throw AppError.internal('User vanished during avatar update')
  return after
}

export interface AssessmentInput {
  oceanScores: { O: number; C: number; E: number; A: number; N: number }
  oceanCompletedAt: number
  psychScore: number
  psychClass: string
}

/**
 * Update the user's assessment and append a `mental_score_log` row tagged
 * `reason: 'assessment'`. Mirrors the local SQLite behaviour
 * (`sqlite_auth_repository.dart:257-264`) so the dashboard entry stays
 * consistent across online and offline modes.
 */
export async function updateAssessment(
  userId: string,
  input: AssessmentInput
): Promise<UserRowJson> {
  const db = getDb()
  const existing = await findUserById(userId)
  if (!existing) throw AppError.notFound('User not found')

  const now = Date.now()
  await db
    .update(tables.users)
    .set({
      oceanO: input.oceanScores.O,
      oceanC: input.oceanScores.C,
      oceanE: input.oceanScores.E,
      oceanA: input.oceanScores.A,
      oceanN: input.oceanScores.N,
      oceanCompletedAt: input.oceanCompletedAt,
      psychScore: input.psychScore,
      psychClass: input.psychClass,
      updatedAt: now,
    })
    .where(eq(tables.users.id, userId))

  await db.insert(tables.mentalScoreLog).values({
    id: `msl_${now}_${Math.random().toString(36).slice(2, 10)}`,
    userId,
    atMs: now,
    score: input.psychScore,
    reason: 'assessment',
  })

  const after = await findUserById(userId)
  if (!after) throw AppError.internal('User vanished during assessment update')
  return after
}

/**
 * Clear sessions/results/moods/score-log **and** null the assessment columns
 * (plan decision #4 — `resetUserData` must match
 * `sqlite_auth_repository.dart:288-303` exactly).
 */
export async function resetUserData(userId: string): Promise<void> {
  await runInTransaction(async (tx: Db) => {
    await tx.delete(tables.dailyMoods).where(eq(tables.dailyMoods.userId, userId))
    await tx.delete(tables.mentalScoreLog).where(eq(tables.mentalScoreLog.userId, userId))
    await tx.delete(tables.detectionSessions).where(eq(tables.detectionSessions.userId, userId))
    await tx
      .update(tables.users)
      .set({
        oceanO: null,
        oceanC: null,
        oceanE: null,
        oceanA: null,
        oceanN: null,
        oceanCompletedAt: null,
        psychScore: null,
        psychClass: null,
        updatedAt: Date.now(),
      })
      .where(eq(tables.users.id, userId))
  })
}

export async function changePassword(
  userId: string,
  oldPassword: string,
  newPassword: string
): Promise<void> {
  const db = getDb()
  const rows = await db.select().from(tables.users).where(eq(tables.users.id, userId)).limit(1)
  const row = rows[0] as DbUser | undefined
  if (!row) throw AppError.notFound('User not found')
  const valid = await verifyPassword(oldPassword, row.passwordHash)
  if (!valid) throw AppError.auth('Old password is incorrect')
  const newHash = await hashPassword(newPassword)
  await db
    .update(tables.users)
    .set({ passwordHash: newHash, updatedAt: Date.now() })
    .where(eq(tables.users.id, userId))
}

/**
 * Set a new password without verifying an old one. Only for the
 * reset-password flow, where possession of a single-use emailed token is the
 * proof of identity. Never expose this on an authenticated route — use
 * {@link changePassword} there so the old password is still required.
 */
export async function changePasswordForReset(userId: string, newPassword: string): Promise<void> {
  const db = getDb()
  const existing = await findUserById(userId)
  if (!existing) throw AppError.notFound('User not found')
  const newHash = await hashPassword(newPassword)
  await db
    .update(tables.users)
    .set({ passwordHash: newHash, updatedAt: Date.now() })
    .where(eq(tables.users.id, userId))
}

export async function deleteUser(userId: string): Promise<void> {
  // ON DELETE CASCADE on `refresh_tokens`, `password_resets`,
  // `detection_sessions`, `detection_results`, `daily_moods`,
  // `mental_score_log` does the rest.
  await getDb().delete(tables.users).where(eq(tables.users.id, userId))
}

// (Db type is re-used via the import for the inferred-insert helper above;
// it does not need to be re-exported here.)
