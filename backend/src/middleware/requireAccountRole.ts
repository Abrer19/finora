import type { RequestHandler } from 'express'
import { accountPermissions, type AccountPermission } from './accountPermissions.js'
import { AppError } from '../utils/AppError.js'

export function requireAccountPermission(permission: AccountPermission): RequestHandler {
  return (request, _response, next) => {
    if (!request.account) { next(new AppError(404, 'Account not found')); return }
    if (!accountPermissions[request.account.role].has(permission)) { next(new AppError(403, 'Insufficient account permission')); return }
    next()
  }
}
