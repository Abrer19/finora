import type { RequestHandler } from 'express'
import { ACCESS_COOKIE_NAME, clearAuthCookies, REFRESH_COOKIE_NAME, setAuthCookies } from '../../utils/cookies.js'
import { AppError } from '../../utils/AppError.js'
import { getCurrentUser, listActiveSessions, loginUser, logoutAllSessions, logoutCurrentSession, refreshAuthentication, registerUser, revokeOwnedSession } from './auth.service.js'
import type { LoginInput, RegisterInput } from './auth.types.js'

export const register: RequestHandler = async (request, response, next) => {
  try {
    const result = await registerUser(request.body as RegisterInput)
    response.status(201).json({ success: true, message: 'Registration successful', data: result })
  } catch (error) {
    next(error)
  }
}

export const login: RequestHandler = async (request, response, next) => {
  try {
    const result = await loginUser(request.body as LoginInput, request.get('user-agent'))
    setAuthCookies(response, result.accessToken, result.refreshToken, result.sessionExpiresAt)
    response.status(200).json({ success: true, message: 'Login successful', data: { user: result.user } })
  } catch (error) { next(error) }
}

export const refresh: RequestHandler = async (request, response, next) => {
  try {
    const presentedToken = request.cookies?.[REFRESH_COOKIE_NAME] as string | undefined
    if (!presentedToken) throw new AppError(401, 'Refresh token is required')
    const result = await refreshAuthentication(presentedToken)
    setAuthCookies(response, result.accessToken, result.refreshToken, result.sessionExpiresAt)
    response.status(200).json({ success: true, message: 'Session refreshed' })
  } catch (error) {
    if (error instanceof AppError && (error as AppError & { clearAuthCookies?: boolean }).clearAuthCookies) clearAuthCookies(response)
    next(error)
  }
}

export const me: RequestHandler = async (request, response, next) => {
  try {
    const user = await getCurrentUser(request.auth!.userId)
    response.status(200).json({ success: true, data: { user } })
  } catch (error) { next(error) }
}

export const logout: RequestHandler = async (request, response, next) => {
  try {
    await logoutCurrentSession(request.cookies?.[ACCESS_COOKIE_NAME], request.cookies?.[REFRESH_COOKIE_NAME])
    clearAuthCookies(response)
    response.status(200).json({ success: true, message: 'Logged out successfully' })
  } catch (error) { next(error) }
}

export const logoutAll: RequestHandler = async (request, response, next) => {
  try {
    await logoutAllSessions(request.auth!.userId)
    clearAuthCookies(response)
    response.status(200).json({ success: true, message: 'Logged out from all devices successfully' })
  } catch (error) { next(error) }
}

export const sessions: RequestHandler = async (request, response, next) => {
  try {
    const result = await listActiveSessions(request.auth!.userId, request.auth!.sessionId)
    response.status(200).json({ success: true, data: { sessions: result } })
  } catch (error) { next(error) }
}

export const revokeSession: RequestHandler = async (request, response, next) => {
  try {
    const sessionId = request.params.sessionId as string
    await revokeOwnedSession(request.auth!.userId, sessionId)
    if (sessionId === request.auth!.sessionId) clearAuthCookies(response)
    response.status(200).json({ success: true, message: 'Session revoked successfully' })
  } catch (error) { next(error) }
}
