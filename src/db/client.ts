import { drizzle } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'

import { env } from '../env'
import * as schema from './schema'

const ssl = env.nodeEnv === 'production' ? { rejectUnauthorized: false } : undefined

export const pool = new Pool({
  connectionString: env.databaseUrl,
  ssl,
})

export const db = drizzle(pool, { schema })
