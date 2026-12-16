# User registration API

## Endpoint

```text
POST /api/auth/register
Content-Type: application/json
```

Registration creates a user and the minimum related records needed to begin using Finora. It does not log the user in or return a token.

## Request body

```json
{
  "fullName": "Abrar Ahmad",
  "email": "abrar@example.com",
  "password": "ExampleOnly#Finora2026",
  "confirmPassword": "ExampleOnly#Finora2026"
}
```

Only these four fields are accepted. Fields such as `role`, `isActive`, `emailVerified`, `passwordHash`, or account ownership are rejected and cannot be assigned by the client.

## Validation rules

### Full name

- Required string.
- Surrounding whitespace is removed.
- Between 2 and 100 characters.
- Unicode is supported, including Bangla names.

### Email

- Required and valid email format.
- Surrounding whitespace is removed.
- Maximum 254 characters.
- Normalized to lowercase before lookup and storage.

### Password

- Required string between 15 and 128 characters.
- Spaces and Unicode are allowed.
- It is never trimmed or truncated.
- No arbitrary uppercase, number, or symbol composition rule is imposed.

### Password confirmation

- Required.
- Must exactly match the password.
- It is used only for request validation and is never stored.

## Successful response

Status: `201 Created`

```json
{
  "success": true,
  "message": "Registration successful",
  "data": {
    "user": {
      "id": "generated-uuid",
      "fullName": "Abrar Ahmad",
      "email": "abrar@example.com",
      "emailVerified": false
    },
    "account": {
      "id": "generated-uuid",
      "name": "Personal",
      "currency": "BDT"
    },
    "wallet": {
      "id": "generated-uuid",
      "name": "Cash",
      "openingBalance": "0.00"
    }
  }
}
```

Passwords and password hashes are never included.

## Error responses

All errors use a consistent JSON shape with `success: false`.

| Status | Meaning |
| --- | --- |
| `400` | Invalid fields, empty JSON, or malformed JSON. |
| `404` | API route does not exist. |
| `409` | Registration conflicts with an existing user. |
| `413` | JSON request exceeds the 16 KiB limit. |
| `415` | Request is not `application/json`. |
| `429` | More than five registration attempts from one client in 15 minutes. |
| `500` | An unexpected internal error occurred. |

Example validation error:

```json
{
  "success": false,
  "message": "Validation failed",
  "errors": {
    "email": ["Email must be a valid email address"]
  }
}
```

The API returns HTTP 409 for an existing email. This is helpful to legitimate users, but it can reveal whether an address is registered. Before production, combine the generic conflict message with rate limiting, monitoring, and an intentional product decision about email enumeration.

## Registration workflow

1. Express accepts a JSON body no larger than 16 KiB.
2. The registration limiter checks request frequency.
3. The route rejects non-JSON content types.
4. Zod validates, trims, and normalizes allowed fields.
5. The service checks for an existing normalized email.
6. Argon2id hashes the password before a database transaction opens.
7. One Prisma transaction creates the user, profile, account, owner membership, and cash wallet.
8. Prisma commits everything if every operation succeeds.
9. If any operation fails, PostgreSQL rolls back the entire transaction.
10. The controller returns only explicitly selected public fields.

```mermaid
sequenceDiagram
    participant Client
    participant Middleware
    participant Controller
    participant Service
    participant Argon2id
    participant PostgreSQL

    Client->>Middleware: POST /api/auth/register JSON
    Middleware->>Middleware: Rate limit, content type, Zod validation
    Middleware->>Controller: Normalized input
    Controller->>Service: registerUser(input)
    Service->>PostgreSQL: Check normalized email
    Service->>Argon2id: Hash password with random salt
    Argon2id-->>Service: Password hash
    Service->>PostgreSQL: Begin transaction
    Service->>PostgreSQL: Create User and Profile
    Service->>PostgreSQL: Create Personal Account
    Service->>PostgreSQL: Create OWNER membership
    Service->>PostgreSQL: Create Cash wallet
    alt all operations succeed
        PostgreSQL-->>Service: Commit
        Service-->>Controller: Public selected fields
        Controller-->>Client: 201 Registration successful
    else any operation fails
        PostgreSQL-->>Service: Rollback
        Controller-->>Client: Safe error response
    end
```

## Password hashing

Passwords are hashed with Argon2id using:

- Memory cost: 19,456 KiB.
- Time cost: 2 iterations.
- Parallelism: 1 lane.
- A new automatically generated random salt for every hash.

Hashing is one-way. Finora later verifies a login attempt by asking Argon2 to compare the submitted password with the stored hash. The plaintext password is never stored.

## Manual PowerShell test

Use a synthetic address that does not belong to a real person:

```powershell
$body = @{
  fullName = "Abrar Ahmad"
  email = "finora-manual-test@example.invalid"
  password = "ExampleOnly#Finora2026"
  confirmPassword = "ExampleOnly#Finora2026"
} | ConvertTo-Json

Invoke-RestMethod `
  -Method Post `
  -Uri "http://localhost:5000/api/auth/register" `
  -ContentType "application/json" `
  -Body $body
```

This creates real development-database records. Use a unique address and remove the complete related account data deliberately after manual testing.

## Automated tests

Tests require explicit confirmation that the local environment points to the dedicated development database:

```powershell
cd backend
$env:CONFIRM_DEVELOPMENT_DATABASE="true"
npm test
```

The integration tests use unique synthetic emails. Cleanup queries target only those emails and their related records; they never truncate or reset the database.

## Production security considerations

- Use HTTPS for every registration request.
- Keep database credentials outside source control.
- Add security headers and trusted proxy configuration for the deployment platform.
- Use a shared rate-limit store when running multiple backend instances.
- Monitor abuse without logging passwords, password hashes, or full request bodies.
- Consider breached-password screening without arbitrary composition rules.
- Decide intentionally how to handle email enumeration.
- Implement email verification before treating an address as trusted.
- Add secure login, session or token handling, logout, and credential-recovery flows separately.
- Keep Argon2 parameters reviewable as production hardware and security guidance evolve.
