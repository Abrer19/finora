import type { NextFunction, Request, Response } from 'express'
import type { ZodType } from 'zod'
import { AppError } from '../utils/AppError.js'

export function validateBody(schema: ZodType) {
  return (request: Request, _response: Response, next: NextFunction) => {
    const result = schema.safeParse(request.body)

    if (!result.success) {
      const errors: Record<string, string[]> = {}

      for (const issue of result.error.issues) {
        const field = issue.path[0]?.toString() ?? '_root'
        errors[field] ??= []
        errors[field].push(issue.message)
      }

      next(new AppError(400, 'Validation failed', errors))
      return
    }

    request.body = result.data
    next()
  }
}
