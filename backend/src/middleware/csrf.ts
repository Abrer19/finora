import type { RequestHandler } from 'express'
import { env } from '../config/env.js'

export const requireTrustedOrigin: RequestHandler = (request, response, next) => {
  const origin = request.get('origin')
  if (origin !== env.FRONTEND_URL) {
    response.status(403).json({ success: false, message: 'Request origin is not allowed' })
    return
  }
  next()
}
