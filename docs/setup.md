# Finora setup guide

This guide explains how to prepare and run the Finora frontend, backend, and local Prisma tooling.

## Prerequisites

Install Node.js and Git. Node.js includes npm, which installs packages and runs the project scripts.

## Frontend installation

From the repository root:

```powershell
cd frontend
npm install
```

Create the local frontend environment file:

```powershell
Copy-Item .env.example .env
```

The frontend variable should point to the local API:

```env
VITE_API_URL=http://localhost:5000/api
```

## Backend installation

From the repository root:

```powershell
cd backend
npm install
```

Create the local backend environment file:

```powershell
Copy-Item .env.example .env
```

Configure these values in `backend/.env`:

```env
PORT=5000
FRONTEND_URL=http://localhost:5173
DATABASE_URL="your pooled Neon PostgreSQL URL"
DIRECT_URL="your direct Neon PostgreSQL URL"
```

Local `.env` files contain machine-specific settings and secrets. Never commit them or paste their database URLs into documentation, screenshots, issues, or chat messages.

## Neon PostgreSQL setup

1. Create or select a Neon project and database.
2. Copy the pooled connection URL into `DATABASE_URL`. The application uses this URL for runtime queries and connection pooling.
3. Copy the direct, non-pooler URL into `DIRECT_URL`. Prisma CLI commands use this connection.
4. Keep both URLs pointed at the same branch, database, and role.
5. Keep Neon's required SSL parameters in both URLs.

If a password contains reserved URL characters, use the connection strings supplied by Neon or URL-encode the password correctly. Do not replace the placeholders in `.env.example` with real credentials.

## Prisma commands

Run these commands inside `backend`:

```powershell
# Check the Prisma schema and configuration
npm run prisma:validate

# Generate the typed Prisma Client
npm run prisma:generate

# Open Prisma Studio
npm run prisma:studio
```

Generating and validating the client do not create tables. Do not run migrations or `prisma db push` until a schema has been designed and reviewed.

## Database migrations

The initial `init_finora` migration has been reviewed and applied to the dedicated development database. Migration files under `backend/prisma/migrations` belong in Git so every environment can reproduce the same schema.

Before creating a future migration:

1. Confirm that `DIRECT_URL` points to the intended development branch.
2. Review the Prisma schema changes.
3. Create the SQL without applying it:

```powershell
npx prisma migrate dev --name descriptive_name --create-only
```

4. Read the generated `migration.sql` and check for destructive statements.
5. Apply the reviewed migration to development:

```powershell
npx prisma migrate dev
npx prisma generate
npx prisma migrate status
```

Never accept an unexpected reset prompt. Never use the production database as a shadow database, and do not use `prisma db push` as a replacement for reviewed migrations.

## Database integrity tests

The integration script uses temporary rows inside a transaction and rolls them all back. Run it only after confirming the local environment targets the dedicated development database:

```powershell
npm run test:db-integrity -- --confirm-development-database
```

The confirmation flag is intentionally required. The script verifies uniqueness, foreign keys, account isolation, category-type matching, positive amounts, exact decimal arithmetic, deletion protection, and cleanup.

## Run both development servers

Open two terminals at the repository root.

Terminal 1 — backend:

```powershell
cd backend
npm run dev
```

Terminal 2 — frontend:

```powershell
cd frontend
npm run dev
```

Open the frontend at `http://localhost:5173`.

## Test the health endpoints

With the backend running, open these URLs or request them from PowerShell:

```powershell
Invoke-RestMethod http://localhost:5000/api/health
Invoke-RestMethod http://localhost:5000/api/health/db
```

- `/api/health` checks whether the Express server is running.
- `/api/health/db` executes a read-only database connectivity query.

The server health endpoint can succeed even when the database is unavailable.

## Production builds

Build the frontend:

```powershell
cd frontend
npm run build
```

Build the backend and generate Prisma Client:

```powershell
cd backend
npm run build
```

After building, start the compiled backend from `backend` with:

```powershell
npm start
```

Preview the frontend production build from `frontend` with:

```powershell
npm run preview
```
