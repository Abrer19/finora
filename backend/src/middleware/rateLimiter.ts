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
