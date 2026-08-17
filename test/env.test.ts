import { describe, expect, it } from 'vitest'

import { parseEnv } from '../src/env.js'

const baseEnv: NodeJS.ProcessEnv = {
  NODE_ENV: 'test',
  DB_DRIVER: 'memory',
  JWT_SECRET: 'test_jwt_secret_at_least_32_characters_long_xx',
  JWT_REFRESH_SECRET: 'test_refresh_secret_at_least_32_characters_long_yy',
}

describe('environment configuration', () => {
  it('defaults to console email and the local backend URL', () => {
    const result = parseEnv(baseEnv)
    expect(result.mailTransport).toBe('console')
    expect(result.backendUrl).toBe('http://localhost:3000')
  })

  it('requires Gmail App Password credentials together', () => {
    expect(() => parseEnv({ ...baseEnv, MAIL_TRANSPORT: 'gmail' })).toThrow('GOOGLE_MAIL_USER')
  })

  it('requires complete Cloudinary credentials when any are configured', () => {
    expect(() => parseEnv({ ...baseEnv, CLOUDINARY_CLOUD_NAME: 'demo' })).toThrow(
      'cloud name, API key, and API secret must be configured together'
    )
  })
})
