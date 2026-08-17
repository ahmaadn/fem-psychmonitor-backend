import { describe, expect, it } from 'vitest'

import app from '../src/index.js'

describe('serverless entrypoint', () => {
  it('exports an Express request handler for Vercel', () => {
    expect(app).toBeTypeOf('function')
  })
})
