/**
 * Lightweight zod helper that returns the parsed body or throws an
 * {@link AppError.validation}. Saves every route from a try/catch around
 * `schema.safeParse(req.body)`.
 */

import type { Request } from 'express'
import type { ZodType } from 'zod'

import { AppError } from './errors.js'

export function parseBody<T>(req: Request, schema: ZodType<T>): T {
  const result = schema.safeParse(req.body)
  if (!result.success) {
    throw AppError.validation('Invalid request body', result.error.issues)
  }
  return result.data
}

export function parseQuery<T>(req: Request, schema: ZodType<T>): T {
  const result = schema.safeParse(req.query)
  if (!result.success) {
    throw AppError.validation('Invalid query parameters', result.error.issues)
  }
  return result.data
}

export function parseParams<T>(req: Request, schema: ZodType<T>): T {
  const result = schema.safeParse(req.params)
  if (!result.success) {
    throw AppError.validation('Invalid path parameters', result.error.issues)
  }
  return result.data
}
