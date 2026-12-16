# Finora protected routes and authorization

## Authentication and authorization

Authentication answers “who is making this request?” JWT verification plus the database session establishes the user and device session. Authorization answers “may this authenticated user access this account or action?” Database membership establishes the real role. IDs or roles supplied in a request body are never trusted.

## Middleware order

```mermaid
flowchart LR
  A[Request] --> B[Private no-store headers]
  B --> C[requireAuth]
  C --> D[Validate accountId]
  D --> E[Load active account membership]
  E --> F[Check centralized permission]
  F --> G[Controller/service scoped by account ID]
```

State-changing routes additionally run rate limiting and exact trusted-origin CSRF validation. Future financial services must include the authorized `request.account.id` in every wallet, category, transaction, and membership query; middleware alone is not a substitute for query scoping.

## Permission matrix

| Capability | OWNER | EDITOR | VIEWER |
| --- | --- | --- | --- |
| View account data | Yes | Yes | Yes |
| Manage transactions | Yes | Yes | No |
| Manage wallets/categories | Yes | Yes | No |
| Manage members/ownership | Yes | No | No |
| Manage account settings | Yes | No | No |

`requireAccountMember` returns 404 for missing, archived, or inaccessible accounts to avoid revealing their existence. `requireAccountPermission` returns 403 when membership exists but the role lacks the requested capability.

## Session lifecycle

```mermaid
stateDiagram-v2
  [*] --> Active: Login
  Active --> Active: Refresh rotation
  Active --> Revoked: Current logout
  Active --> Revoked: Remote logout
  Active --> Revoked: Logout all
  Active --> Expired: Seven-day deadline
  Active --> Revoked: Refresh-token replay
  Revoked --> [*]
  Expired --> [*]
```

- Current logout revokes one session and preserves other devices.
- Logout-all revokes every session owned by the authenticated user, never another user.
- Remote logout uses `DELETE /api/auth/sessions/:sessionId` and checks ownership atomically.
- Repeating current logout is safe and returns success.
- An expired access token can still log out through its valid refresh cookie.

## API examples

`GET /api/auth/me` returns the safe user, profile, and active memberships. `GET /api/auth/sessions` returns device labels, timestamps, and `isCurrent`. `GET /api/accounts/:accountId` returns safe account information plus the authenticated member's real role.

```json
{
  "success": true,
  "data": {
    "account": {
      "id": "account-uuid",
      "name": "Personal",
      "type": "PERSONAL",
      "currency": "BDT",
      "role": "OWNER"
    }
  }
}
```

## PowerShell testing

Login first using the `WebRequestSession` example in `authentication.md`, then keep using the same session without printing its cookies:

```powershell
Invoke-RestMethod -Uri 'http://localhost:5000/api/auth/me' -WebSession $session
Invoke-RestMethod -Uri 'http://localhost:5000/api/auth/sessions' -WebSession $session
Invoke-RestMethod -Uri 'http://localhost:5000/api/accounts/ACCOUNT_UUID' -WebSession $session

Invoke-RestMethod -Method Post -Uri 'http://localhost:5000/api/auth/logout' `
  -WebSession $session -Headers $headers
```

For logout-all, use `POST /api/auth/logout-all`. For remote logout, use `DELETE /api/auth/sessions/SESSION_UUID`. Both require the trusted `Origin` header.

## Future React integration

Use `credentials: 'include'` on every API request. Load the signed-in state from `/api/auth/me`; never decode a cookie in React. When a normal request returns 401, coordinate one shared `/api/auth/refresh` request, then retry the original request exactly once. Queue simultaneous 401 requests behind that shared refresh promise. If refresh fails, clear in-memory user state and show login. Never recursively refresh the refresh request or retry indefinitely. Treat 403 as an authorization failure rather than a signal to refresh. After logout, clear local user state even though cookies are HTTP-only.

## Common errors

| Status | Meaning |
| --- | --- |
| 400 | Invalid UUID or request data |
| 401 | Missing/invalid access token, revoked session, expired session, or inactive user |
| 403 | Trusted origin missing, or membership lacks a required permission |
| 404 | Account/session is missing or inaccessible |
| 429 | Authentication or session-management rate limit reached |
