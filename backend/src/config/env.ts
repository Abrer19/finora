import 'dotenv/config'
import { z } from 'zod'

const exampleSecret = 'replace-with-at-least-32-random-bytes'

const environmentSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  FRONTEND_URL: z.url(),
  JWT_ACCESS_SECRET: z.string().refine(
    (secret) => Buffer.byteLength(secret, 'utf8') >= 32 && secret !== exampleSecret,
    'JWT_ACCESS_SECRET must contain at least 32 random bytes and must not be the example placeholder',
  ),
  JWT_ACCESS_EXPIRES_IN: z.literal('15m'),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().max(30).refine(
    (days) => days === 7,
    'REFRESH_TOKEN_TTL_DAYS must be 7',
  ),
  JWT_ISSUER: z.string().min(1),
  JWT_AUDIENCE: z.string().min(1),
})

const result = environmentSchema.safeParse(process.env)

if (!result.success) {
  const invalidNames = result.error.issues.map((issue) => issue.path.join('.')).join(', ')
  throw new Error(`Invalid authentication environment configuration: ${invalidNames}`)
}

export const env = result.data
