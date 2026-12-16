import { describe, expect, it } from 'vitest'
import { hashPassword, verifyPassword } from '../src/utils/password.js'

describe('password utilities', () => {
  it('creates an Argon2id password hash', async () => {
    const hash = await hashPassword('Long password with বাংলা text')

    expect(hash).toMatch(/^\$argon2id\$/)
    expect(hash).not.toContain('Long password')
  })

  it('verifies the correct password and rejects a wrong password', async () => {
    const password = 'Example password that is long enough'
    const hash = await hashPassword(password)

    await expect(verifyPassword(hash, password)).resolves.toBe(true)
    await expect(verifyPassword(hash, 'Different password')).resolves.toBe(false)
  })
})
