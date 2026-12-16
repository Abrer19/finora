import { Router } from 'express'
import { z } from 'zod'
import { createLoginRateLimiter, createRefreshRateLimiter, createRegistrationRateLimiter, createSessionMutationRateLimiter } from '../../middleware/rateLimiter.js'
import { requireTrustedOrigin } from '../../middleware/csrf.js'
import { requireJson } from '../../middleware/requireJson.js'
import { requireAuth } from '../../middleware/requireAuth.js'
import { privateResponse } from '../../middleware/privateResponse.js'
import { validateBody } from '../../middleware/validate.js'
import { login, logout, logoutAll, me, refresh, register, revokeSession, sessions } from './auth.controller.js'
import { loginSchema, registerSchema } from './auth.validation.js'
import { AppError } from '../../utils/AppError.js'

export interface AuthRouterOptions { registrationRateLimitMax?: number; loginRateLimitMax?: number; refreshRateLimitMax?: number }
export function createAuthRouter(options: AuthRouterOptions = {}) {
  const router = Router()
  router.post('/register', createRegistrationRateLimiter(options.registrationRateLimitMax), requireJson, validateBody(registerSchema), register)
  router.post('/login', createLoginRateLimiter(options.loginRateLimitMax), requireTrustedOrigin, requireJson, validateBody(loginSchema), login)
  router.post('/refresh', createRefreshRateLimiter(options.refreshRateLimitMax), requireTrustedOrigin, refresh)
  router.get('/me', privateResponse, requireAuth, me)
  router.post('/logout', privateResponse, createSessionMutationRateLimiter(), requireTrustedOrigin, logout)
  router.post('/logout-all', privateResponse, createSessionMutationRateLimiter(), requireTrustedOrigin, requireAuth, logoutAll)
  router.get('/sessions', privateResponse, requireAuth, sessions)
  router.delete('/sessions/:sessionId', privateResponse, createSessionMutationRateLimiter(), requireTrustedOrigin, requireAuth, (request, _response, next) => {
    const result = z.uuid().safeParse(request.params.sessionId)
    if (!result.success) { next(new AppError(400, 'Invalid session ID')); return }
    next()
  }, revokeSession)
  return router
}
