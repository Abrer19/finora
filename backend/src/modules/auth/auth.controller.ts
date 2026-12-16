import type { RequestHandler } from 'express'
import { registerUser } from './auth.service.js'
import type { RegisterInput } from './auth.types.js'

export const register: RequestHandler = async (request, response, next) => {
  try {
    const result = await registerUser(request.body as RegisterInput)
    response.status(201).json({ success: true, message: 'Registration successful', data: result })
  } catch (error) {
    next(error)
  }
}
