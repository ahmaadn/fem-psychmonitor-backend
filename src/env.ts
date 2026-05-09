import 'dotenv/config'

const requiredEnvVars = ['DATABASE_URL'] as const

for (const key of requiredEnvVars) {
  if (!process.env[key] || process.env[key]?.trim().length === 0) {
    throw new Error(`Missing required environment variable: ${key}`)
  }
}

export const env = {
  databaseUrl: process.env['DATABASE_URL'] as string,
  nodeEnv: process.env['NODE_ENV'] ?? 'development',
  port: Number.parseInt(process.env['PORT'] ?? '3000', 10),
}
