import type { NextFunction, Request, Response } from 'express'

import { AppError } from '../config/errors.js'
import { verifyAccessToken } from '../services/auth.js'

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: {
        userId: string
        email: string
      }
    }
  }
}

/**
 * Require a valid bearer access token. Populates `req.auth` with `{ userId, email }`
 * so downstream handlers can stay terse. Returns 401 on any failure.
 */
export function requireBearer(req: Request, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization
  if (!header || !header.startsWith('Bearer ')) {
    next(AppError.tokenInvalid('Missing bearer token'))
    return
  }
  try {
    const { sub, email } = verifyAccessToken(header.slice('Bearer '.length))
    req.auth = { userId: sub, email }
    next()
  } catch (error) {
    next(error instanceof AppError ? error : AppError.tokenInvalid())
  }
}
