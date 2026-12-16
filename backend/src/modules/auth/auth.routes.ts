import { Router } from 'express'
import { createRegistrationRateLimiter } from '../../middleware/rateLimiter.js'
import { requireJson } from '../../middleware/requireJson.js'
import { validateBody } from '../../middleware/validate.js'
import { register } from './auth.controller.js'
import { registerSchema } from './auth.validation.js'

export function createAuthRouter(registrationRateLimitMax?: number) {
  const router = Router()
  router.post('/register', createRegistrationRateLimiter(registrationRateLimitMax), requireJson, validateBody(registerSchema), register)
  return router
}
