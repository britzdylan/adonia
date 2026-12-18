/**
 * SessionManager using the Adonis `web` session guard (HTTP-only cookie).
 * Copied to app/adapters/web_session.ts.
 *
 * Needs @adonisjs/session, the session middleware in start/kernel.ts, a `web`
 * sessionGuard in config/auth.ts, and CORS `credentials: true` for SPAs on
 * another origin. Login returns no token; the browser keeps the cookie.
 */
import type { HttpContext } from '@adonisjs/core/http'
import UserModel from '#models/user'
import type { User } from '#modules/contracts/index'
import type { SessionManager, SessionResult } from '#modules/auth/contracts/index'

export class WebSession implements SessionManager {
  constructor(private ctx: HttpContext) {}

  async login(user: User): Promise<SessionResult> {
    const model = await UserModel.findOrFail(user.id)
    await this.ctx.auth.use('web').login(model)
    return {}
  }

  async logout(): Promise<void> {
    await this.ctx.auth.use('web').logout()
  }
}
