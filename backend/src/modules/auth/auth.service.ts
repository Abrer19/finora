import { Prisma } from '../../generated/prisma/client.js'
import { prisma } from '../../lib/prisma.js'
import { AppError } from '../../utils/AppError.js'
import { hashPassword, verifyPassword } from '../../utils/password.js'
import { generateRefreshToken, hashRefreshToken, signAccessToken, verifyAccessToken } from '../../utils/token.js'
import { env } from '../../config/env.js'
import type { LoginInput, RegisterInput, RegistrationResult, SafeUser } from './auth.types.js'

type RegistrationTransaction = Pick<Prisma.TransactionClient, 'user' | 'profile' | 'account' | 'accountMember' | 'wallet'>

export interface RegistrationDatabase {
  user: Pick<typeof prisma.user, 'findUnique'>
  $transaction<T>(operation: (transaction: RegistrationTransaction) => Promise<T>): Promise<T>
}

interface RegistrationDependencies {
  database?: RegistrationDatabase
  passwordHasher?: (password: string) => Promise<string>
}

const conflictMessage = 'Unable to register with the provided details'
const invalidCredentialsMessage = 'Invalid email or password'
const dummyPasswordHash = hashPassword('Finora timing equalization password only')

export async function registerUser(input: RegisterInput, dependencies: RegistrationDependencies = {}): Promise<RegistrationResult> {
  const database: RegistrationDatabase = dependencies.database ?? prisma
  const passwordHasher = dependencies.passwordHasher ?? hashPassword

  const existingUser = await database.user.findUnique({ where: { email: input.email }, select: { id: true } })
  if (existingUser) throw new AppError(409, conflictMessage)

  const passwordHash = await passwordHasher(input.password)

  try {
    return await database.$transaction(async (transaction: RegistrationTransaction) => {
      const user = await transaction.user.create({
        data: { email: input.email, passwordHash, isActive: true, emailVerified: false },
        select: { id: true, email: true, emailVerified: true },
      })
      const profile = await transaction.profile.create({
        data: { userId: user.id, fullName: input.fullName, timezone: 'Asia/Dhaka' },
        select: { fullName: true },
      })
      const account = await transaction.account.create({
        data: { name: 'Personal', type: 'PERSONAL', currency: 'BDT' },
        select: { id: true, name: true, currency: true },
      })
      await transaction.accountMember.create({
        data: { userId: user.id, accountId: account.id, role: 'OWNER' },
        select: { id: true },
      })
      const wallet = await transaction.wallet.create({
        data: { accountId: account.id, name: 'Cash', type: 'CASH', openingBalance: '0.00' },
        select: { id: true, name: true, openingBalance: true },
      })

      return {
        user: { ...user, fullName: profile.fullName },
        account,
        wallet: { ...wallet, openingBalance: wallet.openingBalance.toFixed(2) },
      }
    })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new AppError(409, conflictMessage)
    }
    throw error
  }
}

interface IssuedAuthentication { user: SafeUser; accessToken: string; refreshToken: string; sessionExpiresAt: Date }
interface LoginDependencies { afterSessionCreated?: () => Promise<void> }

export async function loginUser(input: LoginInput, userAgent?: string, dependencies: LoginDependencies = {}): Promise<IssuedAuthentication> {
  const user = await prisma.user.findUnique({
    where: { email: input.email },
    select: { id: true, email: true, passwordHash: true, isActive: true, emailVerified: true, profile: { select: { fullName: true } } },
  })
  const passwordMatches = await verifyPassword(user?.passwordHash ?? await dummyPasswordHash, input.password)
  if (!user || !passwordMatches) throw new AppError(401, invalidCredentialsMessage)
  if (!user.isActive) throw new AppError(401, invalidCredentialsMessage)
  if (!user.profile) throw new AppError(500, 'User profile is unavailable')

  const refreshToken = generateRefreshToken()
  const tokenHash = hashRefreshToken(refreshToken)
  const sessionExpiresAt = new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000)
  const session = await prisma.$transaction(async (transaction) => {
    const created = await transaction.session.create({
      data: { userId: user.id, userAgent: userAgent?.slice(0, 512), expiresAt: sessionExpiresAt }, select: { id: true },
    })
    await dependencies.afterSessionCreated?.()
    await transaction.refreshToken.create({ data: { sessionId: created.id, tokenHash, expiresAt: sessionExpiresAt } })
    return created
  })
  const accessToken = await signAccessToken({ userId: user.id, sessionId: session.id })
  return { user: { id: user.id, fullName: user.profile.fullName, email: user.email, emailVerified: user.emailVerified }, accessToken, refreshToken, sessionExpiresAt }
}

type RefreshOutcome =
  | { kind: 'success'; userId: string; sessionId: string; refreshToken: string; sessionExpiresAt: Date }
  | { kind: 'invalid'; clearCookies: boolean; message: string }

export async function refreshAuthentication(presentedToken: string): Promise<Omit<IssuedAuthentication, 'user'>> {
  const tokenHash = hashRefreshToken(presentedToken)
  const replacementToken = generateRefreshToken()
  const replacementHash = hashRefreshToken(replacementToken)
  const now = new Date()

  const outcome = await prisma.$transaction(async (transaction): Promise<RefreshOutcome> => {
    const stored = await transaction.refreshToken.findUnique({
      where: { tokenHash },
      include: { session: { include: { user: { select: { id: true, isActive: true } } } } },
    })
    if (!stored) return { kind: 'invalid', clearCookies: true, message: 'Invalid refresh token' }

    if (stored.usedAt || stored.revokedAt) {
      await transaction.session.updateMany({ where: { id: stored.sessionId, revokedAt: null }, data: { revokedAt: now } })
      await transaction.refreshToken.updateMany({ where: { sessionId: stored.sessionId, revokedAt: null }, data: { revokedAt: now } })
      return { kind: 'invalid', clearCookies: true, message: 'Refresh token reuse detected' }
    }
    const session = stored.session
    if (stored.expiresAt <= now || session.expiresAt <= now || session.revokedAt || !session.user.isActive) {
      await transaction.session.updateMany({ where: { id: session.id, revokedAt: null }, data: { revokedAt: now } })
      await transaction.refreshToken.updateMany({ where: { sessionId: session.id, revokedAt: null }, data: { revokedAt: now } })
      return { kind: 'invalid', clearCookies: true, message: 'Refresh session is no longer valid' }
    }

    const consumed = await transaction.refreshToken.updateMany({
      where: { id: stored.id, usedAt: null, revokedAt: null }, data: { usedAt: now },
    })
    if (consumed.count !== 1) {
      await transaction.session.updateMany({ where: { id: session.id, revokedAt: null }, data: { revokedAt: now } })
      await transaction.refreshToken.updateMany({ where: { sessionId: session.id, revokedAt: null }, data: { revokedAt: now } })
      return { kind: 'invalid', clearCookies: true, message: 'Refresh token reuse detected' }
    }
    await transaction.refreshToken.create({ data: { sessionId: session.id, tokenHash: replacementHash, expiresAt: session.expiresAt } })
    await transaction.session.update({ where: { id: session.id }, data: { lastUsedAt: now } })
    return { kind: 'success', userId: session.user.id, sessionId: session.id, refreshToken: replacementToken, sessionExpiresAt: session.expiresAt }
  })

  if (outcome.kind === 'invalid') {
    const error = new AppError(401, outcome.message) as AppError & { clearAuthCookies?: boolean }
    error.clearAuthCookies = outcome.clearCookies
    throw error
  }
  const accessToken = await signAccessToken({ userId: outcome.userId, sessionId: outcome.sessionId })
  return { accessToken, refreshToken: outcome.refreshToken, sessionExpiresAt: outcome.sessionExpiresAt }
}

export async function getCurrentUser(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true, email: true, emailVerified: true,
      profile: { select: { fullName: true, avatarUrl: true, timezone: true } },
      memberships: {
        where: { account: { isArchived: false } }, orderBy: { joinedAt: 'asc' },
        select: { role: true, account: { select: { id: true, name: true, type: true, currency: true } } },
      },
    },
  })
  if (!user || !user.profile) throw new AppError(401, 'Authentication required')
  return {
    id: user.id, email: user.email, fullName: user.profile.fullName, emailVerified: user.emailVerified,
    profile: { avatarUrl: user.profile.avatarUrl, timezone: user.profile.timezone },
    accounts: user.memberships.map(({ role, account }) => ({ ...account, role })),
  }
}

async function revokeSession(sessionId: string, userId?: string) {
  const now = new Date()
  return prisma.$transaction(async (transaction) => {
    const changed = await transaction.session.updateMany({
      where: { id: sessionId, ...(userId ? { userId } : {}), revokedAt: null }, data: { revokedAt: now },
    })
    if (changed.count > 0) await transaction.refreshToken.updateMany({ where: { sessionId, revokedAt: null }, data: { revokedAt: now } })
    return changed.count > 0
  })
}

export async function logoutCurrentSession(accessToken?: string, refreshToken?: string) {
  let sessionId: string | undefined
  if (accessToken) sessionId = await verifyAccessToken(accessToken).then((claims) => claims.sessionId).catch(() => undefined)
  if (!sessionId && refreshToken) {
    const stored = await prisma.refreshToken.findUnique({ where: { tokenHash: hashRefreshToken(refreshToken) }, select: { sessionId: true } })
    sessionId = stored?.sessionId
  }
  if (sessionId) await revokeSession(sessionId)
}

export async function logoutAllSessions(userId: string) {
  const now = new Date()
  await prisma.$transaction(async (transaction) => {
    const sessions = await transaction.session.findMany({ where: { userId }, select: { id: true } })
    const ids = sessions.map(({ id }) => id)
    await transaction.session.updateMany({ where: { id: { in: ids }, revokedAt: null }, data: { revokedAt: now } })
    await transaction.refreshToken.updateMany({ where: { sessionId: { in: ids }, revokedAt: null }, data: { revokedAt: now } })
  })
}

function deviceDescription(userAgent: string | null) {
  if (!userAgent) return 'Unknown device'
  const browser = /Edg\//.test(userAgent) ? 'Edge' : /Firefox\//.test(userAgent) ? 'Firefox' : /Chrome\//.test(userAgent) ? 'Chrome' : /Safari\//.test(userAgent) ? 'Safari' : 'Browser'
  const platform = /Windows/.test(userAgent) ? 'Windows' : /Android/.test(userAgent) ? 'Android' : /iPhone|iPad/.test(userAgent) ? 'iOS' : /Mac OS/.test(userAgent) ? 'macOS' : /Linux/.test(userAgent) ? 'Linux' : 'Unknown OS'
  return `${browser} on ${platform}`
}

export async function listActiveSessions(userId: string, currentSessionId: string) {
  const sessions = await prisma.session.findMany({
    where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { lastUsedAt: 'desc' },
    select: { id: true, userAgent: true, createdAt: true, lastUsedAt: true, expiresAt: true },
  })
  return sessions.map(({ userAgent, ...session }) => ({ ...session, device: deviceDescription(userAgent), isCurrent: session.id === currentSessionId }))
}

export async function revokeOwnedSession(userId: string, sessionId: string) {
  const revoked = await revokeSession(sessionId, userId)
  if (!revoked) throw new AppError(404, 'Session not found')
}
