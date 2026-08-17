import { pino } from 'pino'

import { env } from '../env.js'

/**
 * Shared pino logger configured from `LEVEL_LOG`.
 *
 * Secrets are removed rather than masked so they never reach a log sink. No
 * pretty transport is configured: `pino-pretty` is not a dependency, and adding
 * a transport target that is not installed makes the process fail at boot.
 */
export const logger = pino({
  level: env.logLevel,
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'password',
      'oldPassword',
      'newPassword',
      'token',
      'refreshToken',
      'accessToken',
      'passwordHash',
      'password_hash',
      'tokenHash',
      'token_hash',
      '*.password',
      '*.oldPassword',
      '*.newPassword',
      '*.token',
      '*.refreshToken',
      '*.accessToken',
      '*.passwordHash',
      '*.password_hash',
      '*.tokenHash',
      '*.token_hash',
    ],
    remove: true,
  },
})
