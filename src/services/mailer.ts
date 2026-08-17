/**
 * Outbound mail.
 *
 * `MAIL_TRANSPORT=console` (the default) writes the reset link to the log
 * instead of sending anything — that is the intended behaviour for local
 * development and for CI, where no SMTP server exists.
 *
 * `MAIL_TRANSPORT=gmail` authenticates with a Google App Password. Nodemailer
 * is deliberately lazy: it is only
 * imported when actually needed so a logger-mode boot never pays for it.
 */

import { logger } from '../config/logger.js'
import { env } from '../env.js'

export function buildPasswordResetUrl(token: string): string {
  const url = new URL('/api/v1/auth/reset-password', env.backendUrl)
  url.searchParams.set('token', token)
  return url.toString()
}

export async function sendPasswordResetEmail(to: string, token: string): Promise<void> {
  const resetUrl = buildPasswordResetUrl(token)
  if (env.mailTransport === 'console') {
    logger.info({ to, resetUrl }, 'password reset requested (console transport; no mail sent)')
    return
  }

  const nodemailer = await import('nodemailer')
  const transport = nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: env.googleMailUser as string,
      pass: (env.googleAppPassword as string).replace(/\s/g, ''),
    },
  })

  try {
    await transport.sendMail({
      from: env.mailFrom ?? env.googleMailUser,
      to,
      subject: 'Reset your Fem-Psychmonitor password',
      text: `Open this link to reset your password: ${resetUrl}\n\nIt expires in one hour.`,
      html: `<p>Open the link below to reset your Fem-Psychmonitor password.</p><p><a href="${resetUrl}">Reset password</a></p><p>This link expires in one hour.</p>`,
    })
  } catch (error) {
    logger.warn(
      { err: error instanceof Error ? error.message : String(error), to, resetUrl },
      'Gmail delivery failed; using console fallback'
    )
  }
}
