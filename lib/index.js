/**
 * Host half: finds the configured providers, reads their balances and registers /balance.
 *
 * A key is resolved for one request, sent only to its provider's own origin, and
 * dropped. The page and /balance receive amounts and states, never keys or addresses.
 */
import { createHash } from 'node:crypto'
import z from '@deepseek-ai/schemastery'
import { credentialRef } from '@deepseek-ai/dsh-credentials'
import { Remote, TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol'
import { authHeaders, customFormat, FORMATS, ORDER } from './formats.js'
import { getJson, trustedBase } from './http.js'
import { configuredProviders } from './providers.js'
import { commandDescription, commandText, describe, LANGUAGES } from './text.js'

const REQUEST_TIMEOUT_MS = 10_000
/** Wait after a conversation turn, so that the service has recorded its cost. */
const SETTLE_MS = 1500
/** A provider without a supported endpoint is not asked again for a day. */
const UNSUPPORTED_MS = 24 * 60 * 60_000
/** Detection that failed on the network is tried again after this time. */
const UNREACHABLE_MS = 15 * 60_000

const providerSettings = z.object({
  format: z.union(['auto', ...ORDER, 'custom', 'off']).default('auto'),
  path: z.string().default(''),
  header: z.string().default('Authorization'),
  prefix: z.string().default('Bearer'),
  remaining: z.string().default(''),
  limit: z.string().default(''),
  used: z.string().default(''),
  period: z.union(['total', 'month']).default('total'),
  currency: z.string().default(''),
  resetsAt: z.string().default(''),
  divisor: z.number().default(1),
})

const digest = (...parts) => createHash('sha256').update(JSON.stringify(parts)).digest('base64')

/** Reads balances and remembers which format each provider uses. */
class BalanceReader {
  #ctx
  #config
  /** Provider id to `{ identity, format }` or `{ identity, retryAt }`. */
  #detected = new Map()
  #results = []
  #readAt = 0
  #pending
  #again = false

  constructor(ctx, config) {
    this.#ctx = ctx
    this.#config = config
  }

  get intervalMs() {
    return this.#config.refreshMinutes.get() * 60_000
  }

  /** The last results, read again when they are older than the refresh interval. */
  async read() {
    return this.#pending !== undefined || Date.now() - this.#readAt >= this.intervalMs ? this.refresh() : this.#results
  }

  /** Read now. Concurrent callers share one read; a request made meanwhile adds one more. */
  refresh() {
    if (this.#pending !== undefined) {
      this.#again = true
      return this.#pending
    }
    this.#pending = (async () => {
      try {
        do {
          this.#again = false
          this.#results = await Promise.all(configuredProviders(this.#ctx).map((provider) => this.#load(provider)))
          this.#readAt = Date.now()
        } while (this.#again)
        return this.#results
      } finally {
        this.#pending = undefined
      }
    })()
    return this.#pending
  }

  async #load({ id, name, baseURL, keyRef }) {
    const result = (state, extra) => ({ id, name, state, updatedAt: Date.now(), ...extra })
    const settings = this.#config.providers.get()[id] ?? { format: 'auto' }
    if (settings.format === 'off') return result('off')
    const base = trustedBase(baseURL)
    if (base === undefined) return result('unsupported')

    const known = settings.format !== 'auto' ? settings.format : ORDER.find((format) => FORMATS[format].hosts?.test(base.hostname))
    let key
    try {
      key = (await this.#ctx.credentials.resolve(credentialRef(keyRef)))?.value
    } catch {
      key = undefined
    }
    if (key === undefined) return result(known === undefined ? 'unsupported' : 'no-key')

    const custom = known === 'custom' ? settings : undefined
    if (custom !== undefined && !custom.path.startsWith('/')) return result('error', { reason: 'format' })
    const headers = authHeaders(key, custom)
    if (headers === undefined) return result('error', { reason: 'format' })
    const attempt = (format) => this.#attempt(format, base, headers)

    if (known !== undefined) {
      const { balance, statuses } = await attempt(custom === undefined ? FORMATS[known] : customFormat(custom))
      return balance === undefined ? result('error', { reason: reasonOf(statuses) }) : result('ok', { format: known, ...balance })
    }

    const identity = digest(base.href, key)
    const remembered = this.#detected.get(id)
    if (remembered?.identity === identity) {
      if (remembered.format !== undefined) {
        const { balance, statuses } = await attempt(FORMATS[remembered.format])
        return balance === undefined
          ? result('error', { reason: reasonOf(statuses) })
          : result('ok', { format: remembered.format, ...balance })
      }
      if (Date.now() < remembered.retryAt) return result('unsupported')
    }
    let reachable = true
    for (const format of ORDER) {
      const { balance, statuses } = await attempt(FORMATS[format])
      if (balance !== undefined) {
        this.#detected.set(id, { identity, format })
        return result('ok', { format, ...balance })
      }
      if (statuses.some((status) => status === 0 || status >= 500)) {
        reachable = false
        break
      }
    }
    this.#detected.set(id, { identity, retryAt: Date.now() + (reachable ? UNSUPPORTED_MS : UNREACHABLE_MS) })
    return result('unsupported')
  }

  /** Read one format; stops at the first path that does not answer with JSON. */
  async #attempt(format, base, headers) {
    const bodies = []
    const statuses = []
    for (const path of format.requests(base)) {
      const { status, body } = await getJson(base, path, headers, REQUEST_TIMEOUT_MS)
      statuses.push(status)
      if (body === undefined) return { statuses }
      bodies.push(body)
    }
    return { balance: format.parse(bodies), statuses }
  }
}

function reasonOf(statuses) {
  const last = statuses.at(-1)
  return last === 401 || last === 403 ? 'unauthorized' : last === 200 || last === 404 ? 'format' : 'unavailable'
}

/** The language selected in DSH, or the system language when none is selected. */
function languageOf(ctx) {
  let selected
  for (const entry of ctx.get('loader')?.entries() ?? []) {
    if (entry.options.id === 'locale') selected = entry.fiber?.config?.preference
  }
  if (typeof selected?.get === 'function') selected = selected.get()
  const language = selected ?? Intl.DateTimeFormat().resolvedOptions().locale
  return language.toLowerCase().startsWith('zh') ? 'zh' : 'en'
}

export default class ProviderCredits extends TypertRemoteService {
  static inject = ['credentials', 'commands', 'typert']

  static Config = z.object({
    refreshMinutes: z.number().min(1).max(1440).default(5).volatile(),
    placement: z.union(['auto', 'sidebar', 'composer', 'both']).default('auto').volatile(),
    providers: z.dict(providerSettings).default({}).volatile(),
  })

  constructor(ctx, config) {
    super(ctx, 'providerCredits', { namespace: 'providerCredits' })
    const reader = new BalanceReader(ctx, config)
    this.reader = reader
    this.settings = config
    // Same effect as writing @Remote above each method, without a build step.
    for (const name of ['read', 'refresh']) {
      Remote(this[name], { kind: 'method', name, static: false, private: false, addInitializer: (run) => run.call(this) })
    }

    let settle
    ctx.on('session/event', (_session, event) => {
      if (event?.type !== 'turn/end') return
      clearTimeout(settle)
      settle = setTimeout(() => void reader.refresh(), SETTLE_MS)
    })
    ctx.effect(() => () => clearTimeout(settle), 'provider-credits: pending read')

    ctx.effect(() => ctx.commands.register({
      name: 'balance',
      description: commandDescription(languageOf(ctx)),
      handler: async ({ agent }) => {
        const selected = agent.model?.current?.()?.provider ?? agent.options?.provider
        const shown = (await reader.refresh()).filter(({ state }) => state === 'ok' || state === 'error')
          .sort((a, b) => Number(b.id === selected) - Number(a.id === selected))
        return { kind: 'success', text: commandText(shown, languageOf(ctx)) }
      },
    }), 'provider-credits: /balance')
  }

  /** Results for the page, read again only when they are due. */
  async read() {
    return this.view(await this.reader.read())
  }

  /** Results for the page, read now. */
  async refresh() {
    return this.view(await this.reader.refresh())
  }

  view(results) {
    return {
      refreshMinutes: this.settings.refreshMinutes.get(),
      placement: this.settings.placement.get(),
      providers: results.map((result) => ({
        id: result.id,
        name: result.name,
        state: result.state,
        format: result.format ?? null,
        updatedAt: result.updatedAt,
        text: result.state === 'off' || result.state === 'unsupported'
          ? null
          : Object.fromEntries(LANGUAGES.map((lang) => {
            const { summary, rows, hint } = describe(result, lang)
            return [lang, { summary, rows, hint: hint ?? null }]
          })),
      })),
    }
  }
}
