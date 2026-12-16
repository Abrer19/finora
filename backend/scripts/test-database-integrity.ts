import 'dotenv/config'
import { randomUUID } from 'node:crypto'
import pg from 'pg'

type DatabaseError = Error & {
  code?: string
  constraint?: string
}

const confirmationFlag = '--confirm-development-database'

if (!process.argv.includes(confirmationFlag)) {
  console.error(
    `Safety check failed. Run again with ${confirmationFlag} only for the confirmed development database.`,
  )
  process.exit(1)
}

const databaseUrl = process.env.DATABASE_URL
const directUrl = process.env.DIRECT_URL

if (!databaseUrl || !directUrl) {
  throw new Error('DATABASE_URL and DIRECT_URL must both be configured')
}

const pooled = new URL(databaseUrl)
const direct = new URL(directUrl)
const sameEndpoint =
  pooled.hostname.replace('-pooler.', '.') === direct.hostname &&
  pooled.pathname === direct.pathname &&
  pooled.username === direct.username

if (!sameEndpoint) {
  throw new Error('The pooled and direct URLs do not identify the same database')
}

const client = new pg.Client({ connectionString: directUrl })
const results: Array<{ test: string; status: 'PASS' }> = []
let savepointNumber = 0

function pass(test: string) {
  results.push({ test, status: 'PASS' })
}

async function expectDatabaseRejection(
  test: string,
  expectedCode: string,
  expectedConstraint: string,
  operation: () => Promise<unknown>,
) {
  const savepoint = `integrity_test_${savepointNumber++}`
  await client.query(`SAVEPOINT ${savepoint}`)

  try {
    await operation()
    throw new Error(`${test} unexpectedly succeeded`)
  } catch (error) {
    await client.query(`ROLLBACK TO SAVEPOINT ${savepoint}`)
    await client.query(`RELEASE SAVEPOINT ${savepoint}`)

    const databaseError = error as DatabaseError

    if (
      databaseError.code !== expectedCode ||
      databaseError.constraint !== expectedConstraint
    ) {
      throw new Error(
        `${test} returned code ${databaseError.code ?? 'unknown'} from constraint ${databaseError.constraint ?? 'unknown'}`,
      )
    }

    pass(test)
  }
}

const suffix = randomUUID()
const email = `finora-integrity-${suffix}@example.invalid`
let transactionStarted = false

try {
  await client.connect()

  const branchMetadata = await client.query(
    "SELECT current_setting('neon.branch_id', true) AS branch_id",
  )

  if (!branchMetadata.rows[0]?.branch_id) {
    throw new Error('Neon branch metadata is unavailable')
  }

  await client.query('BEGIN')
  transactionStarted = true

  const userResult = await client.query<{ id: string }>(
    `INSERT INTO "User" ("email", "passwordHash", "updatedAt")
     VALUES ($1, $2, NOW()) RETURNING "id"`,
    [email, 'integration-test-hash'],
  )
  const userId = userResult.rows[0].id
  pass('Valid user creation')

  await expectDatabaseRejection(
    'Duplicate email rejection',
    '23505',
    'User_email_key',
    () =>
      client.query(
        `INSERT INTO "User" ("email", "passwordHash", "updatedAt")
         VALUES ($1, $2, NOW())`,
        [email, 'integration-test-hash'],
      ),
  )

  const accountResult = await client.query<{ id: string }>(
    `INSERT INTO "Account" ("name", "type", "updatedAt")
     VALUES ($1, 'PERSONAL', NOW()) RETURNING "id"`,
    [`Primary ${suffix}`],
  )
  const accountId = accountResult.rows[0].id

  const secondAccountResult = await client.query<{ id: string }>(
    `INSERT INTO "Account" ("name", "type", "updatedAt")
     VALUES ($1, 'PERSONAL', NOW()) RETURNING "id"`,
    [`Secondary ${suffix}`],
  )
  const secondAccountId = secondAccountResult.rows[0].id
  pass('Valid account creation')

  await client.query(
    `INSERT INTO "AccountMember" ("userId", "accountId", "role")
     VALUES ($1, $2, 'OWNER')`,
    [userId, accountId],
  )
  pass('Account membership creation')

  await expectDatabaseRejection(
    'Duplicate membership rejection',
    '23505',
    'AccountMember_userId_accountId_key',
    () =>
      client.query(
        `INSERT INTO "AccountMember" ("userId", "accountId", "role")
         VALUES ($1, $2, 'VIEWER')`,
        [userId, accountId],
      ),
  )

  const walletResult = await client.query<{ id: string }>(
    `INSERT INTO "Wallet"
       ("accountId", "name", "type", "openingBalance", "updatedAt")
     VALUES ($1, $2, 'BANK', 10.00, NOW()) RETURNING "id"`,
    [accountId, `Primary wallet ${suffix}`],
  )
  const walletId = walletResult.rows[0].id

  const secondWalletResult = await client.query<{ id: string }>(
    `INSERT INTO "Wallet"
       ("accountId", "name", "type", "openingBalance", "updatedAt")
     VALUES ($1, $2, 'BANK', 0, NOW()) RETURNING "id"`,
    [secondAccountId, `Secondary wallet ${suffix}`],
  )
  const secondWalletId = secondWalletResult.rows[0].id
  pass('Valid wallet creation')

  const incomeCategoryResult = await client.query<{ id: string }>(
    `INSERT INTO "Category" ("accountId", "name", "type", "updatedAt")
     VALUES ($1, $2, 'INCOME', NOW()) RETURNING "id"`,
    [accountId, `Income ${suffix}`],
  )
  const incomeCategoryId = incomeCategoryResult.rows[0].id

  const expenseCategoryResult = await client.query<{ id: string }>(
    `INSERT INTO "Category" ("accountId", "name", "type", "updatedAt")
     VALUES ($1, $2, 'EXPENSE', NOW()) RETURNING "id"`,
    [accountId, `Expense ${suffix}`],
  )
  const expenseCategoryId = expenseCategoryResult.rows[0].id

  const secondCategoryResult = await client.query<{ id: string }>(
    `INSERT INTO "Category" ("accountId", "name", "type", "updatedAt")
     VALUES ($1, $2, 'INCOME', NOW()) RETURNING "id"`,
    [secondAccountId, `Secondary income ${suffix}`],
  )
  const secondCategoryId = secondCategoryResult.rows[0].id
  pass('Valid category creation')

  await client.query(
    `INSERT INTO "Transaction"
       ("accountId", "walletId", "categoryId", "createdById", "type", "amount", "updatedAt")
     VALUES ($1, $2, $3, $4, 'INCOME', 100.10, NOW())`,
    [accountId, walletId, incomeCategoryId, userId],
  )
  pass('Valid income transaction')

  await client.query(
    `INSERT INTO "Transaction"
       ("accountId", "walletId", "categoryId", "createdById", "type", "amount", "updatedAt")
     VALUES ($1, $2, $3, $4, 'EXPENSE', 30.05, NOW())`,
    [accountId, walletId, expenseCategoryId, userId],
  )
  pass('Valid expense transaction')

  const insertIncomeWithAmount = (amount: string) =>
    client.query(
      `INSERT INTO "Transaction"
         ("accountId", "walletId", "categoryId", "createdById", "type", "amount", "updatedAt")
       VALUES ($1, $2, $3, $4, 'INCOME', $5, NOW())`,
      [accountId, walletId, incomeCategoryId, userId, amount],
    )

  await expectDatabaseRejection(
    'Zero amount rejection',
    '23514',
    'Transaction_amount_positive',
    () => insertIncomeWithAmount('0'),
  )

  await expectDatabaseRejection(
    'Negative amount rejection',
    '23514',
    'Transaction_amount_positive',
    () => insertIncomeWithAmount('-1.00'),
  )

  await expectDatabaseRejection(
    'Invalid foreign key rejection',
    '23503',
    'Transaction_createdById_fkey',
    () =>
      client.query(
        `INSERT INTO "Transaction"
           ("accountId", "walletId", "categoryId", "createdById", "type", "amount", "updatedAt")
         VALUES ($1, $2, $3, $4, 'INCOME', 1.00, NOW())`,
        [accountId, walletId, incomeCategoryId, randomUUID()],
      ),
  )

  await expectDatabaseRejection(
    'Cross-account wallet rejection',
    '23503',
    'Transaction_walletId_accountId_fkey',
    () =>
      client.query(
        `INSERT INTO "Transaction"
           ("accountId", "walletId", "categoryId", "createdById", "type", "amount", "updatedAt")
         VALUES ($1, $2, $3, $4, 'INCOME', 1.00, NOW())`,
        [accountId, secondWalletId, incomeCategoryId, userId],
      ),
  )

  await expectDatabaseRejection(
    'Cross-account category rejection',
    '23503',
    'Transaction_categoryId_accountId_type_fkey',
    () =>
      client.query(
        `INSERT INTO "Transaction"
           ("accountId", "walletId", "categoryId", "createdById", "type", "amount", "updatedAt")
         VALUES ($1, $2, $3, $4, 'INCOME', 1.00, NOW())`,
        [accountId, walletId, secondCategoryId, userId],
      ),
  )

  await expectDatabaseRejection(
    'Category and transaction type mismatch rejection',
    '23503',
    'Transaction_categoryId_accountId_type_fkey',
    () =>
      client.query(
        `INSERT INTO "Transaction"
           ("accountId", "walletId", "categoryId", "createdById", "type", "amount", "updatedAt")
         VALUES ($1, $2, $3, $4, 'EXPENSE', 1.00, NOW())`,
        [accountId, walletId, incomeCategoryId, userId],
      ),
  )

  const balanceResult = await client.query<{ balance: string }>(
    `SELECT (
       w."openingBalance"
       + COALESCE(SUM(CASE WHEN t."type" = 'INCOME' THEN t."amount" ELSE -t."amount" END), 0)
     )::text AS balance
     FROM "Wallet" w
     LEFT JOIN "Transaction" t ON t."walletId" = w."id"
     WHERE w."id" = $1
     GROUP BY w."id"`,
    [walletId],
  )

  if (balanceResult.rows[0]?.balance !== '80.05') {
    throw new Error('Exact decimal balance calculation returned an unexpected value')
  }
  pass('Correct decimal arithmetic')

  await expectDatabaseRejection(
    'Deletion protection for financial history',
    '23001',
    'Transaction_walletId_accountId_fkey',
    () => client.query('DELETE FROM "Wallet" WHERE "id" = $1', [walletId]),
  )

  await client.query('ROLLBACK')
  transactionStarted = false

  const cleanupCheck = await client.query<{ count: string }>(
    'SELECT COUNT(*)::text AS count FROM "User" WHERE "email" = $1',
    [email],
  )

  if (cleanupCheck.rows[0]?.count !== '0') {
    throw new Error('Rollback verification found leftover integration-test data')
  }
  pass('All temporary records rolled back')

  console.table(results)
} catch (error) {
  if (transactionStarted) {
    await client.query('ROLLBACK').catch(() => {})
  }

  console.error(
    `Database integrity tests failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
  )
  process.exitCode = 1
} finally {
  await client.end().catch(() => {})
}
