import { randomUUID } from 'node:crypto'
import { SignJWT } from 'jose'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import { env } from '../src/config/env.js'
import { prisma } from '../src/lib/prisma.js'
import { accountPermissions } from '../src/middleware/accountPermissions.js'
import { requireAccountPermission } from '../src/middleware/requireAccountRole.js'
import { ACCESS_COOKIE_NAME, REFRESH_COOKIE_NAME } from '../src/utils/cookies.js'
import { hashPassword } from '../src/utils/password.js'
import { hashRefreshToken, signAccessToken } from '../src/utils/token.js'

const app = createApp({ loginRateLimitMax: 1_000, refreshRateLimitMax: 1_000 })
const origin = env.FRONTEND_URL
const password = 'ExampleOnly#Finora2026'
const userIds: string[] = []
const accountIds: string[] = []
let owner: { id: string; email: string; accountId: string }
let other: { id: string; email: string; accountId: string }
let editorAccountId: string
let viewerAccountId: string
let archivedAccountId: string

function cookieValue(response: request.Response, name: string) {
  const cookies = response.headers['set-cookie'] as unknown as string[] | undefined
  return cookies?.find((cookie) => cookie.startsWith(`${name}=`))?.split(';', 1)[0].slice(name.length + 1)
}

function cookie(name: string, value: string) { return `${name}=${value}` }

async function makeUser(label: string) {
  const email = `finora-step11-${label}-${randomUUID()}@example.invalid`.toLowerCase()
  const user = await prisma.user.create({ data: { email, passwordHash: await hashPassword(password), profile: { create: { fullName: `${label} User` } } }, select: { id: true, email: true } })
  userIds.push(user.id)
  const account = await prisma.account.create({ data: { name: `${label} Personal`, type: 'PERSONAL', members: { create: { userId: user.id, role: 'OWNER' } } }, select: { id: true } })
  accountIds.push(account.id)
  return { ...user, accountId: account.id }
}

async function makeAccount(userId: string, role: 'OWNER' | 'EDITOR' | 'VIEWER', archived = false) {
  const account = await prisma.account.create({ data: { name: `${role} ${randomUUID()}`, type: 'PERSONAL', isArchived: archived, members: { create: { userId, role } } }, select: { id: true } })
  accountIds.push(account.id)
  return account.id
}

async function login(email = owner.email, userAgent = 'Mozilla/5.0 (Windows NT 10.0) Edg/120.0') {
  return request(app).post('/api/auth/login').set('Origin', origin).set('User-Agent', userAgent).send({ email, password })
}

async function loginTokens(email = owner.email, userAgent?: string) {
  const response = await login(email, userAgent)
  const access = cookieValue(response, ACCESS_COOKIE_NAME)
  const refresh = cookieValue(response, REFRESH_COOKIE_NAME)
  if (response.status !== 200 || !access || !refresh) throw new Error(`Synthetic login failed with HTTP ${response.status}: ${response.body?.message ?? 'cookies unavailable'}`)
  return { response, access, refresh }
}

beforeAll(async () => {
  if (process.env.CONFIRM_DEVELOPMENT_DATABASE !== 'true') throw new Error('Development database confirmation is required')
  owner = await makeUser('Owner')
  other = await makeUser('Other')
  editorAccountId = await makeAccount(owner.id, 'EDITOR')
  viewerAccountId = await makeAccount(owner.id, 'VIEWER')
  archivedAccountId = await makeAccount(owner.id, 'OWNER', true)
})

afterAll(async () => {
  await prisma.accountMember.deleteMany({ where: { accountId: { in: accountIds } } })
  await prisma.account.deleteMany({ where: { id: { in: accountIds } } })
  await prisma.user.deleteMany({ where: { id: { in: userIds } } })
  await prisma.$disconnect()
})

describe('authentication middleware and current user', () => {
  it('accepts a valid token and returns a safe, no-store current user response', async () => {
    const { access } = await loginTokens()
    const response = await request(app).get('/api/auth/me').set('Cookie', cookie(ACCESS_COOKIE_NAME, access))
    expect(response.status).toBe(200)
    expect(response.headers['cache-control']).toBe('no-store')
    expect(response.body.data.user).toMatchObject({ id: owner.id, email: owner.email, fullName: 'Owner User' })
    expect(JSON.stringify(response.body)).not.toMatch(/passwordHash|tokenHash|finora_access|finora_refresh/)
    expect(response.body.data.user.accounts.some((account: { id: string }) => account.id === owner.accountId)).toBe(true)
    expect(response.body.data.user.accounts.some((account: { id: string }) => account.id === archivedAccountId)).toBe(false)
  })

  it('rejects missing, expired, and invalid-signature tokens', async () => {
    expect((await request(app).get('/api/auth/me')).status).toBe(401)
    const expired = await new SignJWT({ sid: randomUUID() }).setProtectedHeader({ alg: 'HS256' }).setSubject(owner.id).setIssuedAt().setExpirationTime(Math.floor(Date.now() / 1000) - 1).setIssuer(env.JWT_ISSUER).setAudience(env.JWT_AUDIENCE).sign(new TextEncoder().encode(env.JWT_ACCESS_SECRET))
    expect((await request(app).get('/api/auth/me').set('Cookie', cookie(ACCESS_COOKIE_NAME, expired))).status).toBe(401)
    const invalid = await new SignJWT({ sid: randomUUID() }).setProtectedHeader({ alg: 'HS256' }).setSubject(owner.id).setIssuedAt().setExpirationTime('5m').setIssuer(env.JWT_ISSUER).setAudience(env.JWT_AUDIENCE).sign(new TextEncoder().encode('z'.repeat(32)))
    expect((await request(app).get('/api/auth/me').set('Cookie', cookie(ACCESS_COOKIE_NAME, invalid))).status).toBe(401)
  })

  it('rejects revoked, expired, inactive, and mismatched sessions', async () => {
    const revoked = await loginTokens(); const revokedRow = await prisma.refreshToken.findUniqueOrThrow({ where: { tokenHash: hashRefreshToken(revoked.refresh) } })
    await prisma.session.update({ where: { id: revokedRow.sessionId }, data: { revokedAt: new Date() } })
    expect((await request(app).get('/api/auth/me').set('Cookie', cookie(ACCESS_COOKIE_NAME, revoked.access))).status).toBe(401)

    const expired = await loginTokens(); const expiredRow = await prisma.refreshToken.findUniqueOrThrow({ where: { tokenHash: hashRefreshToken(expired.refresh) } })
    await prisma.session.update({ where: { id: expiredRow.sessionId }, data: { expiresAt: new Date(Date.now() - 1000) } })
    expect((await request(app).get('/api/auth/me').set('Cookie', cookie(ACCESS_COOKIE_NAME, expired.access))).status).toBe(401)

    const inactive = await loginTokens(); await prisma.user.update({ where: { id: owner.id }, data: { isActive: false } })
    expect((await request(app).get('/api/auth/me').set('Cookie', cookie(ACCESS_COOKIE_NAME, inactive.access))).status).toBe(401)
    await prisma.user.update({ where: { id: owner.id }, data: { isActive: true } })

    const otherLogin = await loginTokens(other.email); const row = await prisma.refreshToken.findUniqueOrThrow({ where: { tokenHash: hashRefreshToken(otherLogin.refresh) } })
    const mismatch = await signAccessToken({ userId: owner.id, sessionId: row.sessionId })
    expect((await request(app).get('/api/auth/me').set('Cookie', cookie(ACCESS_COOKIE_NAME, mismatch))).status).toBe(401)
  })
})

describe('logout', () => {
  it('revokes the current session and tokens, rejects old access, and is idempotent', async () => {
    const current = await loginTokens(); const second = await loginTokens()
    const row = await prisma.refreshToken.findUniqueOrThrow({ where: { tokenHash: hashRefreshToken(current.refresh) } })
    const cookies = [cookie(ACCESS_COOKIE_NAME, current.access), cookie(REFRESH_COOKIE_NAME, current.refresh)]
    const first = await request(app).post('/api/auth/logout').set('Origin', origin).set('Cookie', cookies)
    expect(first.status).toBe(200)
    expect((await prisma.session.findUniqueOrThrow({ where: { id: row.sessionId } })).revokedAt).not.toBeNull()
    expect((await prisma.refreshToken.findUniqueOrThrow({ where: { tokenHash: hashRefreshToken(current.refresh) } })).revokedAt).not.toBeNull()
    expect((await request(app).get('/api/auth/me').set('Cookie', cookie(ACCESS_COOKIE_NAME, current.access))).status).toBe(401)
    expect((await request(app).post('/api/auth/logout').set('Origin', origin).set('Cookie', cookies)).status).toBe(200)
    expect((await request(app).get('/api/auth/me').set('Cookie', cookie(ACCESS_COOKIE_NAME, second.access))).status).toBe(200)
  })

  it('logs out using a valid refresh token when access is expired', async () => {
    const current = await loginTokens(); const row = await prisma.refreshToken.findUniqueOrThrow({ where: { tokenHash: hashRefreshToken(current.refresh) } })
    const expired = await new SignJWT({ sid: row.sessionId }).setProtectedHeader({ alg: 'HS256' }).setSubject(owner.id).setIssuedAt().setExpirationTime(Math.floor(Date.now() / 1000) - 1).setIssuer(env.JWT_ISSUER).setAudience(env.JWT_AUDIENCE).sign(new TextEncoder().encode(env.JWT_ACCESS_SECRET))
    const response = await request(app).post('/api/auth/logout').set('Origin', origin).set('Cookie', [cookie(ACCESS_COOKIE_NAME, expired), cookie(REFRESH_COOKIE_NAME, current.refresh)])
    expect(response.status).toBe(200)
    expect((await prisma.session.findUniqueOrThrow({ where: { id: row.sessionId } })).revokedAt).not.toBeNull()
  })

  it('logout-all revokes only the authenticated user sessions', async () => {
    const first = await loginTokens(); await loginTokens(); const unrelated = await loginTokens(other.email)
    const response = await request(app).post('/api/auth/logout-all').set('Origin', origin).set('Cookie', cookie(ACCESS_COOKIE_NAME, first.access))
    expect(response.status).toBe(200)
    expect(await prisma.session.count({ where: { userId: owner.id, revokedAt: null, expiresAt: { gt: new Date() } } })).toBe(0)
    expect((await request(app).get('/api/auth/me').set('Cookie', cookie(ACCESS_COOKIE_NAME, unrelated.access))).status).toBe(200)
  })

  it('requires a trusted origin for logout operations', async () => {
    const current = await loginTokens()
    expect((await request(app).post('/api/auth/logout').set('Cookie', cookie(ACCESS_COOKIE_NAME, current.access))).status).toBe(403)
    expect((await request(app).post('/api/auth/logout-all').set('Origin', 'https://evil.example').set('Cookie', cookie(ACCESS_COOKIE_NAME, current.access))).status).toBe(403)
  })

  it('leaves the session revoked after concurrent refresh and logout', async () => {
    const current = await loginTokens(); const row = await prisma.refreshToken.findUniqueOrThrow({ where: { tokenHash: hashRefreshToken(current.refresh) } })
    const cookies = [cookie(ACCESS_COOKIE_NAME, current.access), cookie(REFRESH_COOKIE_NAME, current.refresh)]
    const [refreshResponse, logoutResponse] = await Promise.all([
      request(app).post('/api/auth/refresh').set('Origin', origin).set('Cookie', cookie(REFRESH_COOKIE_NAME, current.refresh)),
      request(app).post('/api/auth/logout').set('Origin', origin).set('Cookie', cookies),
    ])
    expect([200, 401]).toContain(refreshResponse.status)
    expect(logoutResponse.status).toBe(200)
    expect((await prisma.session.findUniqueOrThrow({ where: { id: row.sessionId } })).revokedAt).not.toBeNull()
  })
})

describe('active session management', () => {
  it('lists active sessions, identifies current, and hides expired/revoked sessions', async () => {
    const current = await loginTokens(owner.email, 'Mozilla/5.0 (Windows NT 10.0) Edg/120.0')
    const expired = await loginTokens(); const revoked = await loginTokens()
    const expiredRow = await prisma.refreshToken.findUniqueOrThrow({ where: { tokenHash: hashRefreshToken(expired.refresh) } })
    const revokedRow = await prisma.refreshToken.findUniqueOrThrow({ where: { tokenHash: hashRefreshToken(revoked.refresh) } })
    await prisma.session.update({ where: { id: expiredRow.sessionId }, data: { expiresAt: new Date(Date.now() - 1000) } })
    await prisma.session.update({ where: { id: revokedRow.sessionId }, data: { revokedAt: new Date() } })
    const response = await request(app).get('/api/auth/sessions').set('Cookie', cookie(ACCESS_COOKIE_NAME, current.access))
    expect(response.status).toBe(200)
    expect(response.body.data.sessions.some((session: { isCurrent: boolean; device: string }) => session.isCurrent && session.device === 'Edge on Windows')).toBe(true)
    expect(response.body.data.sessions.some((session: { id: string }) => [expiredRow.sessionId, revokedRow.sessionId].includes(session.id))).toBe(false)
  })

  it('revokes another owned session but not another user session', async () => {
    const current = await loginTokens(); const remote = await loginTokens(); const stranger = await loginTokens(other.email)
    const remoteRow = await prisma.refreshToken.findUniqueOrThrow({ where: { tokenHash: hashRefreshToken(remote.refresh) } })
    const strangerRow = await prisma.refreshToken.findUniqueOrThrow({ where: { tokenHash: hashRefreshToken(stranger.refresh) } })
    expect((await request(app).delete(`/api/auth/sessions/${remoteRow.sessionId}`).set('Origin', origin).set('Cookie', cookie(ACCESS_COOKIE_NAME, current.access))).status).toBe(200)
    expect((await request(app).get('/api/auth/me').set('Cookie', cookie(ACCESS_COOKIE_NAME, remote.access))).status).toBe(401)
    expect((await request(app).delete(`/api/auth/sessions/${strangerRow.sessionId}`).set('Origin', origin).set('Cookie', cookie(ACCESS_COOKIE_NAME, current.access))).status).toBe(404)
    expect((await request(app).delete('/api/auth/sessions/not-a-uuid').set('Origin', origin).set('Cookie', cookie(ACCESS_COOKIE_NAME, current.access))).status).toBe(400)
  })
})

describe('account authorization', () => {
  it.each([['OWNER', () => owner.accountId], ['EDITOR', () => editorAccountId], ['VIEWER', () => viewerAccountId]])('%s can view an active member account', async (role, getAccountId) => {
    const current = await loginTokens()
    const response = await request(app).get(`/api/accounts/${getAccountId()}`).set('Cookie', cookie(ACCESS_COOKIE_NAME, current.access))
    expect(response.status).toBe(200)
    expect(response.body.data.account.role).toBe(role)
  })

  it('centralizes role permissions', () => {
    expect(accountPermissions.OWNER.has('MANAGE_MEMBERS')).toBe(true)
    expect(accountPermissions.EDITOR.has('MANAGE_TRANSACTIONS')).toBe(true)
    expect(accountPermissions.EDITOR.has('MANAGE_MEMBERS')).toBe(false)
    expect(accountPermissions.VIEWER.has('VIEW')).toBe(true)
    expect(accountPermissions.VIEWER.has('MANAGE_TRANSACTIONS')).toBe(false)
  })

  it('returns a 403 error when middleware permission is insufficient', () => {
    const middleware = requireAccountPermission('MANAGE_MEMBERS')
    let received: unknown
    middleware({ account: { id: randomUUID(), name: 'Read only', type: 'PERSONAL', currency: 'BDT', role: 'VIEWER' } } as never, {} as never, (error?: unknown) => { received = error })
    expect(received).toMatchObject({ statusCode: 403, message: 'Insufficient account permission' })
  })

  it('rejects non-members, cross-account access, archived accounts, invalid IDs, and role injection', async () => {
    const current = await loginTokens()
    expect((await request(app).get(`/api/accounts/${other.accountId}`).set('Cookie', cookie(ACCESS_COOKIE_NAME, current.access))).status).toBe(404)
    expect((await request(app).get(`/api/accounts/${archivedAccountId}`).set('Cookie', cookie(ACCESS_COOKIE_NAME, current.access))).status).toBe(404)
    expect((await request(app).get('/api/accounts/not-a-uuid').set('Cookie', cookie(ACCESS_COOKIE_NAME, current.access))).status).toBe(400)
    const injected = await request(app).get(`/api/accounts/${viewerAccountId}?role=OWNER`).set('Cookie', cookie(ACCESS_COOKIE_NAME, current.access)).send({ role: 'OWNER' })
    expect(injected.status).toBe(200)
    expect(injected.body.data.account.role).toBe('VIEWER')
  })
})
