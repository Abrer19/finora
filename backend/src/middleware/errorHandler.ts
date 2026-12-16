import type { ErrorRequestHandler } from 'express'
import { Prisma } from '../generated/prisma/client.js'
import { AppError } from '../utils/AppError.js'

type BodyParserError = SyntaxError & {
  status?: number
  type?: string
  body?: unknown
}

export const errorHandler: ErrorRequestHandler = (error: unknown, _request, response, _next) => {
  if (error instanceof AppError) {
    response.status(error.statusCode).json({
      success: false,
      message: error.message,
      ...(error.errors ? { errors: error.errors } : {}),
    })
    return
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    response.status(409).json({
      success: false,
      message: 'Unable to register with the provided details',
    })
    return
  }

  const bodyParserError = error as BodyParserError

  if (bodyParserError.type === 'entity.too.large') {
    response.status(413).json({
      success: false,
      message: 'Request body is too large',
    })
    return
  }

  if (bodyParserError instanceof SyntaxError && bodyParserError.status === 400 && 'body' in bodyParserError) {
    response.status(400).json({
      success: false,
      message: 'Malformed JSON request body',
    })
    return
  }

  response.status(500).json({
    success: false,
    message: 'An unexpected internal server error occurred',
  })
}
