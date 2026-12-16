import type { z } from 'zod'
import type { loginSchema, registerSchema } from './auth.validation.js'

export type RegisterInput = z.infer<typeof registerSchema>
export type LoginInput = z.infer<typeof loginSchema>

export interface SafeUser { id: string; fullName: string; email: string; emailVerified: boolean }

export interface RegistrationResult {
  user: { id: string; fullName: string; email: string; emailVerified: boolean }
  account: { id: string; name: string; currency: string }
  wallet: { id: string; name: string; openingBalance: string }
}
