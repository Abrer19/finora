import { createHash, randomBytes } from 'node:crypto'
import { jwtVerify, SignJWT, errors as joseErrors } from 'jose'
import { env } from '../config/env.js'
import { AppError } from './AppError.js'

const algorithm = 'HS256'
const accessLifetimeSeconds = 15 * 60
const secret = new TextEncoder().encode(env.JWT_ACCESS_SECRET)

export interface AccessTokenClaims { userId: string; sessionId: string }

export async function signAccessToken({ userId, sessionId }: AccessTokenClaims) {
  return new SignJWT({ sid: sessionId })
    .setProtectedHeader({ alg: algorithm, typ: 'JWT' })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(`${accessLifetimeSeconds}s`)
    .setIssuer(env.JWT_ISSUER)
    .setAudience(env.JWT_AUDIENCE)
    .sign(secret)
}

export async function verifyAccessToken(token: string): Promise<AccessTokenClaims> {
  try {
    const { payload } = await jwtVerify(token, secret, {
      algorithms: [algorithm], issuer: env.JWT_ISSUER, audience: env.JWT_AUDIENCE,
      requiredClaims: ['sub', 'sid', 'iat', 'exp', 'iss', 'aud'],
    })
    if (typeof payload.sub !== 'string' || typeof payload.sid !== 'string') throw new Error('Invalid claim types')
    return { userId: payload.sub, sessionId: payload.sid }
  } catch (error) {
    if (error instanceof joseErrors.JOSEError || error instanceof Error) throw new AppError(401, 'Invalid or expired access token')
    throw error
  }
}

export function generateRefreshToken() { return randomBytes(32).toString('base64url') }
export function hashRefreshToken(token: string) { return createHash('sha256').update(token, 'utf8').digest('hex') }
export const ACCESS_TOKEN_TTL_MS = accessLifetimeSeconds * 1000
