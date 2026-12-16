import type { RequestHandler } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { AppError } from '../utils/AppError.js'

const uuid = z.uuid()

export const requireAccountMember: RequestHandler = async (request, _response, next) => {
  try {
    if (!request.auth) throw new AppError(401, 'Authentication required')
    const parsed = uuid.safeParse(request.params.accountId)
    if (!parsed.success) throw new AppError(400, 'Invalid account ID')
    const membership = await prisma.accountMember.findUnique({
      where: { userId_accountId: { userId: request.auth.userId, accountId: parsed.data } },
      select: { role: true, account: { select: { id: true, name: true, type: true, currency: true, isArchived: true } } },
    })
    if (!membership || membership.account.isArchived) throw new AppError(404, 'Account not found')
    const { isArchived: _isArchived, ...account } = membership.account
    request.account = { ...account, role: membership.role }
    next()
  } catch (error) { next(error) }
}
