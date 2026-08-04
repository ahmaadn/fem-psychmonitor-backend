/**
 * Outbound mail.
 *
 * `MAIL_TRANSPORT=logger` (the default) writes the reset link to the log
 * instead of sending anything — that is the intended behaviour for local
 * development and for CI, where no SMTP server exists.
 *
 * `MAIL_TRANSPORT=smtp` is wired but deliberately lazy: nodemailer is only
 * imported when actually needed so a logger-mode boot never pays for it.
 */

import { logger } from '../config/logger'
import { env } from '../env'

export async function sendPasswordResetEmail(to: string, token: string): Promise<void> {
  if (env.mailTransport === 'logger') {
    logger.info({ to, token }, 'password reset requested (logger transport — no mail sent)')
    return
  }

  const nodemailer = await import('nodemailer')
  const transport = nodemailer.createTransport({
    host: process.env['SMTP_HOST'] ?? 'localhost',
    port: Number.parseInt(process.env['SMTP_PORT'] ?? '587', 10),
    secure: process.env['SMTP_SECURE'] === 'true',
    ...(process.env['SMTP_USER']
      ? {
          auth: {
            user: process.env['SMTP_USER'],
            pass: process.env['SMTP_PASS'] ?? '',
          },
        }
      : {}),
  })

  await transport.sendMail({
    from: env.mailFrom ?? 'no-reply@fem-psychmonitor.local',
    to,
    subject: 'Reset your Fem-Psychmonitor password',
    text: `Use this token to reset your password: ${token}\n\nIt expires in one hour.`,
  })
}
