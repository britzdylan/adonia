# auth

`auth` is email registration, login, verification, and password reset.

| Field | Value |
|-------|-------|
| Depends on | `api` |
| Env | `APP_KEY` |
| Peer models | `#models/user`, `#models/password_reset` |
| Events | `Auth:RegisterUser`, `Auth:Login`, `Auth:Logout`, and the rest in `module.json` |
| Contracts | `UserStore`, `PasswordResetStore`, `SessionManager` |

HTTP, Lucid, and Vine stay in host adapters and optional stubs. See
[concepts](../guide/concepts.md).

## Add it

`auth` depends on [`api`](./api.md) (and the rest of core). `add`
installs those first when they aren't already in `adonia.json`.

```bash
npx adonia add auth
npx adonia add auth --with-adapters
npx adonia add auth --with-stubs
npx adonia add auth --with-routes --wire-routes
```

The host must provide `APP_KEY` (Adonis encryption). `add` prints a
hint when the key is missing from `.env`, `.env.example`, and
`start/env.ts`; it does not write the value.

`--with-stubs` or `--with-routes` copies `start/limiter.ts`. If
`@adonisjs/limiter` isn't in `package.json`, `add` prints
`node ace add @adonisjs/limiter`.

## What you get

Plain `add` copies the domain slice to `modules/auth/`:

| Path | Role |
|------|------|
| `service.ts` | `AuthService` |
| `events.ts` | `EventsList` augmentation |
| `options.ts` | Session strategy, token TTLs and reset token byte length |
| `contracts/` | Auth-only ports and DTOs |
| `module.json` | Manifest |

Optional stubs:

| Flag | Destination |
|------|-------------|
| `--with-models` / `--with-stubs` | `app/models/user.ts`, `password_reset.ts` |
| `--with-migrations` / `--with-stubs` | `database/migrations/` users, pending email, password resets |
| `--with-controllers` / `--with-stubs` | `app/controllers/auth_controller.ts` (implies adapters) |
| `--with-validators` / `--with-stubs` | `app/validators/auth.ts`, Vine rules, `providers/vine_provider.ts` |
| `--with-adapters` / `--with-stubs` / `--with-controllers` | `app/adapters/` Lucid stores, cookie and access-token sessions, `createSessionManager`, `createAuthService` |
| `--with-routes` | `start/routes/auth.ts` plus `start/limiter.ts` |
| `--with-tests` | `modules/auth/tests/` |

Peer models the Lucid adapters expect: `#models/user`,
`#models/password_reset`.

Register `providers/vine_provider.ts` in `adonisrc.ts` when you copy
validators. The example logout route needs named auth middleware from
`start/kernel.ts`.

## AuthService

Construct with a `UserStore`, a `PasswordResetStore`, and optional
`AuthOptions`. The adapter stub is `createAuthService()` from
`#adapters/auth`.

```ts
import { createAuthService } from '#adapters/auth'

const auth = createAuthService()
```

Override options at construction. Don't read env inside the service.

| Option | Default | Purpose |
|--------|---------|---------|
| `sessionStrategy` | `'cookie'` | `'cookie'` signs in with the `web` session guard; `'token'` returns an access token from the `api` guard. Used by `createSessionManager` |
| `verificationTtl` | `'2 Hours'` | Passed to `encryption.encrypt` for email verification |
| `passwordResetTtl` | `{ hours: 2 }` | Lifetime of a newly requested reset token |
| `passwordResetValidateTtl` | `{ minutes: 5 }` | Lifetime after `validatePasswordResetToken` rotates the token |
| `passwordResetTokenBytes` | `40` | Byte length for `string.generateRandom` in the Lucid reset store |

### registerUser

Creates an email user, issues an encrypted verification token, saves,
emits `Auth:RegisterUser`, and returns the `User`. The store must not
set `emailVerifiedAt` or the token itself.

### createNewVerificationToken

Re-issues a verification token for an existing user and emits
`Auth:CreateNewVerificationToken`. Hosts that resend activation email
call this behind their own rate limit.

### requestVerificationEmail

Takes an email address. For an unverified email-auth account it calls
`createNewVerificationToken`. For an unknown address, a verified
account, or a social-login account it does nothing and does not
throw. The response is the same in every case, so the route cannot
tell a caller which addresses have an account. The controller stub's
`activate/request` route uses it.

### loginByEmail

Verifies credentials through `UserStore.verifyCredentials`, opens a
session, emits `Auth:Login`, and returns `{ user, session }`.

If `emailVerifiedAt` is `null`, the method throws `E_ACCOUNT_UNVERIFIED`
with **no side effects**. It does not rotate the verification token.
To resend, call `createNewVerificationToken` from a dedicated route.

### activateUserAccount

Looks up the user by verification token, compares decrypted values,
sets `emailVerifiedAt`, clears the token, emits
`Auth:ActivateUserAccount`, and returns the user. Invalid or missing
tokens throw `E_INVALID_TOKEN`.

### requestPasswordReset

Loads the user by email, creates a reset row, and emits
`Auth:RequestPasswordReset` with `{ user, token }`. Listen for that
event to send mail. For an unknown address it does nothing and does
not throw, so the route cannot tell a caller which addresses have an
account. The validator stubs for these two routes therefore have no
`exists` rule.

### validatePasswordResetToken

Loads the reset by token. Expired or missing tokens throw
`E_INVALID_TOKEN`. On success it rotates the token with
`passwordResetValidateTtl` and returns the new `AuthPasswordReset`.
Use this when the user opens the reset link, before they submit a
new password.

### updatePassword

Validates the reset token, optionally logs the session out, updates
the password, deletes reset rows for that user, and emits
`Auth:ResetPassword`. Pass a `SessionManager` when you want the
current session cleared as part of the reset.

### logout

Calls `session.logout()` and emits `Auth:Logout` with `null`.

## Contracts you must implement

Skip `--with-adapters` only when you provide these ports yourself.

### UserStore

Shared with `account`. See [`api`](./api.md#shared-userstore). Auth
uses `createEmailUser`, `save`, `verifyCredentials`,
`findByVerificationToken`, `findByEmailOrFail`, `updatePassword`.

### PasswordResetStore

Host persistence for password-reset rows. The Lucid stub invalidates
existing tokens before creating a new one.

| Method | Behavior |
|--------|----------|
| `createForUser(userId, duration)` | Invalidate existing reset rows, then create a token |
| `findByToken(token)` | Lookup or `null` |
| `deleteForUser(userId)` | Remove reset rows |
| `refreshToken(reset, duration)` | Rotate token and expiry |
| `findUserByReset(reset)` | Resolve the owning `User` |

### SessionManager

Controllers pass a per-request implementation. Cookie sessions return
`{}`; access tokens return `{ token, expiresAt }`. The login response
always has `token`, `null` with cookies.

```ts
interface SessionManager {
  login(user: User): Promise<SessionResult>
  logout(): Promise<void>
}
```

The adapter stubs ship both, and the controllers get one from
`createSessionManager(ctx)`:

| Stub | Guard | When |
|------|-------|------|
| `WebSession` (default) | `web` session guard, HTTP-only cookie | Browser apps and SPAs |
| `LucidAccessTokenSession` | `api` access-tokens guard, bearer token | Mobile apps, CLIs, server-to-server |

**Cookie sessions (default).** Needs `@adonisjs/session` with its
middleware in `start/kernel.ts`, and `default: 'web'` in
`config/auth.ts`. An SPA on another origin needs CORS
`credentials: true` and must send requests with credentials.

**Access tokens.** Set `sessionStrategy: 'token'` in
`modules/auth/options.ts` (or pass it to `createSessionManager`), set
`default: 'api'` in `config/auth.ts`, and keep
`static accessTokens = DbAccessTokensProvider.forModel(User)` on the user
model with its access-tokens migration. Clients send
`Authorization: Bearer <token>`.

## Events

Import `#modules/auth/events` so the `EventsList` types load. Events
fire only when listed under `modules.auth.emits` in
`config/modules.ts`.

| Event | Payload |
|-------|---------|
| `Auth:RegisterUser` | `User` |
| `Auth:CreateNewVerificationToken` | `User` |
| `Auth:ActivateUserAccount` | `User` |
| `Auth:RequestPasswordReset` | `{ user: User; token: string }` |
| `Auth:ResetPassword` | `{ user: User }` |
| `Auth:Login` | `{ user: User }` |
| `Auth:Logout` | `null` |

## Exceptions

`AuthService` throws:

| Situation | Code |
|-----------|------|
| Unverified login | `E_ACCOUNT_UNVERIFIED` |
| Bad or expired verification / reset token | `E_INVALID_TOKEN` |

Credential failures come from `UserStore.verifyCredentials` (the
Lucid Auth finder). The exception handler maps those to the shared
JSON envelope.

These codes are listed as host-facing in `module.json` for
middleware and limiters; the service doesn't throw them today:

- `E_INVALID_CREDENTIALS`, `E_UNAUTHENTICATED`, `E_SESSION_EXPIRED`
- `E_FORBIDDEN`
- `E_TOO_MANY_ATTEMPTS`, `E_TOO_MANY_REQUESTS`

## Example routes

`--with-routes` copies a group prefixed `/api/v1/auth`, named
`adonia.auth`:

| Method | Path | Controller |
|--------|------|------------|
| POST | `/api/v1/auth/register` | `register` |
| POST | `/api/v1/auth/login` | `login` |
| POST | `/api/v1/auth/logout` | `logout` |
| POST | `/api/v1/auth/activate` | `activate` |
| POST | `/api/v1/auth/activate/request` | `sendAccountActivationEmail` |
| POST | `/api/v1/auth/password/forgot` | `requestPasswordReset` |
| POST | `/api/v1/auth/password/validate` | `validatePasswordReset` |
| POST | `/api/v1/auth/password/reset` | `updatePassword` |

Limiter calls on sensitive routes are commented out until you install
`@adonisjs/limiter` and uncomment the `.use(...)` lines.

## Rate limiters

`start/limiter.ts` (from `--with-routes` or `--with-stubs`) defines:

| Limiter | Key | Limit | Use on |
|---------|-----|-------|--------|
| `authLimiter` | IP | 5 / min | Login, register, password reset |
| `accountLimiter` | Signed-in user, else IP | 60 / min | Authenticated groups (after `middleware.auth()`) |
| `emailTargetLimiter` | Target email address | 3 / 15 min | Routes that send an email to an address in the request |
| `perResourceLimiter(name, param, n)` | Route parameter + IP | `n` / min | Public endpoints that take a resource id |

Every limiter is off in tests (`app.inTest`). Keying by user stops
people behind one office IP from sharing a budget. Keying by target
address stops rotating IPs from flooding one inbox; use it together
with `authLimiter`.

## Next steps

Add authenticated profile flows, or stop at domain-only auth:

1. Run migrations if you copied models: `node ace migration:run`.
2. Listen for `Auth:RegisterUser` and `Auth:RequestPasswordReset` to
   send mail (often through [`notification`](./notification.md)).
3. Add [`account`](./account.md) for profile, email change, password
   change, and deletion.
