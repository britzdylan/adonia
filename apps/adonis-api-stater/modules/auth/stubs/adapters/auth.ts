/**
 * Host Lucid factory for auth. Copied to app/adapters/auth.ts.
 * Import as `#adapters/auth`.
 */
import { AuthService } from '#modules/auth/service'
import { LucidUserStore } from './lucid_user_store.ts'
import { LucidPasswordResetStore } from './lucid_password_reset_store.ts'
import type { HttpContext } from '@adonisjs/core/http'
import type { SessionManager } from '#modules/auth/contracts/index'
import { defaultAuthOptions, type AuthOptions, type SessionStrategy } from '#modules/auth/options'
import { WebSession } from './web_session.ts'
import { LucidAccessTokenSession } from './lucid_access_token_session.ts'

export { LucidUserStore } from './lucid_user_store.ts'
export { LucidPasswordResetStore } from './lucid_password_reset_store.ts'
export { LucidAccessTokenSession } from './lucid_access_token_session.ts'
export { WebSession } from './web_session.ts'
export { toUser } from './map_user.ts'

/**
 * SessionManager for this request: a session cookie (`web` guard) by default,
 * or an access token (`api` guard) when the strategy is `token`.
 */
export function createSessionManager(
  ctx: HttpContext,
  strategy: SessionStrategy = defaultAuthOptions.sessionStrategy
): SessionManager {
  return strategy === 'token' ? new LucidAccessTokenSession(ctx) : new WebSession(ctx)
}

export function createAuthService(options: AuthOptions = defaultAuthOptions) {
  return new AuthService(
    new LucidUserStore(),
    new LucidPasswordResetStore(options.passwordResetTokenBytes),
    options
  )
}
