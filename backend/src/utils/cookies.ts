import type { CookieOptions, Response } from 'express'
import { env } from '../config/env.js'
import { ACCESS_TOKEN_TTL_MS } from './token.js'

export const ACCESS_COOKIE_NAME = 'finora_access'
export const REFRESH_COOKIE_NAME = 'finora_refresh'

const common = (): CookieOptions => ({ httpOnly: true, secure: env.NODE_ENV === 'production', sameSite: 'strict' })
export const accessCookieOptions = (): CookieOptions => ({ ...common(), path: '/api', maxAge: ACCESS_TOKEN_TTL_MS })
export const refreshCookieOptions = (expires: Date): CookieOptions => ({ ...common(), path: '/api/auth', expires })

export function setAuthCookies(response: Response, accessToken: string, refreshToken: string, sessionExpiresAt: Date) {
  response.cookie(ACCESS_COOKIE_NAME, accessToken, accessCookieOptions())
  response.cookie(REFRESH_COOKIE_NAME, refreshToken, refreshCookieOptions(sessionExpiresAt))
}

export function clearAuthCookies(response: Response) {
  response.clearCookie(ACCESS_COOKIE_NAME, { ...common(), path: '/api' })
  response.clearCookie(REFRESH_COOKIE_NAME, { ...common(), path: '/api/auth' })
}
