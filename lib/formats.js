/**
 * Supported balance endpoints.
 *
 * Each format has `requests(base)`, the paths to read, and `parse(bodies)`, which
 * returns a balance or undefined when the reply has a different shape. To support
 * another service, add a format here and list its id in ORDER.
 *
 * A balance is `{ amounts, period?, resetsAt?, available? }`, where the period that
 * `used` covers is `month` or `total`. Every amount is
 * `{ currency, remaining, limit, used }`; a null limit means that no limit is set,
 * and a null currency means that the service does not name its unit.
 */

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value)

/** Accept finite numbers and numeric strings. */
export function toNumber(value) {
  if (typeof value === 'string' && value.trim() !== '') value = Number(value)
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

const toCurrency = (value) => (typeof value === 'string' && /^[A-Za-z]{3}$/.test(value) ? value.toUpperCase() : null)

/** Read ISO 8601 text, or Unix time in seconds or milliseconds. */
export function toTime(value) {
  const number = toNumber(value)
  const time = number === undefined ? Date.parse(String(value ?? '')) : number < 1e11 ? number * 1000 : number
  return Number.isFinite(time) && time > 0 && time < 8.64e15 ? new Date(time).toISOString() : null
}

/** The API root: the base path without its trailing version segment. */
const rootOf = (base) => base.pathname.replace(/\/+$/, '').replace(/\/(v\d+|anthropic)$/, '')

/** One API and New API report this amount for a token without a quota. */
const UNLIMITED_USD = 100_000_000

export const FORMATS = {
  deepseek: {
    hosts: /^api\.deepseek\.com$/,
    requests: () => ['/user/balance'],
    parse([body]) {
      if (!isObject(body) || !Array.isArray(body.balance_infos)) return undefined
      const amounts = []
      for (const info of body.balance_infos) {
        const remaining = toNumber(info?.total_balance)
        if (remaining === undefined) return undefined
        amounts.push({ currency: toCurrency(info.currency), remaining, limit: null, used: null })
      }
      return { amounts, available: body.is_available !== false }
    },
  },

  openrouter: {
    hosts: /(^|\.)openrouter\.ai$/,
    requests: () => ['/api/v1/key'],
    parse([body]) {
      const data = body?.data
      if (!isObject(data) || !('limit_remaining' in data)) return undefined
      const used = toNumber(data.usage)
      const limit = data.limit === null ? null : toNumber(data.limit)
      if (used === undefined || limit === undefined) return undefined
      return {
        amounts: [{ currency: 'USD', remaining: limit === null ? null : toNumber(data.limit_remaining) ?? null, limit, used }],
        period: 'total',
      }
    },
  },

  'one-api': {
    requests: (base) => ['subscription', 'usage'].map((name) => `${rootOf(base)}/v1/dashboard/billing/${name}`),
    parse([subscription, usage]) {
      if (!isObject(subscription) || !isObject(usage)) return undefined
      const total = toNumber(subscription.hard_limit_usd)
      const cents = toNumber(usage.total_usage)
      if (total === undefined || cents === undefined) return undefined
      const used = cents / 100
      const limit = total >= UNLIMITED_USD ? null : total
      // The site decides whether these amounts are USD, CNY or tokens, and does not say which.
      return { amounts: [{ currency: null, remaining: limit === null ? null : limit - used, limit, used }], period: 'total' }
    },
  },
}

/** Detection order for a provider whose host is not recognized. */
export const ORDER = ['deepseek', 'openrouter', 'one-api']

/** Read `a.b.0.c` from parsed JSON. */
export function pick(body, path) {
  if (!path) return undefined
  let value = body
  for (const key of path.split('.')) {
    if (typeof value !== 'object' || value === null || !Object.hasOwn(value, key)) return undefined
    value = value[key]
  }
  return value
}

/** Build a format from the user's own endpoint settings. */
export function customFormat(custom) {
  return {
    requests: () => [custom.path],
    parse([body]) {
      const read = (path) => {
        const value = toNumber(pick(body, path))
        return value === undefined ? null : value / (custom.divisor || 1)
      }
      const used = read(custom.used)
      const limit = read(custom.limit)
      const remaining = read(custom.remaining) ?? (limit !== null && used !== null ? limit - used : null)
      if (remaining === null && used === null) return undefined
      return {
        amounts: [{ currency: toCurrency(pick(body, custom.currency) ?? custom.currency), remaining, limit, used }],
        period: custom.period,
        resetsAt: toTime(pick(body, custom.resetsAt)),
      }
    },
  }
}

const HEADER_NAME = /^[A-Za-z0-9!#$%&'*+.^_`|~-]+$/

/** Authentication headers; every built-in format uses a Bearer token. */
export function authHeaders(key, custom) {
  const name = custom?.header || 'Authorization'
  if (!HEADER_NAME.test(name)) return undefined
  const prefix = custom === undefined ? 'Bearer' : custom.prefix
  return { [name]: prefix ? `${prefix} ${key}` : key }
}
