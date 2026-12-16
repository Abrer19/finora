import cors from 'cors'
import express from 'express'
import { prisma } from './lib/prisma.js'
import { errorHandler } from './middleware/errorHandler.js'
import { notFound } from './middleware/notFound.js'
import { createAuthRouter } from './modules/auth/auth.routes.js'

interface AppOptions { registrationRateLimitMax?: number }

export function createApp(options: AppOptions = {}) {
  const app = express()
  const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173'

  app.use(cors({ origin: frontendUrl }))
  app.use(express.json({ limit: '16kb' }))

  app.get('/api/health', (_request, response) => {
    response.json({ success: true, message: 'Finora backend is running' })
  })
  app.get('/api/health/db', async (_request, response) => {
    try {
      await prisma.$queryRaw`SELECT 1`
      response.status(200).json({ success: true, message: 'Database connected successfully' })
    } catch {
      response.status(503).json({ success: false, message: 'Database connection failed' })
    }
  })

  app.use('/api/auth', createAuthRouter(options.registrationRateLimitMax))
  app.use(notFound)
  app.use(errorHandler)
  return app
}

export const app = createApp()
