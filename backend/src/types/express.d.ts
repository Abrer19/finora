import type { AccountType, MemberRole } from '../generated/prisma/enums.js'

declare global {
  namespace Express {
    interface Request {
      auth?: { userId: string; sessionId: string }
      account?: { id: string; name: string; type: AccountType; currency: string; role: MemberRole }
    }
  }
}

export {}
