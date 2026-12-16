import { randomUUID } from 'node:crypto'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import { prisma } from '../src/lib/prisma.js'
import { registerUser, type RegistrationDatabase } from '../src/modules/auth/auth.service.js'
import { verifyPassword } from '../src/utils/password.js'

const endpoint = '/api/auth/register'
const password = 'A sufficiently long password with spaces'
const createdEmails = new Set<string>()
const app = createApp({ registrationRateLimitMax: 1_000 })

function uniqueEmail(label: string) {
  const email = `finora-${label}-${randomUUID()}@example.invalid`.toLowerCase()
  createdEmails.add(email)
  return email
}

function validBody(email = uniqueEmail('user')) {
  return {
    fullName: 'Abrar আহমাদ',
    email,
    password,
    confirmPassword: password,
  }
}

async function cleanCreatedUsers() {
  const emails = [...createdEmails]
  if (emails.length === 0) return

  const users = await prisma.user.findMany({
    where: { email: { in: emails } },
    select: {
      id: true,
      memberships: { select: { accountId: true } },
    },
  })
  const userIds = users.map((user) => user.id)
  const accountIds = users.flatMap((user) => user.memberships.map((membership) => membership.accountId))

  await prisma.$transaction(async (transaction) => {
    await transaction.transaction.deleteMany({ where: { createdById: { in: userIds } } })
    await transaction.wallet.deleteMany({ where: { accountId: { in: accountIds } } })
    await transaction.category.deleteMany({ where: { accountId: { in: accountIds } } })
    await transaction.accountMember.deleteMany({ where: { userId: { in: userIds } } })
    await transaction.account.deleteMany({ where: { id: { in: accountIds } } })
    await transaction.profile.deleteMany({ where: { userId: { in: userIds } } })
    await transaction.user.deleteMany({ where: { id: { in: userIds } } })
  })
}

beforeAll(async () => {
  if (process.env.CONFIRM_DEVELOPMENT_DATABASE !== 'true') {
    throw new Error('Set CONFIRM_DEVELOPMENT_DATABASE=true only for the confirmed development database')
  }

  const metadata = await prisma.$queryRaw<Array<{ branch_id: string | null }>>`
    SELECT current_setting('neon.branch_id', true) AS branch_id
  `
  if (!metadata[0]?.branch_id) throw new Error('Neon development branch metadata is unavailable')
})

afterAll(async () => {
  await cleanCreatedUsers()
  await prisma.$disconnect()
})

describe('POST /api/auth/register', () => {
  const successfulEmail = uniqueEmail('success')
  let successfulResponse: request.Response

  it('registers a user successfully', async () => {
    successfulResponse = await request(app).post(endpoint).send(validBody(successfulEmail))

    expect(successfulResponse.status).toBe(201)
    expect(successfulResponse.body).toMatchObject({
      success: true,
      message: 'Registration successful',
      data: {
        user: { fullName: 'Abrar আহমাদ', email: successfulEmail, emailVerified: false },
        account: { name: 'Personal', currency: 'BDT' },
        wallet: { name: 'Cash', openingBalance: '0.00' },
      },
    })
  })

  it('rejects a missing full name', async () => {
    const body = validBody()
    const { fullName: _fullName, ...withoutName } = body
    const response = await request(app).post(endpoint).send(withoutName)
    expect(response.status).toBe(400)
    expect(response.body.errors.fullName).toBeDefined()
  })

  it('rejects an invalid email', async () => {
    const response = await request(app).post(endpoint).send(validBody('not-an-email'))
    expect(response.status).toBe(400)
    expect(response.body.errors.email).toBeDefined()
  })

  it('rejects a short password', async () => {
    const response = await request(app).post(endpoint).send({ ...validBody(), password: 'too short', confirmPassword: 'too short' })
    expect(response.status).toBe(400)
    expect(response.body.errors.password).toBeDefined()
  })

  it('rejects mismatched password confirmation', async () => {
    const response = await request(app).post(endpoint).send({ ...validBody(), confirmPassword: 'A different long password' })
    expect(response.status).toBe(400)
    expect(response.body.errors.confirmPassword).toBeDefined()
  })

  it('returns a generic conflict for a duplicate email', async () => {
    const response = await request(app).post(endpoint).send(validBody(successfulEmail))
    expect(response.status).toBe(409)
    expect(response.body.message).toBe('Unable to register with the provided details')
  })

  it('normalizes email casing and whitespace', async () => {
    const normalized = uniqueEmail('normalize')
    const response = await request(app).post(endpoint).send(validBody(`  ${normalized.toUpperCase()}  `))
    expect(response.status).toBe(201)
    expect(response.body.data.user.email).toBe(normalized)
  })

  it('rejects unexpected role injection', async () => {
    const response = await request(app).post(endpoint).send({ ...validBody(), role: 'OWNER' })
    expect(response.status).toBe(400)
    expect(response.body.errors._root).toBeDefined()
  })

  it('rejects an empty JSON body', async () => {
    const response = await request(app).post(endpoint).send({})
    expect(response.status).toBe(400)
  })

  it('rejects malformed JSON safely', async () => {
    const response = await request(app).post(endpoint).set('Content-Type', 'application/json').send('{"fullName":')
    expect(response.status).toBe(400)
    expect(response.body.message).toBe('Malformed JSON request body')
  })

  it('stores an Argon2id password hash', async () => {
    const user = await prisma.user.findUniqueOrThrow({ where: { email: successfulEmail }, select: { passwordHash: true } })
    expect(user.passwordHash).toMatch(/^\$argon2id\$/)
    expect(user.passwordHash).not.toBe(password)
  })

  it('stores a hash that verifies the original password', async () => {
    const user = await prisma.user.findUniqueOrThrow({ where: { email: successfulEmail }, select: { passwordHash: true } })
    await expect(verifyPassword(user.passwordHash, password)).resolves.toBe(true)
  })

  it('never returns a password or password hash', () => {
    const serialized = JSON.stringify(successfulResponse.body)
    expect(serialized).not.toContain(password)
    expect(serialized).not.toContain('passwordHash')
    expect(serialized).not.toContain('confirmPassword')
  })

  it('creates the default profile', async () => {
    const user = await prisma.user.findUniqueOrThrow({ where: { email: successfulEmail }, include: { profile: true } })
    expect(user.profile).toMatchObject({ fullName: 'Abrar আহমাদ', timezone: 'Asia/Dhaka' })
  })

  it('creates the Personal BDT account', async () => {
    const user = await prisma.user.findUniqueOrThrow({ where: { email: successfulEmail }, include: { memberships: { include: { account: true } } } })
    expect(user.memberships[0].account).toMatchObject({ name: 'Personal', type: 'PERSONAL', currency: 'BDT' })
  })

  it('creates an OWNER membership', async () => {
    const user = await prisma.user.findUniqueOrThrow({ where: { email: successfulEmail }, include: { memberships: true } })
    expect(user.memberships[0].role).toBe('OWNER')
  })

  it('creates the default Cash wallet', async () => {
    const user = await prisma.user.findUniqueOrThrow({ where: { email: successfulEmail }, include: { memberships: { include: { account: { include: { wallets: true } } } } } })
    expect(user.memberships[0].account.wallets[0]).toMatchObject({ name: 'Cash', type: 'CASH' })
    expect(user.memberships[0].account.wallets[0].openingBalance.toFixed(2)).toBe('0.00')
  })

  it('rolls back all records when a later transaction step fails', async () => {
    const email = uniqueEmail('rollback')
    const failingDatabase = {
      user: prisma.user,
      $transaction: (operation: Parameters<RegistrationDatabase['$transaction']>[0]) =>
        prisma.$transaction((transaction) => operation({
          user: transaction.user,
          profile: transaction.profile,
          account: transaction.account,
          accountMember: transaction.accountMember,
          wallet: { create: async () => { throw new Error('Synthetic wallet failure') } } as never,
        })),
    } as RegistrationDatabase

    await expect(registerUser(validBody(email), { database: failingDatabase })).rejects.toThrow('Synthetic wallet failure')
    await expect(prisma.user.findUnique({ where: { email } })).resolves.toBeNull()
  })

  it('allows only one concurrent registration for the same email', async () => {
    const email = uniqueEmail('concurrent')
    const body = validBody(email)
    const responses = await Promise.all([request(app).post(endpoint).send(body), request(app).post(endpoint).send(body)])
    expect(responses.map((response) => response.status).sort()).toEqual([201, 409])
  })

  it('rate limits repeated registration attempts', async () => {
    const limitedApp = createApp({ registrationRateLimitMax: 1 })
    await request(limitedApp).post(endpoint).send({})
    const response = await request(limitedApp).post(endpoint).send({})
    expect(response.status).toBe(429)
  })

  it('rejects unsupported content types', async () => {
    const response = await request(app).post(endpoint).type('form').send({ fullName: 'Abrar' })
    expect(response.status).toBe(415)
  })

  it('rejects an oversized JSON request', async () => {
    const response = await request(app).post(endpoint).send({ ...validBody(), fullName: 'A'.repeat(17_000) })
    expect(response.status).toBe(413)
  })
})
