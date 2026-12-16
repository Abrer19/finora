import { beforeEach, describe, expect, it, vi } from 'vitest'

describe('production cookie security', () => {
  beforeEach(() => { vi.resetModules(); process.env.NODE_ENV = 'production' })
  it('marks both authentication cookies Secure', async () => {
    const { accessCookieOptions, refreshCookieOptions } = await import('../src/utils/cookies.js')
    expect(accessCookieOptions().secure).toBe(true)
    expect(refreshCookieOptions(new Date()).secure).toBe(true)
  })
})
