import type { RequestHandler } from 'express'
import { AppError } from '../utils/AppError.js'

export const requireJson: RequestHandler = (request, _response, next) => {
  if (!request.is('application/json')) {
    next(new AppError(415, 'Content-Type must be application/json'))
    return
  }

  next()
}
