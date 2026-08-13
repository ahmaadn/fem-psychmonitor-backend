/**
 * Centralised error envelope used across all routes.
 *
 * Wire format: `{ error: { code, message, details? } }`
 * Codes are a closed enum so clients can branch on them reliably.
 */

export const ErrorCodes = [
  'VALIDATION_ERROR',
  'AUTH_INVALID_CREDENTIALS',
  'AUTH_TOKEN_INVALID',
  'NOT_FOUND',
  'CONFLICT',
  'RATE_LIMITED',
  'INTERNAL',
] as const

export type ErrorCode = (typeof ErrorCodes)[number]

const HTTP_BY_CODE: Record<ErrorCode, number> = {
  VALIDATION_ERROR: 400,
  AUTH_INVALID_CREDENTIALS: 401,
  AUTH_TOKEN_INVALID: 401,
  NOT_FOUND: 404,
  CONFLICT: 409,
  RATE_LIMITED: 429,
  INTERNAL: 500,
}

export class AppError extends Error {
  readonly code: ErrorCode
  readonly status: number
  readonly details: unknown

  constructor(code: ErrorCode, message: string, details?: unknown) {
    super(message)
    this.name = 'AppError'
    this.code = code
    this.status = HTTP_BY_CODE[code]
    this.details = details
  }

  static validation(message: string, details?: unknown): AppError {
    return new AppError('VALIDATION_ERROR', message, details)
  }

  static auth(message = 'Invalid credentials'): AppError {
    return new AppError('AUTH_INVALID_CREDENTIALS', message)
  }

  static tokenInvalid(message = 'Token is invalid or expired'): AppError {
    return new AppError('AUTH_TOKEN_INVALID', message)
  }

  static notFound(message = 'Not found'): AppError {
    return new AppError('NOT_FOUND', message)
  }

  static conflict(message = 'Conflict'): AppError {
    return new AppError('CONFLICT', message)
  }

  static rateLimited(message = 'Too many requests, please try again later'): AppError {
    return new AppError('RATE_LIMITED', message)
  }

  static internal(message = 'Internal server error'): AppError {
    return new AppError('INTERNAL', message)
  }
}

export function errorBody(error: AppError) {
  const body: { error: { code: ErrorCode; message: string; details?: unknown } } = {
    error: { code: error.code, message: error.message },
  }
  if (error.details !== undefined) {
    body.error.details = error.details
  }
  return body
}

/**
 * Try to coerce an arbitrary thrown value into a known {@link AppError}.
 * Unknown errors are wrapped as `INTERNAL` (status 500).
 */
export function wrapError(error: unknown): AppError {
  if (error instanceof AppError) return error
  if (error instanceof SyntaxError) return AppError.validation('Invalid request body')
  if (error instanceof Error && error.name === 'ZodError') {
    return AppError.validation('Invalid request body', (error as { errors?: unknown[] }).errors)
  }
  return AppError.internal()
}
