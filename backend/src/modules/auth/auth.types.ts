import type { z } from 'zod'
import type { registerSchema } from './auth.validation.js'

export type RegisterInput = z.infer<typeof registerSchema>

export interface RegistrationResult {
  user: { id: string; fullName: string; email: string; emailVerified: boolean }
  account: { id: string; name: string; currency: string }
  wallet: { id: string; name: string; openingBalance: string }
}
