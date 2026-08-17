/**
 * `/api/v1/users/me/*`
 *
 *  - GET   /users/me
 *  - PUT   /users/me       (partial: fullName, phone, dateOfBirth)
 *  - PUT   /users/me/avatar (multipart field `image`, stored in Cloudinary)
 *  - DELETE /users/me/avatar
 *  - POST  /users/me/password
 *  - PUT   /users/me/assessment (ocean + psych; appends mental_score_log)
 *  - DELETE /users/me       (204; cascades)
 *  - POST  /users/me/reset  (204; clears data **and** assessment)
 *
 * All routes require a bearer token via `requireBearer` and identify the user
 * by `req.auth.userId`. Returning 404 on a missing user (rather than
 * auto-creating) is intentional: registration must come through
 * `POST /auth/register`.
 */

import { Router } from 'express'
import { z } from 'zod'

import { asyncHandler } from '../config/async-handler.js'
import { AppError } from '../config/errors.js'
import { parseBody } from '../config/validate.js'
import {
  changePassword,
  deleteUser,
  findUserById,
  resetUserData,
  syncUserState,
  updateAssessment,
  updateAvatar,
  updateProfile,
} from '../db/repos/users.js'
import { requireBearer } from '../middleware/auth.js'
import { profileImageUpload } from '../middleware/image-upload.js'
import { revokeAllRefreshTokens } from '../services/auth.js'
import { deleteProfileImage, uploadProfileImage } from '../services/cloudinary.js'

const epochOrIsoSchema = z.union([
  z.number().int().nonnegative(),
  z
    .union([z.iso.date(), z.iso.datetime({ offset: true, local: true })])
    .transform(value => Date.parse(value))
    .pipe(z.number().int().nonnegative()),
])

const dateOfBirthSchema = z.union([
  z.number().int().nonnegative(),
  z
    .string()
    .trim()
    .min(1)
    .transform((value, ctx) => {
      const ms = Date.parse(value)
      if (Number.isNaN(ms)) {
        ctx.addIssue({
          code: 'custom',
          message: 'dateOfBirth must be ISO-8601 or epoch milliseconds',
        })
        return z.NEVER
      }
      return ms
    }),
])

const updateProfileSchema = z
  .object({
    fullName: z.string().trim().min(1).optional(),
    phone: z.string().trim().min(1).nullable().optional(),
    dateOfBirth: dateOfBirthSchema.nullable().optional(),
  })
  .strict()

const userSyncSchema = z
  .object({
    fullName: z.string().trim().min(1),
    phone: z.string().trim().min(1).nullable(),
    dateOfBirth: epochOrIsoSchema.nullable(),
    oceanScores: z
      .object({
        O: z.number(),
        C: z.number(),
        E: z.number(),
        A: z.number(),
        N: z.number(),
      })
      .nullable(),
    oceanCompletedAt: epochOrIsoSchema.nullable(),
    psychScore: z.number().int().nullable(),
    psychClass: z.string().trim().min(1).nullable(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if ((value.oceanScores === null) !== (value.oceanCompletedAt === null)) {
      ctx.addIssue({
        code: 'custom',
        message: 'oceanScores and oceanCompletedAt must both be null or both be set',
      })
    }
    if ((value.psychScore === null) !== (value.psychClass === null)) {
      ctx.addIssue({
        code: 'custom',
        message: 'psychScore and psychClass must both be null or both be set',
      })
    }
  })

const changePasswordSchema = z.object({
  oldPassword: z.string().min(1, 'oldPassword is required'),
  newPassword: z.string().min(8, 'newPassword must be at least 8 characters'),
})

const assessmentSchema = z.object({
  oceanScores: z.object({
    O: z.number(),
    C: z.number(),
    E: z.number(),
    A: z.number(),
    N: z.number(),
  }),
  oceanCompletedAt: z.number().int().nonnegative(),
  psychScore: z.number().int(),
  psychClass: z.string().min(1),
})

export const usersRouter: Router = Router()

usersRouter.use(requireBearer)

usersRouter.get(
  '/me',
  asyncHandler(async (req, res) => {
    const user = await findUserById(req.auth?.userId as string)
    if (!user) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'User not found' } })
      return
    }
    res.json({ user })
  })
)

usersRouter.put(
  '/me',
  asyncHandler(async (req, res) => {
    const body = parseBody(req, updateProfileSchema)
    const updated = await updateProfile(req.auth?.userId as string, body)
    res.json({ user: updated })
  })
)

usersRouter.put(
  '/me/sync',
  asyncHandler(async (req, res) => {
    const body = parseBody(req, userSyncSchema)
    const updated = await syncUserState(req.auth?.userId as string, body)
    res.json({ user: updated })
  })
)

usersRouter.put(
  '/me/avatar',
  profileImageUpload,
  asyncHandler(async (req, res) => {
    if (!req.file) {
      throw AppError.validation('image is required')
    }
    const userId = req.auth?.userId as string
    const avatarUrl = await uploadProfileImage(userId, req.file.buffer)
    const updated = await updateAvatar(userId, avatarUrl)
    res.json({ user: updated })
  })
)

usersRouter.delete(
  '/me/avatar',
  asyncHandler(async (req, res) => {
    const userId = req.auth?.userId as string
    const user = await findUserById(userId)
    if (!user) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'User not found' } })
      return
    }
    if (user.avatarUrl) await deleteProfileImage(userId)
    const updated = await updateAvatar(userId, null)
    res.json({ user: updated })
  })
)

usersRouter.post(
  '/me/password',
  asyncHandler(async (req, res) => {
    const body = parseBody(req, changePasswordSchema)
    await changePassword(req.auth?.userId as string, body.oldPassword, body.newPassword)
    // A password change invalidates every outstanding session — same reasoning
    // as reset-password. Tokens live plaintext on the client.
    await revokeAllRefreshTokens(req.auth?.userId as string)
    res.status(204).end()
  })
)

usersRouter.put(
  '/me/assessment',
  asyncHandler(async (req, res) => {
    const body = parseBody(req, assessmentSchema)
    const updated = await updateAssessment(req.auth?.userId as string, body)
    res.json({ user: updated })
  })
)

usersRouter.delete(
  '/me',
  asyncHandler(async (req, res) => {
    const userId = req.auth?.userId as string
    const user = await findUserById(userId)
    if (user?.avatarUrl) await deleteProfileImage(userId)
    await deleteUser(userId)
    res.status(204).end()
  })
)

usersRouter.post(
  '/me/reset',
  asyncHandler(async (req, res) => {
    await resetUserData(req.auth?.userId as string)
    res.status(204).end()
  })
)
