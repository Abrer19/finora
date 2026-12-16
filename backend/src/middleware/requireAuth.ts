import type { RequestHandler } from 'express'
import { prisma } from '../lib/prisma.js'
import { ACCESS_COOKIE_NAME } from '../utils/cookies.js'
import { AppError } from '../utils/AppError.js'
import { verifyAccessToken } from '../utils/token.js'

const authenticationError = () => new AppError(401, 'Authentication required')

export const requireAuth: RequestHandler = async (request, _response, next) => {
  try {
    const token = request.cookies?.[ACCESS_COOKIE_NAME] as string | undefined
    if (!token) throw authenticationError()
    const claims = await verifyAccessToken(token).catch(() => { throw authenticationError() })
    const session = await prisma.session.findUnique({
      where: { id: claims.sessionId },
      select: { id: true, userId: true, expiresAt: true, revokedAt: true, user: { select: { id: true, isActive: true } } },
    })
    const now = new Date()
    if (!session || session.userId !== claims.userId || session.user.id !== claims.userId || session.revokedAt || session.expiresAt <= now || !session.user.isActive) {
      throw authenticationError()
    }
    request.auth = { userId: claims.userId, sessionId: claims.sessionId }
    next()
  } catch (error) { next(error) }
}
