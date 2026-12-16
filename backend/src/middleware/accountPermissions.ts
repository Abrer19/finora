import type { MemberRole } from '../generated/prisma/enums.js'

export type AccountPermission = 'VIEW' | 'MANAGE_TRANSACTIONS' | 'MANAGE_WALLETS' | 'MANAGE_CATEGORIES' | 'MANAGE_MEMBERS' | 'MANAGE_SETTINGS'

export const accountPermissions: Readonly<Record<MemberRole, ReadonlySet<AccountPermission>>> = {
  OWNER: new Set(['VIEW', 'MANAGE_TRANSACTIONS', 'MANAGE_WALLETS', 'MANAGE_CATEGORIES', 'MANAGE_MEMBERS', 'MANAGE_SETTINGS']),
  EDITOR: new Set(['VIEW', 'MANAGE_TRANSACTIONS', 'MANAGE_WALLETS', 'MANAGE_CATEGORIES']),
  VIEWER: new Set(['VIEW']),
}
