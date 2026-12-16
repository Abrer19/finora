import { Prisma } from '../../generated/prisma/client.js'
import { prisma } from '../../lib/prisma.js'
import { AppError } from '../../utils/AppError.js'
import { hashPassword } from '../../utils/password.js'
import type { RegisterInput, RegistrationResult } from './auth.types.js'

type RegistrationTransaction = Pick<Prisma.TransactionClient, 'user' | 'profile' | 'account' | 'accountMember' | 'wallet'>

export interface RegistrationDatabase {
  user: Pick<typeof prisma.user, 'findUnique'>
  $transaction<T>(operation: (transaction: RegistrationTransaction) => Promise<T>): Promise<T>
}

interface RegistrationDependencies {
  database?: RegistrationDatabase
  passwordHasher?: (password: string) => Promise<string>
}

const conflictMessage = 'Unable to register with the provided details'

export async function registerUser(input: RegisterInput, dependencies: RegistrationDependencies = {}): Promise<RegistrationResult> {
  const database: RegistrationDatabase = dependencies.database ?? prisma
  const passwordHasher = dependencies.passwordHasher ?? hashPassword

  const existingUser = await database.user.findUnique({ where: { email: input.email }, select: { id: true } })
  if (existingUser) throw new AppError(409, conflictMessage)

  const passwordHash = await passwordHasher(input.password)

  try {
    return await database.$transaction(async (transaction: RegistrationTransaction) => {
      const user = await transaction.user.create({
        data: { email: input.email, passwordHash, isActive: true, emailVerified: false },
        select: { id: true, email: true, emailVerified: true },
      })
      const profile = await transaction.profile.create({
        data: { userId: user.id, fullName: input.fullName, timezone: 'Asia/Dhaka' },
        select: { fullName: true },
      })
      const account = await transaction.account.create({
        data: { name: 'Personal', type: 'PERSONAL', currency: 'BDT' },
        select: { id: true, name: true, currency: true },
      })
      await transaction.accountMember.create({
        data: { userId: user.id, accountId: account.id, role: 'OWNER' },
        select: { id: true },
      })
      const wallet = await transaction.wallet.create({
        data: { accountId: account.id, name: 'Cash', type: 'CASH', openingBalance: '0.00' },
        select: { id: true, name: true, openingBalance: true },
      })

      return {
        user: { ...user, fullName: profile.fullName },
        account,
        wallet: { ...wallet, openingBalance: wallet.openingBalance.toFixed(2) },
      }
    })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new AppError(409, conflictMessage)
    }
    throw error
  }
}
