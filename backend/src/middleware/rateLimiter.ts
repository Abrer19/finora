import { rateLimit } from 'express-rate-limit'

export function createRegistrationRateLimiter(max = 5) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: max,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_request, response) => {
      response.status(429).json({
        success: false,
        message: 'Too many registration attempts. Please try again later.',
      })
    },
  })
}

function authLimiter(max: number, message: string) {
  return rateLimit({ windowMs: 15 * 60 * 1000, limit: max, standardHeaders: 'draft-8', legacyHeaders: false,
    handler: (_request, response) => { response.status(429).json({ success: false, message }) },
  })
}

export const createLoginRateLimiter = (max = 10) => authLimiter(max, 'Too many login attempts. Please try again later.')
export const createRefreshRateLimiter = (max = 30) => authLimiter(max, 'Too many refresh attempts. Please try again later.')
export const createSessionMutationRateLimiter = (max = 30) => authLimiter(max, 'Too many session management attempts. Please try again later.')
