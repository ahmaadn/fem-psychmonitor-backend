/**
 * Wrap an async Express handler so thrown errors propagate to the centralised
 * error middleware via `next`. Without this, an awaited throw inside an async
 * handler becomes an unhandled rejection — Express 5 will catch it eventually,
 * but only with a 500 and no envelope.
 */

import type { NextFunction, Request, Response } from 'express'

type AsyncHandler = (req: Request, res: Response, next: NextFunction) => Promise<unknown>

export function asyncHandler(handler: AsyncHandler) {
  return (req: Request, res: Response, next: NextFunction): void => {
    handler(req, res, next).catch(next)
  }
}
