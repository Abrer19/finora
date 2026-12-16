import { randomUUID } from 'node:crypto'
import { SignJWT } from 'jose'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { env } from '../src/config/env.js'
import { createApp } from '../src/app.js'
import { prisma } from '../src/lib/prisma.js'
import { ACCESS_COOKIE_NAME, REFRESH_COOKIE_NAME } from '../src/utils/cookies.js'
import { hashPassword } from '../src/utils/password.js'
import { hashRefreshToken, signAccessToken, verifyAccessToken } from '../src/utils/token.js'
import { loginUser } from '../src/modules/auth/auth.service.js'

const origin = env.FRONTEND_URL
const password = 'ExampleOnly#Finora2026'
const emails: string[] = []
const app = createApp({ registrationRateLimitMax: 1_000, loginRateLimitMax: 1_000, refreshRateLimitMax: 1_000 })
let activeEmail: string
let inactiveEmail: string

function cookieValue(response: request.Response, name: string) {
  const headers = response.headers['set-cookie'] as unknown as string[] | undefined
  const cookie = headers?.find((value) => value.startsWith(`${name}=`))
  return cookie?.split(';', 1)[0].slice(name.length + 1)
}

async function createUser(active = true) {
  const email = `finora-auth-${randomUUID()}@example.invalid`
  emails.push(email)
  await prisma.user.create({ data: { email, passwordHash: await hashPassword(password), isActive: active, profile: { create: { fullName: active ? 'Active User' : 'Inactive User' } } } })
  return email
}

async function login(email = activeEmail, target = app) {
  return request(target).post('/api/auth/login').set('Origin', origin).send({ email, password })
}

beforeAll(async () => {
  if (process.env.CONFIRM_DEVELOPMENT_DATABASE !== 'true') throw new Error('Development database confirmation is required')
  activeEmail = await createUser(true)
  inactiveEmail = await createUser(false)
})

afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: { in: emails } } })
  await prisma.$disconnect()
})

describe('login validation and security', () => {
  it('logs in and returns only the safe profile', async () => {
    const response = await login()
    expect(response.status).toBe(200)
    expect(response.body).toMatchObject({ success: true, message: 'Login successful', data: { user: { email: activeEmail, fullName: 'Active User', emailVerified: false } } })
    expect(JSON.stringify(response.body)).not.toMatch(/password|token/i)
  })

  it.each([
    ['unknown email', () => ({ email: `missing-${randomUUID()}@example.invalid`, password }), 401],
    ['incorrect password', () => ({ email: activeEmail, password: 'incorrect password' }), 401],
    ['inactive user', () => ({ email: inactiveEmail, password }), 401],
    ['missing email', () => ({ password }), 400],
    ['missing password', () => ({ email: activeEmail }), 400],
    ['invalid body', () => ({ email: activeEmail, password, admin: true }), 400],
  ])('rejects %s', async (_name, makeBody, status) => {
    const body = makeBody()
    const response = await request(app).post('/api/auth/login').set('Origin', origin).send(body)
    expect(response.status).toBe(status)
    if (status === 401) expect(response.body.message).toBe('Invalid email or password')
  })

  it('rate limits login attempts', async () => {
    const limited = createApp({ loginRateLimitMax: 1 })
    await request(limited).post('/api/auth/login').set('Origin', origin).send({})
    expect((await request(limited).post('/api/auth/login').set('Origin', origin).send({})).status).toBe(429)
  })

  it('rejects missing and untrusted origins for login and refresh', async () => {
    expect((await request(app).post('/api/auth/login').send({ email: activeEmail, password })).status).toBe(403)
    expect((await request(app).post('/api/auth/refresh').set('Origin', 'https://evil.example')).status).toBe(403)
  })

  it('sets scoped HttpOnly access and refresh cookies without JSON tokens', async () => {
    const response = await login()
    const cookies = response.headers['set-cookie'] as unknown as string[]
    expect(cookies.find((cookie) => cookie.startsWith(`${ACCESS_COOKIE_NAME}=`))).toMatch(/HttpOnly.*SameSite=Strict/)
    expect(cookies.find((cookie) => cookie.startsWith(`${ACCESS_COOKIE_NAME}=`))).toContain('Path=/api')
    expect(cookies.find((cookie) => cookie.startsWith(`${REFRESH_COOKIE_NAME}=`))).toContain('Path=/api/auth')
    expect(response.body.data.accessToken).toBeUndefined()
  })

  it('stores only the refresh-token hash and supports independent device sessions', async () => {
    const first = await login(); const second = await login()
    const user = await prisma.user.findUniqueOrThrow({ where: { email: activeEmail }, include: { sessions: { include: { refreshTokens: true } } } })
    expect(user.sessions.length).toBeGreaterThanOrEqual(2)
    const plaintext = cookieValue(first, REFRESH_COOKIE_NAME)!
    expect(user.sessions.flatMap((session) => session.refreshTokens).some((token) => token.tokenHash === plaintext)).toBe(false)
    expect(user.sessions.flatMap((session) => session.refreshTokens).some((token) => token.tokenHash === hashRefreshToken(plaintext))).toBe(true)
    expect(cookieValue(first, REFRESH_COOKIE_NAME)).not.toBe(cookieValue(second, REFRESH_COOKIE_NAME))
  })

  it('rolls back the session when login issuance fails partway through', async () => {
    const user = await prisma.user.findUniqueOrThrow({ where: { email: activeEmail }, select: { id: true } })
    const before = await prisma.session.count({ where: { userId: user.id } })
    await expect(loginUser({ email: activeEmail, password }, undefined, {
      afterSessionCreated: async () => { throw new Error('Synthetic token persistence failure') },
    })).rejects.toThrow('Synthetic token persistence failure')
    await expect(prisma.session.count({ where: { userId: user.id } })).resolves.toBe(before)
  })
})

describe('access tokens', () => {
  it('signs and verifies required claims', async () => {
    const claims = { userId: randomUUID(), sessionId: randomUUID() }
    await expect(verifyAccessToken(await signAccessToken(claims))).resolves.toEqual(claims)
  })

  it.each([
    ['expired', { exp: Math.floor(Date.now() / 1000) - 1, iss: env.JWT_ISSUER, aud: env.JWT_AUDIENCE }],
    ['wrong issuer', { exp: Math.floor(Date.now() / 1000) + 60, iss: 'wrong', aud: env.JWT_AUDIENCE }],
    ['wrong audience', { exp: Math.floor(Date.now() / 1000) + 60, iss: env.JWT_ISSUER, aud: 'wrong' }],
  ])('rejects %s tokens', async (_name, values) => {
    const token = await new SignJWT({ sid: randomUUID() }).setProtectedHeader({ alg: 'HS256' }).setSubject(randomUUID()).setIssuedAt().setExpirationTime(values.exp).setIssuer(values.iss).setAudience(values.aud).sign(new TextEncoder().encode(env.JWT_ACCESS_SECRET))
    await expect(verifyAccessToken(token)).rejects.toMatchObject({ statusCode: 401 })
  })

  it('rejects an invalid signature', async () => {
    const token = await new SignJWT({ sid: randomUUID() }).setProtectedHeader({ alg: 'HS256' }).setSubject(randomUUID()).setIssuedAt().setExpirationTime('1m').setIssuer(env.JWT_ISSUER).setAudience(env.JWT_AUDIENCE).sign(new TextEncoder().encode('x'.repeat(32)))
    await expect(verifyAccessToken(token)).rejects.toMatchObject({ statusCode: 401 })
  })
})

describe('refresh rotation and session rules', () => {
  it('refreshes successfully, rotates once, and preserves absolute expiration', async () => {
    const loggedIn = await login()
    const oldToken = cookieValue(loggedIn, REFRESH_COOKIE_NAME)!
    const before = await prisma.refreshToken.findUniqueOrThrow({ where: { tokenHash: hashRefreshToken(oldToken) }, include: { session: true } })
    const refreshed = await request(app).post('/api/auth/refresh').set('Origin', origin).set('Cookie', `${REFRESH_COOKIE_NAME}=${oldToken}`)
    expect(refreshed.status).toBe(200)
    const newToken = cookieValue(refreshed, REFRESH_COOKIE_NAME)!
    expect(newToken).not.toBe(oldToken)
    expect((await prisma.refreshToken.findUniqueOrThrow({ where: { tokenHash: hashRefreshToken(oldToken) } })).usedAt).not.toBeNull()
    expect((await prisma.refreshToken.findUniqueOrThrow({ where: { tokenHash: hashRefreshToken(newToken) } })).expiresAt).toEqual(before.session.expiresAt)
  })

  it('rejects a missing refresh token', async () => {
    expect((await request(app).post('/api/auth/refresh').set('Origin', origin)).status).toBe(401)
  })

  it('detects reuse and commits session revocation', async () => {
    const loggedIn = await login(); const token = cookieValue(loggedIn, REFRESH_COOKIE_NAME)!
    await request(app).post('/api/auth/refresh').set('Origin', origin).set('Cookie', `${REFRESH_COOKIE_NAME}=${token}`)
    const replay = await request(app).post('/api/auth/refresh').set('Origin', origin).set('Cookie', `${REFRESH_COOKIE_NAME}=${token}`)
    expect(replay.status).toBe(401)
    const stored = await prisma.refreshToken.findUniqueOrThrow({ where: { tokenHash: hashRefreshToken(token) }, include: { session: true } })
    expect(stored.session.revokedAt).not.toBeNull()
    expect(replay.headers['set-cookie']).toBeDefined()
  })

  it('rejects expired tokens and revoked sessions', async () => {
    const expiredLogin = await login(); const expired = cookieValue(expiredLogin, REFRESH_COOKIE_NAME)!
    await prisma.refreshToken.update({ where: { tokenHash: hashRefreshToken(expired) }, data: { expiresAt: new Date(Date.now() - 1000) } })
    expect((await request(app).post('/api/auth/refresh').set('Origin', origin).set('Cookie', `${REFRESH_COOKIE_NAME}=${expired}`)).status).toBe(401)
    const revokedLogin = await login(); const revoked = cookieValue(revokedLogin, REFRESH_COOKIE_NAME)!
    const row = await prisma.refreshToken.findUniqueOrThrow({ where: { tokenHash: hashRefreshToken(revoked) } })
    await prisma.session.update({ where: { id: row.sessionId }, data: { revokedAt: new Date() } })
    expect((await request(app).post('/api/auth/refresh').set('Origin', origin).set('Cookie', `${REFRESH_COOKIE_NAME}=${revoked}`)).status).toBe(401)
  })

  it('allows only one concurrent refresh and revokes on replay', async () => {
    const loggedIn = await login(); const token = cookieValue(loggedIn, REFRESH_COOKIE_NAME)!
    const responses = await Promise.all([1, 2].map(() => request(app).post('/api/auth/refresh').set('Origin', origin).set('Cookie', `${REFRESH_COOKIE_NAME}=${token}`)))
    expect(responses.map((response) => response.status).sort()).toEqual([200, 401])
    const stored = await prisma.refreshToken.findUniqueOrThrow({ where: { tokenHash: hashRefreshToken(token) }, include: { session: true } })
    expect(stored.session.revokedAt).not.toBeNull()
  })
})
