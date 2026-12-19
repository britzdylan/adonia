# api

`api` is the shared HTTP and domain base every other module sits on:
JSON envelope, `ApiService`, `ctx.respond`, exception handler.

`init` installs it with `types`, `constants`, and `contracts`. No
stubs, npm dependencies, env keys, or domain events. Domain versus
stubs: [concepts](../guide/concepts.md).

## Add it

Run `init` on an AdonisJS app. You don't add `api` by itself unless
you're recovering a host that skipped core:

```bash
npx adonia init --wire
# or, if core is missing later:
npx adonia add api
```

`add api` always expands to `types`, `constants`, and `contracts`.
`init --wire` also registers the provider, error handler, import
aliases, and an empty `config/modules.ts`. See
[host wiring](../guide/host-wiring.md).

`api` has no stubs, npm dependencies, env keys, or domain events.

## What you get

The domain slice lands under `modules/api/`:

| File | Role |
|------|------|
| `service.ts` | `ApiService` base class |
| `envelope.ts` | Runtime helpers (`prepareError`, type guards) |
| `exception.ts` | `ApiException` carrier |
| `exception_handler.ts` | Global JSON exception handler |
| `provider.ts` | Registers `ctx.respond` and `ctx.serialize` |
| `pagination.ts` | `resolvePage`, `containsPattern`, `toPageResult` |
| `csv.ts` | `toCsv`, `csvCell`, `csvDownloadHeaders` |
| `batch.ts` | `runBatch`, `registerScheduleSafely` |
| `force_json_middleware.ts` | Forces JSON; `clientAcceptsHtml` |
| `module.json` | Manifest |

`--with-validators` also copies `app/validators/pagination.ts`
(`paginationFields`).

Core packages copy next to it:

| Package | Import | Contents |
|---------|--------|----------|
| `types` | `#modules/types` | Envelope types, `ModuleActionConfig`, `IUserModel` |
| `constants` | `#constants` | `exceptions`, `responseCodes`, `defineCodes` |
| `contracts` | `#modules/contracts` | Shared `User` and `UserStore` |

Host wiring must provide these import aliases (or `init --wire` does):

- `#modules/*` → `./modules/*.js`
- `#modules/types` → `./modules/types/index.js`
- `#modules/contracts` → `./modules/contracts/index.js`
- `#constants` / `#constants/*` → `./modules/constants/`
- `#adapters/*` → `./app/adapters/*.js`

## Response envelope

Controllers and hosts build envelopes. Domain services under
`modules/` return DTOs and throw `ApiException` instead of wrapping
results.

A success body looks like this:

```json
{
  "success": true,
  "message": "M_AUTH_LOGIN",
  "data": { "id": 1, "email": "ada@example.com" }
}
```

`message` is a string or `null`. We recommend the codes in
`#constants/responseCodes` (`M_AUTH_LOGIN`, `M_PROFILE_UPDATED`, and
the rest) so clients can switch on a stable token.

A paginated success body adds required `meta`:

```json
{
  "success": true,
  "message": null,
  "data": [],
  "meta": {
    "total": 40,
    "page": 1,
    "pageSize": 20,
    "totalPages": 2
  }
}
```

A failure body looks like this:

```json
{
  "success": false,
  "message": "E_INVALID_TOKEN",
  "status": 400
}
```

Vine validation failures keep the same envelope and add an `errors`
array of field messages. `message` is `E_VALIDATION_ERROR`, or the
first field message when it is already an `E_VALIDATION_ERROR_*` code.

## ApiService

`ApiService` is the base class for feature domain services. It
exposes envelope helpers for controllers and `emitSafe` for domain
events.

```ts
import ApiService from '#modules/api/service'

export class AuthService extends ApiService {
  namespace = 'auth'
}
```

`namespace` selects `config/modules.ts` under `modules.<namespace>`.
If `namespace` is `null` (the default on the base class),
`resolveConfig()` returns `null` and `emitSafe` logs a warning and
returns.

### Envelope helpers

Call these from controllers and hosts, not from domain services:

- `prepareResponse(data, message?)` — success envelope
- `preparePaginatedResponse(data, total, params?)` — success plus
  `meta` (`page` defaults to `1`, `pageSize` defaults to
  `data.length`)
- `prepareError(message, status?)` — failure envelope (also
  exported from `#modules/api/envelope`)

### emitSafe

`emitSafe(eventName, payload)` emits a typed Adonis event when:

1. `config/modules.ts` has an entry for `this.namespace`.
2. That entry's `emits` array includes `eventName`.

Listener errors are caught and logged. They don't fail the use case.
Import the module's `events.ts` file so the `EventsList`
augmentation loads.

<!-- prettier-ignore -->
> [!NOTE]
> `add` merges each feature module's `events` list into
> `config/modules.ts`. Remove a name from `emits` when you want to
> silence that event without changing the service.

## ctx.respond

The API provider boots `HttpContext.respond` and `HttpContext.serialize`.
`respond` takes an envelope, serializes `data` through Adonis
transformers without double-wrapping, and returns the shared JSON
shape. On `success: false` it sets the HTTP status from
`result.status` (default `400`).

```ts
return ctx.response.ok(
  await ctx.respond({
    success: true,
    message: responseCodes.AUTH_LOGIN.code,
    data: { user: toPublicUser(user), token: sessionResult.token ?? null },
  })
)
```

`data: null` passes through as `null`. Lucid rows (and arrays of
them) go through `row.serialize()`, so columns marked
`serializeAs: null` stay out of the response.

Return `toPublicUser(user)` from `#modules/contracts/index`, not
the `User` DTO. The DTO carries `emailVerificationToken`, which
must only reach the user by email.

Register the provider in `adonisrc.ts`:

```ts
() => import('#modules/api/provider'),
```

## Exception handler

`#modules/api/exception_handler` formats every JSON error through
`prepareError`. Adonis package errors, `ApiException`, and unknown
failures share one shape. `debug` is forced off so clients get a
stable envelope in every environment.

Status codes `400`, `401`, `403`, `404`, and `422` are ignored in
`report` so expected client errors stay quiet.

Point the HTTP server at it in `start/kernel.ts`:

```ts
server.errorHandler(() => import('#modules/api/exception_handler'))
```

`init --wire` also writes `app/exceptions/handler.ts` as a re-export
of that module.

Throw domain errors with `ApiException`:

```ts
import ApiException from '#modules/api/exception'
import { exceptions } from '#constants/exceptions'

throw ApiException.from(exceptions.INVALID_TOKEN)
```

Attach details for the client with `withData`. `message` stays the
code; the details go in `data`:

```ts
throw ApiException.withData(exceptions.FORBIDDEN, { reason: 'paused' })
// → { success: false, message: 'E_FORBIDDEN', status: 403, data: { reason: 'paused' } }
```

Three rules keep `message` a code for every error:

| Error | Rendered as |
|-------|-------------|
| Vine validation failure | `E_VALIDATION_ERROR`, or the first field message when it is already a code that starts with `E_VALIDATION_ERROR_` (from a custom rule). Vine's sentences stay in `errors`. |
| `E_INVALID_CREDENTIALS` (`@adonisjs/auth`) | The envelope, not the package's own JSON shape |
| `E_TOO_MANY_REQUESTS` (`@adonisjs/limiter`) | The envelope, with the limiter's `Retry-After` and `X-RateLimit-*` headers kept |

The last two errors render themselves in their package. The handler
matches them by code in `envelopedErrorCodes`, so the module does not
import either package. Add codes in a host subclass for other
self-rendering errors.

## Exception catalog

`#constants/exceptions` is the shared code table. Feature services
throw some of these; others are documented for host middleware
(auth guards, rate limiters, upload limits). Hosts extend the table
with `defineCodes` in `app/constants/`.

| Key | HTTP | Code | Thrown by |
|-----|------|------|-----------|
| `INVALID_CREDENTIALS` | 401 | `E_INVALID_CREDENTIALS` | Host auth |
| `UNAUTHENTICATED` | 401 | `E_UNAUTHENTICATED` | Host auth |
| `SESSION_EXPIRED` | 401 | `E_SESSION_EXPIRED` | Host auth |
| `ACCOUNT_UNVERIFIED` | 403 | `E_ACCOUNT_UNVERIFIED` | `auth` |
| `FORBIDDEN` | 403 | `E_FORBIDDEN` | Host authorization |
| `SAME_EMAIL` | 400 | `E_SAME_EMAIL` | `account` |
| `INVALID_PASSWORD` | 400 | `E_INVALID_PASSWORD` | `account` |
| `INVALID_TOKEN` | 400 | `E_INVALID_TOKEN` | `auth`, `account` |
| `PAYLOAD_TOO_LARGE` | 413 | `E_PAYLOAD_TOO_LARGE` | Host uploads |
| `FILE_UPLOADS_NOT_IN_PLAN` | 403 | `E_FILE_UPLOADS_NOT_IN_PLAN` | Host uploads (the owner's plan has no file uploads) |
| `FILE_TOO_LARGE` | 413 | `E_FILE_TOO_LARGE` | Host uploads (one file over its limit) |
| `FILES_TOTAL_TOO_LARGE` | 413 | `E_FILES_TOTAL_TOO_LARGE` | Host uploads (all files of a request over the total limit) |
| `FILE_TYPE_NOT_ALLOWED` | 415 | `E_FILE_TYPE_NOT_ALLOWED` | Host uploads |
| `TOO_MANY_FILES` | 400 | `E_TOO_MANY_FILES` | Host uploads |
| `STORAGE_LIMIT_REACHED` | 429 | `E_STORAGE_LIMIT_REACHED` | Host uploads (the owner's storage is full) |
| `EMAIL_EXISTS` | 409 | `E_EMAIL_EXISTS` | `account` |
| `TOO_MANY_ATTEMPTS` | 429 | `E_TOO_MANY_ATTEMPTS` | Host limiter |
| `TOO_MANY_REQUESTS` | 429 | `E_TOO_MANY_REQUESTS` | Host limiter |
| `VALIDATION_ERROR` | 422 | `E_VALIDATION_ERROR` | Exception handler |
| `NOTIFICATION_NOT_FOUND` | 404 | `E_NOTIFICATION_NOT_FOUND` | `notification` (inbox) |
| `ACCOUNT_CLOSURE_FAILED` | 502 | `E_ACCOUNT_CLOSURE_FAILED` | `account` (`closeAccount`) |

The exception handler puts `error.code` (or `error.message`) in
`message`. Clients therefore see `E_INVALID_TOKEN`, not a localized
sentence, unless you throw with an explicit `message` option.

## Lists and search

Every list endpoint should have the same bounds. Validate with the
`paginationFields` stub, then clamp again before the query:

```ts
import vine from '@vinejs/vine'
import { paginationFields } from '#validators/pagination'
import { containsPattern, resolvePage, toPageResult } from '#modules/api/pagination'
import { preparePaginated } from '#modules/api/envelope'

const listValidator = vine.create(vine.object({ ...paginationFields }))

const query = await request.validateUsing(listValidator)
const { page, pageSize } = resolvePage(query) // page ≥ 1, 1 ≤ pageSize ≤ 100
const q = Project.query().where('userId', user.id)
if (query.search) q.whereILike('name', containsPattern(query.search))
const { rows, total } = toPageResult(
  await q.orderBy('createdAt', 'desc').orderBy('id', 'desc').paginate(page, pageSize)
)
return response.ok(preparePaginated(rows, total, { page, pageSize }))
```

| Helper | Does |
|--------|------|
| `resolvePage(params, bounds?)` | Integers, page at least 1, page size from 1 to `maxPageSize` (default 25 / 100) |
| `containsPattern(term)` | Escapes `%`, `_`, `\` so the term matches as typed. SQLite needs `ESCAPE '\'` |
| `toPageResult(paginator)` | Lucid paginator → `{ rows, total }` for a repository to return |
| `preparePaginated(data, total, params)` | The paginated envelope, for controllers that do not extend `ApiService` |

End the sort on a unique column (`id`), so rows with the same
timestamp do not repeat or go missing between pages.

## CSV export

`toCsv(rows)` quotes every cell, writes objects as JSON and dates as
ISO, and adds a UTF-8 byte order mark and CRLF line endings for
Excel. A cell that starts with `=`, `+`, `-`, `@`, tab or carriage
return gets a leading `'`, so a spreadsheet shows it as text and does
not run it (CSV injection).

```ts
import { csvDownloadHeaders, toCsv } from '#modules/api/csv'

for (const [name, value] of Object.entries(csvDownloadHeaders('orders.csv'))) {
  response.header(name, value)
}
return response.send(toCsv([header, ...lines]))
```

## Batch jobs

`runBatch(items, handler, { onError })` runs the handler for each
item. The handler returns `'done'` or `'skipped'`. A thrown error is
counted as `failed` and the batch continues. The result is
`{ done, skipped, failed }`. Give the job that calls it no automatic
retries, or a retry repeats the items that already worked.

`registerScheduleSafely(name, register, onError)` registers a
recurring schedule at boot. If it fails (for example the queue store
is down), it calls `onError` and the app still starts. Give the
schedule a fixed id so each boot updates one schedule.

## HTML and JSON from one route

`#modules/api/force_json_middleware` replaces the starter kit's
force-JSON middleware in `start/kernel.ts`. It sets
`Accept: application/json` so framework errors render as JSON, and it
keeps the header the client sent. `clientAcceptsHtml(request)` is
true when the client asked for `text/html` by name, as a browser does
when it posts a plain HTML form. Scripts that use fetch get false.

```ts
server.use([() => import('#modules/api/force_json_middleware')])

if (clientAcceptsHtml(request)) return view.render('pages/thanks')
return response.ok(await ctx.respond({ success: true, message: null, data }))
```

## Shared UserStore

`#modules/contracts` exports `User`, `RegisterUserInput`,
`AuthMethod`, and `UserStore`. `auth` and `account` depend on this
port. The Lucid adapter is an `auth` stub, not part of `api`.

`UserStore` must:

- Persist new email users without setting `emailVerifiedAt` or the
  verification token (the auth service owns that flow).
- Hash passwords on create and `updatePassword`.
- Map persistence models to the portable `User` DTO on the way out.

## Next steps

Wire a host, then add a feature module:

1. Confirm [host wiring](../guide/host-wiring.md) registered the
   provider and exception handler.
2. Add [`auth`](./auth.md) for accounts, or
   [`notification`](./notification.md) if you only need dispatch.
3. Read the [module interface](../guide/module-interface.md) when
   you author your own slice, then
   [`module.json`](../reference/module-json.md) for fields.
