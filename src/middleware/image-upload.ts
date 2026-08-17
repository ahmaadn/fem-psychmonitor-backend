import type { NextFunction, Request, Response } from 'express'
import multer from 'multer'

import { AppError } from '../config/errors.js'

const MAX_PROFILE_IMAGE_BYTES = 5 * 1024 * 1024
const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
])

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PROFILE_IMAGE_BYTES, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (!ALLOWED_IMAGE_TYPES.has(file.mimetype)) {
      callback(AppError.validation('image must be JPEG, PNG, WebP, HEIC, or HEIF'))
      return
    }
    callback(null, true)
  },
}).single('image')

export function profileImageUpload(req: Request, res: Response, next: NextFunction): void {
  upload(req, res, error => {
    if (!error) {
      next()
      return
    }
    if (error instanceof multer.MulterError) {
      const message =
        error.code === 'LIMIT_FILE_SIZE'
          ? 'image must not exceed 5 MB'
          : 'invalid profile image upload'
      next(AppError.validation(message))
      return
    }
    next(error)
  })
}
