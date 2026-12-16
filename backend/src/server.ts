import 'dotenv/config'
import { app } from './app.js'
import { prisma } from './lib/prisma.js'

const port = Number(process.env.PORT) || 5000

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
