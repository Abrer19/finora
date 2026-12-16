# Finora authentication

## Architecture

Finora uses a short-lived signed JWT access token and a long-lived opaque refresh token. Both are sent only as HTTP-only cookies. The database stores sessions and SHA-256 refresh-token hashes; it never stores or returns plaintext refresh tokens.

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as Express API
  participant D as PostgreSQL
  B->>A: POST /api/auth/login + Origin + credentials
  A->>D: Find normalized email
  A->>A: Verify Argon2id password
  A->>D: Transaction: create Session + hashed RefreshToken
  A-->>B: Safe user JSON + HttpOnly cookies
```

## Login

Send `POST /api/auth/login` with JSON containing `email` and `password`. Email is trimmed and lowercased; the password is not trimmed or transformed. Unknown emails, wrong passwords, and inactive accounts all receive `401 Invalid email or password`. A dummy Argon2id verification reduces the timing difference for unknown emails.

The successful JSON response contains only `id`, `fullName`, `email`, and `emailVerified`. Tokens and password hashes never appear in JSON. Each login creates a separate device session.

## JWT access token

The JWT uses only HS256 and contains `sub` (user ID), `sid` (session ID), `iat`, `exp`, `iss`, and `aud`. Verification requires all claims and validates the signature, HS256 algorithm, 15-minute expiration, issuer, and audience. The access token is stored in `finora_access`, scoped to `/api`.

## Refresh lifecycle and replay policy

Refresh tokens are 32 random bytes encoded as base64url. Only their 64-character SHA-256 hashes are stored. A session expires exactly seven days after login; refresh rotation never moves that deadline.

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as Express API
  participant D as PostgreSQL
  B->>A: POST /api/auth/refresh + refresh cookie
  A->>D: Hash token and load token/session/user
  A->>D: Atomic conditional consume + insert replacement
  A-->>B: Replacement access/refresh cookies
  Note over A,D: Reusing a consumed token revokes the entire session
```

Concurrent requests with the same token follow a strict policy: one conditional database update may succeed; the loser is treated as replay and revokes the session. Revocation is committed before the API returns 401, so even the winner's newly issued cookies can no longer refresh. Used rows remain in the database for replay detection.

## Database relationships

- One `User` has many `Session` rows, allowing independent devices.
- One `Session` has many `RefreshToken` rows, preserving the rotation chain.
- Deleting a user cascades to sessions; deleting a session cascades to its refresh-token history.
- `expiresAt`, `revokedAt`, and `usedAt` are timezone-aware timestamps.

## Cookies, CORS, and CSRF

Both cookies are HTTP-only, host-only, and `SameSite=Strict`. The access cookie path is `/api`; the refresh cookie path is `/api/auth`. Production sets `Secure`, so deployment must use HTTPS. Clearing uses the same path, SameSite, Secure, and host-only settings.

CORS allows credentials only from the exact `FRONTEND_URL`; no wildcard is used. Login and refresh also require an exact matching `Origin` header. `SameSite=Strict` plus origin validation protects these cookie-setting and cookie-authenticated requests from cross-site submission. Tokens must never be copied to localStorage or sessionStorage.

Localhost ports are different origins but the same site. The frontend must send `credentials: 'include'`, and requests must originate from the configured frontend URL. PowerShell must set the same trusted `Origin` explicitly.

## Local PowerShell test

Start the API, then use a cookie jar without displaying its contents:

```powershell
$session = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$headers = @{ Origin = 'http://localhost:5173' }
$loginBody = @{ email = 'abrar@example.com'; password = 'ExampleOnly#Finora2026' } | ConvertTo-Json

Invoke-RestMethod -Method Post -Uri 'http://localhost:5000/api/auth/login' `
  -WebSession $session -Headers $headers -ContentType 'application/json' -Body $loginBody

Invoke-RestMethod -Method Post -Uri 'http://localhost:5000/api/auth/refresh' `
  -WebSession $session -Headers $headers
```

Use only a synthetic account in the confirmed development database. Do not print `$session.Cookies` because it contains authentication secrets.

## Render and cross-site deployment

Set a strong secret through Render's secret environment settings, use HTTPS, and set `FRONTEND_URL` to the exact deployed frontend origin. Keep frontend and API on the same registrable site when possible. If they become cross-site, `SameSite=Strict` cookies will not be sent; changing to `SameSite=None` requires `Secure` and a dedicated synchronizer/double-submit CSRF token design. Do not weaken production cookies merely to make local testing easier. Configure trusted proxies deliberately before relying on IP-based rate limiting.

## Protected requests and session revocation

`requireAuth` reads only the access cookie, verifies every JWT security property, then loads the referenced session and its user in one database query. It checks ownership, absolute expiry, revocation, and account activity before attaching `{ userId, sessionId }` to the request. It never refreshes automatically. Consequently, database revocation blocks an otherwise unexpired JWT immediately.

Private endpoints set `Cache-Control: no-store`. `GET /api/auth/me` returns the safe profile and active account memberships. `GET /api/auth/sessions` returns active device sessions without raw user-agent values or token information.

Current-device logout can fall back to the refresh token when the access JWT has expired. It atomically revokes the database session and its refresh tokens before clearing cookies. Logout-all uses the authenticated user ID and revokes only that user's sessions. Remote logout verifies ownership in the database and returns the same not-found response for missing and inaccessible sessions.
