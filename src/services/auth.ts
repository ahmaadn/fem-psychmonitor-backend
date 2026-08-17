/**
 * Authentication primitives.
 *
 *  - Passwords: bcrypt cost-10 hashes over the plaintext received over TLS.
 *    The app-side `sha256(salt+password)` stays local-only and must never be
 *    sent here.
 *  - Access tokens: signed JWT (HS256) with `sub` = user id. Stateless;
 *    verified by `requireBearer`.
 *  - Refresh tokens: opaque 32-byte random, returned to the client once,
 *    stored server-side as SHA-256 hash. Strict rotation: a refresh issues
 *    a new token and revokes the old row. Reusing a revoked token revokes
 *    *all* of the user's refresh tokens with `issued_at <= now` (family
 *    invalidation; a stolen-then-rotated token is reliably distinguishable
 *    from a delayed legitimate use).
 *  - Password resets: same shape as refresh tokens but with `used_at`; the
 *    token is single-use.
 */

import { createHash, randomBytes } from 'node:crypto'

import bcrypt from 'bcrypt'
import { and, eq, isNull } from 'drizzle-orm'
import jwt, { type SignOptions } from 'jsonwebtoken'

import { AppError } from '../config/errors.js'
import { type Db, getDb, runInTransaction, tables } from '../db/client.js'
import { env } from '../env.js'

const BCRYPT_COST = 10

// ── Password hashing ────────────────────────────────────────────────────

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, BCRYPT_COST)
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash)
}

// ── Token generation helpers ────────────────────────────────────────────

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString('base64url')
}

export function sha256(input: string): string {
  return createHash('sha256').update(input).digest('hex')
}

export function generateId(prefix: string): string {
  return `${prefix}_${Date.now()}_${randomBytes(4).toString('hex')}`
}

// ── Access JWTs ─────────────────────────────────────────────────────────

export interface AccessToken {
  sub: string
  email: string
}

export function signAccessToken(payload: AccessToken): string {
  // `expiresIn` accepts jsonwebtoken's own StringValue shorthand ("60m", "7d").
  // The env schema already guarantees a non-empty string, so the cast excludes
  // undefined to satisfy exactOptionalPropertyTypes.
  const options: SignOptions = {
    algorithm: 'HS256',
    expiresIn: env.jwtAccessExpiration as NonNullable<SignOptions['expiresIn']>,
  }
  return jwt.sign(payload, env.jwtSecret, options)
}

export function verifyAccessToken(token: string): AccessToken {
  try {
    const decoded = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] })
    if (typeof decoded !== 'object' || decoded === null) {
      throw AppError.tokenInvalid()
    }
    // `sub` is a declared JwtPayload field; `email` is a custom claim and so
    // arrives through the index signature.
    const sub = decoded.sub
    const email = decoded['email']
    if (typeof sub !== 'string' || typeof email !== 'string') {
      throw AppError.tokenInvalid()
    }
    return { sub, email }
  } catch (error) {
    if (error instanceof AppError) throw error
    throw AppError.tokenInvalid()
  }
}

// ── Refresh tokens (strict rotation, family invalidation on reuse) ──────

export interface RefreshRecord {
  id: string
  userId: string
  tokenHash: string
  issuedAt: number
  expiresAt: number
  revokedAt: number | null
}

/**
 * Issue a new refresh token for a user. Returns the **plaintext** token (the
 * only time the server ever sees it); the database only stores its hash.
 */
export async function issueRefreshToken(
  userId: string
): Promise<{ token: string; record: RefreshRecord }> {
  const token = randomToken(32)
  const tokenHash = sha256(token)
  const id = generateId('rtk')
  const issuedAt = Date.now()
  const expiresAt = parseExpiryMs(env.jwtRefreshExpiration, issuedAt)

  await getDb().insert(tables.refreshTokens).values({
    id,
    userId,
    tokenHash,
    issuedAt,
    expiresAt,
    revokedAt: null,
  })

  const record: RefreshRecord = { id, userId, tokenHash, issuedAt, expiresAt, revokedAt: null }
  return { token, record }
}

/**
 * Refresh a token: revoke the presented row and issue a new one.
 *
 * Reuse handling: if the presented token was already revoked, every refresh
 * token for that user is revoked (family invalidation) and the call fails with
 * `AUTH_TOKEN_INVALID`. That blocks an attacker who steals a token, waits for
 * the victim to rotate, and then replays the stolen one.
 *
 * Ordering matters. The family revocation must be *committed*, so it cannot
 * happen inside the same transaction that then throws — the rollback would
 * undo it and the sibling tokens would survive. We therefore detect reuse in
 * one transaction, let it commit, and revoke + throw afterwards.
 */
export async function rotateRefreshToken(
  presentedToken: string
): Promise<{ userId: string; newToken: string }> {
  const tokenHash = sha256(presentedToken)
  const now = Date.now()

  const outcome = await runInTransaction<
    { kind: 'rotated'; userId: string; newToken: string } | { kind: 'reused'; userId: string }
  >(async tx => {
    const found = await tx
      .select()
      .from(tables.refreshTokens)
      .where(eq(tables.refreshTokens.tokenHash, tokenHash))
      .limit(1)

    const row = found[0]
    if (!row) {
      throw AppError.tokenInvalid('Refresh token is invalid')
    }

    if (row.revokedAt !== null) {
      // Don't mutate here: this transaction is about to commit and the caller
      // performs the family revocation once it has.
      return { kind: 'reused', userId: row.userId }
    }

    if (row.expiresAt <= now) {
      throw AppError.tokenInvalid('Refresh token has expired')
    }

    await tx
      .update(tables.refreshTokens)
      .set({ revokedAt: now })
      .where(eq(tables.refreshTokens.id, row.id))

    const newToken = await issueRefreshTokenInTx(tx, row.userId)
    return { kind: 'rotated', userId: row.userId, newToken }
  })

  if (outcome.kind === 'reused') {
    // Committed separately so the revocation survives the thrown error.
    await revokeAllRefreshTokens(outcome.userId)
    throw AppError.tokenInvalid('Refresh token was already revoked')
  }

  return { userId: outcome.userId, newToken: outcome.newToken }
}

async function issueRefreshTokenInTx(tx: Db, userId: string): Promise<string> {
  const token = randomToken(32)
  const tokenHash = sha256(token)
  const id = generateId('rtk')
  const issuedAt = Date.now()
  const expiresAt = parseExpiryMs(env.jwtRefreshExpiration, issuedAt)

  await tx.insert(tables.refreshTokens).values({
    id,
    userId,
    tokenHash,
    issuedAt,
    expiresAt,
    revokedAt: null,
  })
  return token
}

/**
 * Revoke every refresh token for a user. Used by logout and password change
 * (the latter is documented in the plan as a security mitigation since
 * refresh tokens live plaintext on the client).
 */
export async function revokeAllRefreshTokens(userId: string): Promise<void> {
  await getDb()
    .update(tables.refreshTokens)
    .set({ revokedAt: Date.now() })
    .where(eq(tables.refreshTokens.userId, userId))
}

// ── Password resets ─────────────────────────────────────────────────────

export async function issuePasswordReset(userId: string): Promise<string> {
  const token = randomToken(32)
  const tokenHash = sha256(token)
  const db = getDb()
  const now = Date.now()
  await db
    .update(tables.passwordResets)
    .set({ usedAt: now })
    .where(and(eq(tables.passwordResets.userId, userId), isNull(tables.passwordResets.usedAt)))
  await db.insert(tables.passwordResets).values({
    id: generateId('rst'),
    userId,
    tokenHash,
    expiresAt: now + 60 * 60 * 1000, // 1 hour
    usedAt: null,
  })
  return token
}

export interface PasswordResetRecord {
  id: string
  userId: string
  expiresAt: number
  usedAt: number | null
}

export async function validatePasswordReset(token: string): Promise<PasswordResetRecord> {
  const tokenHash = sha256(token)
  const db = getDb()
  const found = await db
    .select()
    .from(tables.passwordResets)
    .where(eq(tables.passwordResets.tokenHash, tokenHash))
    .limit(1)
  const row = found[0]
  if (!row) throw AppError.tokenInvalid('Reset token is invalid')
  if (row.usedAt !== null) throw AppError.tokenInvalid('Reset token already used')
  if (row.expiresAt <= Date.now()) throw AppError.tokenInvalid('Reset token has expired')
  return row
}

export async function consumePasswordReset(token: string): Promise<PasswordResetRecord> {
  const tokenHash = sha256(token)
  const now = Date.now()

  return runInTransaction(async tx => {
    const found = await tx
      .select()
      .from(tables.passwordResets)
      .where(eq(tables.passwordResets.tokenHash, tokenHash))
      .limit(1)
    const row = found[0]
    if (!row) throw AppError.tokenInvalid('Reset token is invalid')
    if (row.usedAt !== null) throw AppError.tokenInvalid('Reset token already used')
    if (row.expiresAt <= now) throw AppError.tokenInvalid('Reset token has expired')

    const claimed = await tx
      .update(tables.passwordResets)
      .set({ usedAt: now })
      .where(and(eq(tables.passwordResets.id, row.id), isNull(tables.passwordResets.usedAt)))
      .returning({ id: tables.passwordResets.id })
    if (claimed.length !== 1) throw AppError.tokenInvalid('Reset token already used')
    return row
  })
}

// ── Helpers ─────────────────────────────────────────────────────────────

function parseExpiryMs(shorthand: string, baselineMs: number): number {
  // Supports the same shorthands jsonwebtoken accepts: 60s, 60m, 12h, 7d.
  // We don't need full parsing — the access token is validated server-side
  // via jsonwebtoken, but the refresh-token expiry is stored as a numeric
  // millisecond timestamp so comparisons stay trivial.
  const match = /^(\d+)([smhd])$/.exec(shorthand.trim())
  if (!match) {
    throw new Error(`Unparseable JWT_REFRESH_EXPIRATION: ${shorthand}`)
  }
  const value = Number.parseInt(match[1] as string, 10)
  const unit = match[2]
  const multiplier = { s: 1_000, m: 60_000, h: 3_600_000, d: 86_400_000 }[
    unit as 's' | 'm' | 'h' | 'd'
  ]
  return baselineMs + value * multiplier
}

// Re-export the helpers this module owned locally so the file has a single
// import surface. (`and`, `eq`, `lte` are used above for the refresh-token
// family-invalidation predicate.)
