import type { RequestHandler } from 'express'

export const privateResponse: RequestHandler = (_request, response, next) => {
  response.set('Cache-Control', 'no-store')
  response.set('Pragma', 'no-cache')
  next()
}
