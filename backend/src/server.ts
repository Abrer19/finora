import cors from 'cors'
import dotenv from 'dotenv'
import express from 'express'
import { prisma } from './lib/prisma.js'

dotenv.config()

const app = express()
const port = Number(process.env.PORT) || 5000
const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173'

app.use(cors({ origin: frontendUrl }))
app.use(express.json())

app.get('/api/health', (_request, response) => {
  response.json({
    success: true,
    message: 'Finora backend is running',
  })
})

app.get('/api/health/db', async (_request, response) => {
  try {
    await prisma.$queryRaw`SELECT 1`

    response.status(200).json({
      success: true,
      message: 'Database connected successfully',
    })
  } catch {
    response.status(503).json({
      success: false,
      message: 'Database connection failed',
    })
  }
})

const server = app.listen(port, () => {
  console.log(`Finora backend is running at http://localhost:${port}`)
})

async function shutdown(signal: string) {
  console.log(`${signal} received. Shutting down gracefully.`)

  server.close(async () => {
    await prisma.$disconnect()
    process.exit(0)
  })
}

process.once('SIGINT', () => void shutdown('SIGINT'))
process.once('SIGTERM', () => void shutdown('SIGTERM'))
