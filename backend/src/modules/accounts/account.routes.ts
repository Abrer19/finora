import { Router } from 'express'
import { privateResponse } from '../../middleware/privateResponse.js'
import { requireAccountMember } from '../../middleware/requireAccountMember.js'
import { requireAccountPermission } from '../../middleware/requireAccountRole.js'
import { requireAuth } from '../../middleware/requireAuth.js'
import { getAccount } from './account.controller.js'

export function createAccountRouter() {
  const router = Router()
  router.get('/:accountId', privateResponse, requireAuth, requireAccountMember, requireAccountPermission('VIEW'), getAccount)
  return router
}
