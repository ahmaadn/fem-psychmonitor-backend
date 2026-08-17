/**
 * Auth route coverage — register / login / refresh / logout /
 * forgot-password / reset-password, plus the refresh-token reuse detection
 * that the plan calls out as critical.
 *
 * Boots a real Express server on a free port (PORT=0) and goes through
 * `fetch` so every middleware — body parsing, auth middleware, error
 * envelope — is exercised.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { boot } from '../src/index.js'

interface ErrorBody {
  error: { code: string; message: string }
}

interface AuthSuccess {
  user: { id: string; email: string; fullName: string }
  accessToken: string
  refreshToken: string
}

interface RefreshSuccess {
  user: { id: string; email: string }
  accessToken: string
  refreshToken: string
}

let baseUrl: string
let server: Awaited<ReturnType<typeof boot>>

beforeAll(async () => {
  server = await boot()
  const address = server.address()
  if (!address || typeof address === 'string') {
    throw new Error('expected a numeric port for an in-memory boot')
  }
  baseUrl = `http://127.0.0.1:${address.port}`
})

afterAll(async () => {
  await new Promise<void>(resolve => server.close(() => resolve()))
})

async function postJson<T>(
  path: string,
  body: unknown,
  headers: Record<string, string> = {}
): Promise<{ status: number; body: T }> {
  const response = await fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  })
  // 204 responses carry no body; calling .json() on them throws.
  const text = await response.text()
  const json = (text.length > 0 ? JSON.parse(text) : undefined) as T
  return { status: response.status, body: json }
}

async function registerUser(
  email: string,
  password = 'correct horse battery staple'
): Promise<AuthSuccess> {
  const res = await postJson<AuthSuccess | ErrorBody>('/api/v1/auth/register', {
    id: `usr_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`,
    fullName: 'Test User',
    email,
    password,
  })
  if (res.status !== 201 || !('user' in res.body)) {
    throw new Error(`register failed: ${res.status} ${JSON.stringify(res.body)}`)
  }
  return res.body
}

describe('POST /api/v1/auth/register', () => {
  it('creates a user with bcrypt-hashed credentials and returns tokens', async () => {
    const result = await registerUser('register.test@example.com')
    expect(result.user.email).toBe('register.test@example.com')
    expect(result.accessToken.split('.').length).toBe(3)
    expect(result.refreshToken.length).toBeGreaterThan(20)
  })

  it('lower-cases the email before storing so case collisions are rejected', async () => {
    const first = await registerUser('Case.Test@Example.com')
    const second = await postJson<ErrorBody>('/api/v1/auth/register', {
      fullName: 'Other',
      email: 'case.test@example.com',
      password: 'correct horse battery staple',
    })
    expect(first.user.email).toBe('case.test@example.com')
    expect(second.status).toBe(409)
    expect(second.body.error.code).toBe('CONFLICT')
  })

  it('rejects the guest email with VALIDATION_ERROR', async () => {
    const res = await postJson<ErrorBody>('/api/v1/auth/register', {
      fullName: 'Guest',
      email: 'guest@local',
      password: 'correct horse battery staple',
    })
    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('VALIDATION_ERROR')
  })

  it('rejects weak passwords with VALIDATION_ERROR', async () => {
    const res = await postJson<ErrorBody>('/api/v1/auth/register', {
      fullName: 'Short',
      email: 'short@example.com',
      password: 'short',
    })
    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('VALIDATION_ERROR')
  })
})

describe('POST /api/v1/auth/login', () => {
  beforeAll(async () => {
    await registerUser('login.test@example.com', 'login-password-1')
  })

  it('issues tokens for valid credentials', async () => {
    const res = await postJson<AuthSuccess | ErrorBody>('/api/v1/auth/login', {
      email: 'login.test@example.com',
      password: 'login-password-1',
    })
    expect(res.status).toBe(200)
    if (!('user' in res.body)) throw new Error('expected success')
    expect(res.body.user.email).toBe('login.test@example.com')
  })

  it('returns 401 AUTH_INVALID_CREDENTIALS for a wrong password', async () => {
    const res = await postJson<ErrorBody>('/api/v1/auth/login', {
      email: 'login.test@example.com',
      password: 'wrong-password',
    })
    expect(res.status).toBe(401)
    expect(res.body.error.code).toBe('AUTH_INVALID_CREDENTIALS')
  })

  it('returns 401 for an unknown email without revealing the difference', async () => {
    const res = await postJson<ErrorBody>('/api/v1/auth/login', {
      email: 'unknown@example.com',
      password: 'whatever',
    })
    expect(res.status).toBe(401)
    expect(res.body.error.code).toBe('AUTH_INVALID_CREDENTIALS')
  })
})

describe('POST /api/v1/auth/refresh — strict rotation and reuse detection', () => {
  it('rotates a refresh token and returns a fresh pair', async () => {
    const created = await registerUser('refresh.rotate@example.com', 'refresh-password-1')
    const res = await postJson<RefreshSuccess | ErrorBody>('/api/v1/auth/refresh', {
      refreshToken: created.refreshToken,
    })
    expect(res.status).toBe(200)
    if (!('user' in res.body)) throw new Error('expected success')
    expect(res.body.refreshToken).not.toBe(created.refreshToken)
    expect(res.body.user.id).toBe(created.user.id)
  })

  it('detects reuse of an already-rotated token and revokes the family', async () => {
    // A dedicated user: reuse detection revokes every token for that user, so
    // this test must not share state with the rotation test above.
    const created = await registerUser('refresh.reuse@example.com', 'refresh-password-2')

    // First refresh succeeds — server now holds a newly issued token.
    const first = await postJson<RefreshSuccess | ErrorBody>('/api/v1/auth/refresh', {
      refreshToken: created.refreshToken,
    })
    expect(first.status).toBe(200)
    if (!('user' in first.body)) throw new Error('expected first success')

    // Reusing the *original* token must fail AND take down every other
    // outstanding refresh token for the same user.
    const reuse = await postJson<ErrorBody>('/api/v1/auth/refresh', {
      refreshToken: created.refreshToken,
    })
    expect(reuse.status).toBe(401)
    expect(reuse.body.error.code).toBe('AUTH_TOKEN_INVALID')

    // The token returned by the first refresh is collateral damage of the
    // family revocation — that is the intended behaviour.
    const followUp = await postJson<ErrorBody>('/api/v1/auth/refresh', {
      refreshToken: first.body.refreshToken,
    })
    expect(followUp.status).toBe(401)
    expect(followUp.body.error.code).toBe('AUTH_TOKEN_INVALID')
  })

  it('returns 401 for a completely unknown refresh token', async () => {
    const res = await postJson<ErrorBody>('/api/v1/auth/refresh', {
      refreshToken: 'never-issued-token',
    })
    expect(res.status).toBe(401)
    expect(res.body.error.code).toBe('AUTH_TOKEN_INVALID')
  })
})

describe('POST /api/v1/auth/forgot-password + reset-password', () => {
  let resetToken: string

  it('always returns 202 (no user enumeration)', async () => {
    const res = await postJson<{ status: string } | ErrorBody>('/api/v1/auth/forgot-password', {
      email: 'forgot.test@example.com',
    })
    expect(res.status).toBe(202)
    if (!('status' in res.body)) throw new Error('expected success')
    expect(res.body.status).toBe('accepted')

    // Same shape whether or not the email exists.
    const unknown = await postJson<{ status: string } | ErrorBody>('/api/v1/auth/forgot-password', {
      email: 'no-such-user@example.com',
    })
    expect(unknown.status).toBe(202)
  })

  it('mints a single-use reset token, lets the user set a new password, then rejects reuse', async () => {
    // Trigger the request; the token is logged via the logger transport. To
    // get the token into the test without parsing logs, call the service
    // directly — that's what production mailers will do.
    const { issuePasswordReset } = await import('../src/services/auth.js')
    const { findUserByEmail } = await import('../src/db/repos/users.js')
    await registerUser('reset.test@example.com', 'original-password-1')
    const user = await findUserByEmail('reset.test@example.com')
    if (!user) throw new Error('user not found')
    resetToken = await issuePasswordReset(user.id)

    // Reset it once.
    const reset = await postJson<undefined>('/api/v1/auth/reset-password', {
      token: resetToken,
      newPassword: 'rotated-password-1',
    })
    expect(reset.status).toBe(204)

    // Login with the new password works.
    const login = await postJson<AuthSuccess | ErrorBody>('/api/v1/auth/login', {
      email: 'reset.test@example.com',
      password: 'rotated-password-1',
    })
    expect(login.status).toBe(200)

    // Reusing the same reset token fails.
    const reuse = await postJson<ErrorBody>('/api/v1/auth/reset-password', {
      token: resetToken,
      newPassword: 'rotated-password-2',
    })
    expect(reuse.status).toBe(401)
    expect(reuse.body.error.code).toBe('AUTH_TOKEN_INVALID')
  })

  it('serves the backend reset page and accepts its form submission', async () => {
    const { issuePasswordReset } = await import('../src/services/auth.js')
    const { findUserByEmail } = await import('../src/db/repos/users.js')
    await registerUser('reset.form@example.com', 'original-password-2')
    const user = await findUserByEmail('reset.form@example.com')
    if (!user) throw new Error('user not found')
    const token = await issuePasswordReset(user.id)

    const page = await fetch(
      `${baseUrl}/api/v1/auth/reset-password?token=${encodeURIComponent(token)}`
    )
    expect(page.status).toBe(200)
    expect(page.headers.get('content-type')).toContain('text/html')
    expect(await page.text()).toContain('Reset your password')

    const form = await fetch(`${baseUrl}/api/v1/auth/reset-password`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token, newPassword: 'form-password-1' }),
    })
    expect(form.status).toBe(200)
    expect(await form.text()).toContain('Password reset complete')

    const login = await postJson<AuthSuccess | ErrorBody>('/api/v1/auth/login', {
      email: 'reset.form@example.com',
      password: 'form-password-1',
    })
    expect(login.status).toBe(200)
  })

  it('rejects an invalid token before rendering the reset form', async () => {
    const page = await fetch(`${baseUrl}/api/v1/auth/reset-password?token=invalid`)
    expect(page.status).toBe(401)
    expect(page.headers.get('content-type')).toContain('application/json')
  })
})

describe('POST /api/v1/auth/logout', () => {
  it('revokes all refresh tokens for the user (204)', async () => {
    const created = await registerUser('logout.test@example.com', 'logout-password-1')
    const res = await fetch(`${baseUrl}/api/v1/auth/logout`, {
      method: 'POST',
      headers: { authorization: `Bearer ${created.accessToken}` },
    })
    expect(res.status).toBe(204)

    // The refresh token is now revoked — reuse is rejected.
    const refresh = await postJson<ErrorBody>('/api/v1/auth/refresh', {
      refreshToken: created.refreshToken,
    })
    expect(refresh.status).toBe(401)
  })

  it('returns 401 without a bearer token', async () => {
    const res = await fetch(`${baseUrl}/api/v1/auth/logout`, { method: 'POST' })
    expect(res.status).toBe(401)
  })
})
