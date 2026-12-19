# Changelog

## Unreleased

## 0.5.0 (2026-12-19)

### Added

- Upload error codes in the `constants` catalog, for host endpoints that
  refuse a request because of its files: `E_FILE_UPLOADS_NOT_IN_PLAN` (403),
  `E_FILE_TOO_LARGE` (413), `E_FILES_TOTAL_TOO_LARGE` (413),
  `E_FILE_TYPE_NOT_ALLOWED` (415), `E_TOO_MANY_FILES` (400) and
  `E_STORAGE_LIMIT_REACHED` (429).

### Fixed

- The release script now bumps internal workspace dependencies (such as the
  starter app's `adonia` range) and syncs `package-lock.json`.
- Hand-written notes under Unreleased are now the release notes as they are,
  instead of being merged with generated bullets from commit subjects.

## 0.4.0 (2026-12-18)

### Breaking

- The auth and account controller stubs now sign in with cookie sessions
  (the `web` session guard) by default. Login returns `token: null` and sets
  the session cookie. To keep access tokens, set
  `sessionStrategy: 'token'` in `modules/auth/options.ts` and
  `default: 'api'` in `config/auth.ts`.

### Added

- `WebSession` adapter stub and `createSessionManager(ctx, strategy)`, which
  returns `WebSession` or `LucidAccessTokenSession`.
- `sessionStrategy` auth option (`'cookie'` by default, or `'token'`).
- The account delete stub ends the session after closing the account.

### Security

- The `updateProfile` validator stub no longer accepts `avatarKey`. A client
  could set it to any storage key, and the next avatar change deleted that
  object. Set avatar keys only from a host upload handler.

### Fixed

- The `api` provider typed pagination metadata as Lucid's
  `SimplePaginatorMetaKeys` (key names, all strings), which fails to
  typecheck with `@adonisjs/http-transformers` 2.3.3 and
  `@adonisjs/lucid` 22.5. It now uses its own `LucidPaginationMetaData`.

## 0.3.0 (2026-11-20)

### Breaking

- `CreemClient` requires `cancelSubscription(subscriptionId)` and
  `SubscriptionStore` requires `findNotEndedByUserId(userId, endedStatuses)`.
  Custom adapters must add them; the Lucid, creem_io and test stubs have them.
- A validation error `message` is now `E_VALIDATION_ERROR` (or an
  `E_VALIDATION_ERROR_*` code from a custom rule), not Vine's first field
  message. Field messages stay in `errors`.
- `AuthService.requestPasswordReset` no longer throws for an unknown address;
  it does nothing. The resend-activation and forgot-password validator stubs
  no longer have the `exists` rule.
- The `DELETE /api/v1/account` controller stub calls `closeAccount` and needs
  `password` in the body.

### Added

- add toMailRecipient and formatMailAddress
- strip HTML from strings and nested JSON input
- add Slack and Discord incoming-webhook messages
- add host-defined plans and PlanService
- track email delivery through a header reference
- add per-user, per-address and per-resource limiter presets
- add list, CSV, batch and content negotiation helpers
- add safe HTTP requests to user-supplied URLs
- add email preferences and the in-app inbox
- close an account with a password and closure steps
- render every error code through the envelope and add ApiException data
- adonisjs create api
- enhance adonis-api-stater with drive and mail configurations

### Fixed

- do not reveal which addresses have an account
- make scaffold work on a new starter-kit app
- stop leaking password hash and verification token in responses

### Changed

- remove deprecated adapters and controllers from adonis-api-stater

## 0.2.3 (2026-10-01)

### Fixed

- skip prepack scripts during npm pack in smoke tests

## 0.2.2 (2026-10-01)

### Added

- add rate limiting configuration to adonis-api-stater

## 0.2.1 (2026-10-01)

### Added

- update adonis-api-stater to version 0.2.0 and add new adapters

### Changed

- streamline CI and publish workflows, update typecheck command

### Documentation

- enhance module interface documentation and references

## 0.2.0 (2026-10-01)

### Breaking

- `adonia add` no longer copies host stubs (`models`, `migrations`,
  `controllers`, `validators`) by default. Use `--with-stubs` or the
  granular `--with-models` / `--with-migrations` / `--with-controllers` /
  `--with-validators` flags.
- Removed `--skip-stubs` (no longer needed; stubs are opt-in).
- Lucid / SDK adapters are no longer in the default module copy or the
  `api` core set. Use `--with-adapters` (also implied by `--with-stubs`
  and `--with-controllers`). Destination is `app/adapters/`.

### Added

- Opt-in scaffolding: `--with-stubs`, `--with-models`,
  `--with-migrations`, `--with-controllers`, `--with-validators`,
  `--with-adapters`, `--with-routes`, `--wire-routes`.
- Route stubs under `stubs/routes/` for `auth` and `account`; copied to
  `start/routes/<name>.ts` and optionally mounted via `--wire-routes`.
- `adonia init --scaffold` installs every registry feature module with
  stubs + routes wired (implies `--wire`).
- CLI hardening: safe `server` import on `--wire`, do not mark
  `installed` on file conflicts, fail closed on `github:` registries,
  `check` enforces `registryDependencies` and warns on `configKeys`.
- Auth stubs: logout, password/validate, activate/request; Vine
  unique/exists/validToken/validPassword rules + provider; limiter
  example. `--with-validators` copies `providers/`; `--with-routes`
  and `--with-stubs` copy `start/limiter.ts`.
- Drive and Mail adapter stubs (`DriveAvatarStorage`,
  `AdonisMailTransport`). `add` and `check` warn when those stubs (or
  the limiter example) are present but `@adonisjs/drive`,
  `@adonisjs/mail`, or `@adonisjs/limiter` is missing, and print
  `node ace add @adonisjs/<pkg>`.
- Account stubs: `GET /user`, notification preferences, inbox, and
  `DELETE /account`; Vine confirmation, `normalizeEmail`, name
  trim/maxLength, and `updateNotificationsValidator`. `accountLimiter`
  (60/min) lives next to `authLimiter` in `start/limiter.ts`.
- add release script and update publish workflow
- refine documentation for Adonia CLI and modules
- update documentation and deployment configuration for Cloudflare Workers
- update GitHub Actions workflow for Cloudflare deployment
- integrate VitePress Carbon theme for documentation site
- refine documentation for Adonia CLI and modules
- update documentation for Adonia CLI and modules
- enhance README documentation for Adonia CLI

### Changed

- Removed portable no-op Mail / Drive / in-app notification adapters
  from the module `files` set. Adonis packages are assumed installed and
  configured, or the CLI tells you to add them.

## 0.1.0

- Turborepo extract: `packages/modules` (adonia CLI) + `apps/adonis-api-stater` fixture.
