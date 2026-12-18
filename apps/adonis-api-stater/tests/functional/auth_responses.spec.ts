import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import db from '@adonisjs/lucid/services/db'
import type { HttpContext } from '@adonisjs/core/http'
import User from '#models/user'
import { createSessionManager, LucidAccessTokenSession, WebSession } from '#adapters/auth'

const password = 'Passw0rdAA'

/**
 * Guards what the auth/account stubs return over HTTP: no verification
 * token, no Lucid internals, and a success envelope for `data: null`.
 */
test.group('Auth and account HTTP responses', (group) => {
  group.setup(() => testUtils.db().migrate())
  group.each.setup(() => testUtils.db().truncate())

  async function registerAndLogin(client: any, email: string) {
    const register = await client
      .post('/api/v1/auth/register')
      .json({ email, password, password_confirmation: password })
    const row = await db.from('users').where('email', email).firstOrFail()
    await client.post('/api/v1/auth/activate').json({ token: row.email_verification_token })
    const login = await client.post('/api/v1/auth/login').json({ email, password })
    const user = await User.findByOrFail('email', email)
    return { register, login, user }
  }

  test('register and login do not return the verification token', async ({ client, assert }) => {
    const { register, login } = await registerAndLogin(client, 'a@example.com')

    register.assertStatus(201)
    assert.notProperty(register.body().data, 'emailVerificationToken')
    assert.equal(register.body().data.email, 'a@example.com')

    login.assertStatus(200)
    assert.notProperty(login.body().data.user, 'emailVerificationToken')
  })

  test('login keeps a cookie session and returns no token', async ({ client, assert }) => {
    const { login } = await registerAndLogin(client, 'e@example.com')

    login.assertStatus(200)
    assert.isNull(login.body().data.token)
    assert.exists(login.cookie('adonis-session'))
  })

  test('the session strategy picks the session manager', async ({ assert }) => {
    const ctx = {} as HttpContext
    assert.instanceOf(createSessionManager(ctx), WebSession)
    assert.instanceOf(createSessionManager(ctx, 'cookie'), WebSession)
    assert.instanceOf(createSessionManager(ctx, 'token'), LucidAccessTokenSession)
  })

  test('GET /user returns the public user, not the Lucid row', async ({ client, assert }) => {
    const { user } = await registerAndLogin(client, 'b@example.com')

    const response = await client.get('/api/v1/user').loginAs(user)

    response.assertStatus(200)
    const body = JSON.stringify(response.body())
    assert.notInclude(body, '$attributes')
    assert.notInclude(body, '$scrypt')
    assert.notProperty(response.body().data, 'password')
    assert.notProperty(response.body().data, 'emailVerificationToken')
    assert.equal(response.body().data.email, 'b@example.com')
  })

  test('email change does not return the confirmation token', async ({ client, assert }) => {
    const { user } = await registerAndLogin(client, 'c@example.com')

    const response = await client
      .post('/api/v1/account/email')
      .loginAs(user)
      .json({ email: 'c2@example.com' })

    response.assertStatus(200)
    assert.equal(response.body().data.pendingEmail, 'c2@example.com')
    assert.notProperty(response.body().data, 'emailVerificationToken')
  })

  test('profile update ignores an avatarKey from the client', async ({ client, assert }) => {
    const { user } = await registerAndLogin(client, 'f@example.com')

    const response = await client
      .patch('/api/v1/account/profile')
      .loginAs(user)
      .json({ firstName: 'Ann', avatarKey: '../secret.txt' })

    response.assertStatus(200)
    await user.refresh()
    assert.equal(user.firstName, 'Ann')
    assert.isNull(user.avatarKey)
  })

  test('endpoints with no payload answer 200 with data null', async ({ client }) => {
    const { user } = await registerAndLogin(client, 'd@example.com')

    const forgot = await client
      .post('/api/v1/auth/password/forgot')
      .json({ email: 'd@example.com' })
    forgot.assertStatus(200)
    forgot.assertBodyContains({ success: true, data: null })

    const logout = await client.post('/api/v1/auth/logout').loginAs(user)
    logout.assertStatus(200)
    logout.assertBodyContains({ success: true, data: null })
  })
})
