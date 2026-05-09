import express, { type Response as ExpressResponse, type Request } from 'express'

import { pool } from './db/client'
import { env } from './env'

const app = express()

app.use(express.json())

app.get('/health', async (_req: Request, res: ExpressResponse) => {
  try {
    await pool.query('select 1')

    res.status(200).json({
      ok: true,
      db: 'connected',
      uptime: process.uptime(),
    })
  } catch (error) {
    res.status(500).json({
      ok: false,
      db: 'disconnected',
      error: error instanceof Error ? error.message : 'Unknown database error',
    })
  }
})

app.get('/', (_req: Request, res: ExpressResponse) => {
  res.json({
    name: 'fem-psychmonitor-server',
    status: 'running',
  })
})

const server = app.listen(env.port, () => {
  console.log(`Server running on http://localhost:${env.port}`)
})

const shutdown = async () => {
  server.close(async () => {
    await pool.end()
    process.exit(0)
  })
}

process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
