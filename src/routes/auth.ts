/**
 * `/api/v1/auth/*`
 *
 * Register / login / refresh / logout / forgot-password / reset-password.
 *
 * Contract notes:
 *  - The client generates its own user id (`usr_<millis>`), so `register`
 *    accepts an optional `id`; when omitted the server mints one in the same
 *    shape. The server never renames a client-supplied id.
 *  - Guests are local-only (plan decision #2). There is no guest endpoint and
 *    `guest@local` is never accepted as a registration email.
 *  - `forgot-password` always returns 202 so the response can't be used to
 *    enumerate registered emails.
 */

import { Router } from 'express'
import { z } from 'zod'

import { asyncHandler } from '../config/async-handler.js'
import { AppError } from '../config/errors.js'
import { logger } from '../config/logger.js'
import { parseBody } from '../config/validate.js'
import {
  changePasswordForReset,
  createUser,
  findUserByEmail,
  findUserById,
} from '../db/repos/users.js'
import { requireBearer } from '../middleware/auth.js'
import {
  consumePasswordReset,
  generateId,
  hashPassword,
  issuePasswordReset,
  issueRefreshToken,
  revokeAllRefreshTokens,
  rotateRefreshToken,
  signAccessToken,
  validatePasswordReset,
  verifyPassword,
} from '../services/auth.js'
import { buildPasswordResetUrl, sendPasswordResetEmail } from '../services/mailer.js'

const GUEST_EMAIL = 'guest@local'

const emailSchema = z
  .string()
  .trim()
  .min(1, 'Email is required')
  .email('Must be a valid email address')
  .transform(value => value.toLowerCase())
  .refine(value => value !== GUEST_EMAIL, {
    message: 'Guest accounts are local-only and cannot be registered',
  })

const passwordSchema = z.string().min(8, 'Password must be at least 8 characters')

const registerSchema = z.object({
  id: z.string().trim().min(1).optional(),
  fullName: z.string().trim().min(1, 'Full name is required'),
  email: emailSchema,
  password: passwordSchema,
})

const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required'),
})

const refreshSchema = z.object({
  refreshToken: z.string().min(1, 'refreshToken is required'),
})

const forgotSchema = z.object({ email: emailSchema })

const resetSchema = z.object({
  token: z.string().min(1, 'token is required'),
  newPassword: passwordSchema,
})

function escapeHtml(value: string): string {
  return value.replace(/[&<>'"]/g, character => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      "'": '&#39;',
      '"': '&quot;',
    }
    return entities[character] as string
  })
}

function resetPasswordPage(token: string, errorMessage?: string): string {
  const safeToken = escapeHtml(token)
  const safeError = errorMessage ? `<p class="error">${escapeHtml(errorMessage)}</p>` : ''
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Reset password</title>
<style>body{font-family:system-ui,sans-serif;max-width:28rem;margin:4rem auto;padding:0 1rem;color:#252525}form{display:grid;gap:1rem}input,button{font:inherit;padding:.75rem;border:1px solid #bbb;border-radius:.5rem}button{cursor:pointer;background:#c66f80;color:#fff;border:0}.error{color:#a33}</style></head>
<body><h1>Reset your password</h1>${safeError}<form method="post" action="${escapeHtml(buildPasswordResetUrl(token))}">
<input type="hidden" name="token" value="${safeToken}"><label>New password<input name="newPassword" type="password" minlength="8" required autocomplete="new-password"></label>
<button type="submit">Reset password</button></form></body></html>`
}

function passwordResetCompletePage(): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Password reset</title>
<style>body{font-family:system-ui,sans-serif;max-width:28rem;margin:4rem auto;padding:0 1rem;color:#252525}</style></head>
<body><h1>Password reset complete</h1><p>You can now return to Fem-Psychmonitor and sign in with your new password.</p></body></html>`
}

export const authRouter: Router = Router()

authRouter.post(
  '/register',
  asyncHandler(async (req, res) => {
    const body = parseBody(req, registerSchema)
    const passwordHash = await hashPassword(body.password)
    const user = await createUser({
      id: body.id ?? generateId('usr'),
      fullName: body.fullName,
      email: body.email,
      passwordHash,
    })
    const accessToken = signAccessToken({ sub: user.id, email: user.email })
    const { token: refreshToken } = await issueRefreshToken(user.id)
    res.status(201).json({ user, accessToken, refreshToken })
  })
)

authRouter.post(
  '/login',
  asyncHandler(async (req, res) => {
    const body = parseBody(req, loginSchema)
    const found = await findUserByEmail(body.email)
    // Same error either way — never reveal whether the email exists.
    if (!found) throw AppError.auth()
    const valid = await verifyPassword(body.password, found.passwordHash)
    if (!valid) throw AppError.auth()

    const { passwordHash: _ignored, ...user } = found
    const accessToken = signAccessToken({ sub: user.id, email: user.email })
    const { token: refreshToken } = await issueRefreshToken(user.id)
    res.json({ user, accessToken, refreshToken })
  })
)

authRouter.post(
  '/refresh',
  asyncHandler(async (req, res) => {
    const body = parseBody(req, refreshSchema)
    const { userId, newToken } = await rotateRefreshToken(body.refreshToken)
    const user = await findUserById(userId)
    if (!user) throw AppError.tokenInvalid('User no longer exists')
    const accessToken = signAccessToken({ sub: user.id, email: user.email })
    res.json({ user, accessToken, refreshToken: newToken })
  })
)

authRouter.post(
  '/logout',
  requireBearer,
  asyncHandler(async (req, res) => {
    // Revoking the whole family is the safe choice: the client stores tokens
    // in plaintext SQLite, so a logout should invalidate everything it held.
    await revokeAllRefreshTokens(req.auth?.userId as string)
    res.status(204).end()
  })
)

authRouter.post(
  '/forgot-password',
  asyncHandler(async (req, res) => {
    const body = parseBody(req, forgotSchema)
    const user = await findUserByEmail(body.email)
    if (user) {
      const token = await issuePasswordReset(user.id)
      await sendPasswordResetEmail(user.email, token)
    } else {
      logger.debug({ email: body.email }, 'forgot-password for unknown address')
    }
    // Always 202 regardless — no user enumeration.
    res.status(202).json({ status: 'accepted' })
  })
)

authRouter.get(
  '/reset-password',
  asyncHandler(async (req, res) => {
    const token = typeof req.query['token'] === 'string' ? req.query['token'] : ''
    if (!token) {
      res.status(400).type('html').send(resetPasswordPage('', 'Reset token is required.'))
      return
    }
    await validatePasswordReset(token)
    res.type('html').send(resetPasswordPage(token))
  })
)

authRouter.post(
  '/reset-password',
  asyncHandler(async (req, res) => {
    const body = parseBody(req, resetSchema)
    const record = await consumePasswordReset(body.token)
    await changePasswordForReset(record.userId, body.newPassword)
    // A password change invalidates every outstanding session.
    await revokeAllRefreshTokens(record.userId)
    if (req.is('application/x-www-form-urlencoded')) {
      res.type('html').send(passwordResetCompletePage())
      return
    }
    res.status(204).end()
  })
)
