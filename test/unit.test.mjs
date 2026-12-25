import assert from 'node:assert/strict'
import { test } from 'node:test'
import { authHeaders, customFormat, FORMATS, pick, toNumber, toTime } from '../lib/formats.js'
import { getJson, trustedBase } from '../lib/http.js'
import { commandText, describe, money } from '../lib/text.js'
import { KEY, startProvider } from './fake-provider.mjs'

const paths = (format, base) => FORMATS[format].requests(new URL(base))

test('keys are sent only to https addresses or this machine', () => {
  for (const url of ['https://api.example.com/v1', 'http://localhost:8080', 'http://127.0.0.1/v1', 'http://[::1]:80']) assert.ok(trustedBase(url), url)
  for (const url of ['http://api.example.com', 'http://localhost.example.com', 'https://user:pass@api.example.com', 'ftp://localhost', 'text', undefined]) assert.equal(trustedBase(url), undefined, url)
})

test('requests stay on the origin, do not follow redirects and are bounded', async (t) => {
  const target = await startProvider('deepseek')
  const provider = await startProvider('deepseek')
  t.after(() => Promise.all([target.close(), provider.close()]))
  const base = new URL(provider.url)
  const read = (path) => getJson(base, path, { authorization: `Bearer ${KEY}` }, 300)

  assert.equal((await read('/user/balance')).body.is_available, true)
  assert.deepEqual(await read(`//${new URL(target.url).host}/user/balance`), { status: 0 })
  provider.state.location = `${target.url}/user/balance`
  provider.state.mode = 'redirect'
  assert.deepEqual(await read('/user/balance'), { status: 302 })
  assert.equal(target.state.requests.length, 0)
  for (const mode of ['large', 'timeout']) {
    provider.state.mode = mode
    assert.deepEqual(await read('/user/balance'), { status: 0 }, mode)
  }
})

test('paths follow the configured base address', () => {
  assert.deepEqual(paths('deepseek', 'https://api.deepseek.com/anthropic'), ['/user/balance'])
  assert.equal(paths('one-api', 'https://api.example.com/')[0], '/v1/dashboard/billing/subscription')
  assert.deepEqual(paths('one-api', 'https://api.example.com/gateway/v1/'), ['/gateway/v1/dashboard/billing/subscription', '/gateway/v1/dashboard/billing/usage'])
})

test('each format reads its own reply and refuses other shapes', () => {
  const samples = {
    deepseek: [{ is_available: false, balance_infos: [{ currency: 'CNY', total_balance: '1.50' }] }],
    openrouter: [{ data: { limit: null, limit_remaining: null, usage: 3 } }],
    'one-api': [{ hard_limit_usd: 100_000_000 }, { total_usage: 250 }],
  }
  for (const [name, format] of Object.entries(FORMATS)) {
    for (const [other, bodies] of Object.entries(samples)) assert.equal(format.parse(bodies) !== undefined, name === other, `${name} reads ${other}`)
    for (const bodies of [[{}], [null], [[]], ['text'], [{ error: {} }, { error: {} }]]) assert.equal(format.parse(bodies), undefined)
  }
  assert.equal(FORMATS.deepseek.parse(samples.deepseek).available, false)
  assert.deepEqual(FORMATS['one-api'].parse(samples['one-api']).amounts, [{ currency: null, remaining: null, limit: null, used: 2.5 }])
  assert.equal(FORMATS['one-api'].parse([{ hard_limit_usd: 200 }, { total_usage: 5000 }]).amounts[0].remaining, 150)
})

test('a custom endpoint reads the configured fields', () => {
  const format = customFormat({ path: '/quota', remaining: 'items.0.left', limit: '', used: '', period: 'total', currency: 'eur', resetsAt: 'reset', divisor: 100 })
  assert.deepEqual(format.parse([{ items: [{ left: '1234' }], reset: 1893456000 }]), {
    amounts: [{ currency: 'EUR', remaining: 12.34, limit: null, used: null }], period: 'total', resetsAt: '2030-01-01T00:00:00.000Z',
  })
  assert.equal(format.parse([{}]), undefined)
  const usage = customFormat({ path: '/usage', used: 'used', limit: 'limit', period: 'month', currency: 'unit' })
  assert.deepEqual(usage.parse([{ used: 25, limit: 100, unit: 'USD' }]), {
    amounts: [{ currency: 'USD', remaining: 75, limit: 100, used: 25 }], period: 'month', resetsAt: null,
  })
  assert.equal(pick({ a: 1 }, 'constructor.name'), undefined)
  assert.deepEqual(authHeaders('k', { header: 'x-api-key', prefix: '' }), { 'x-api-key': 'k' })
  assert.equal(authHeaders('k', { header: 'bad header', prefix: '' }), undefined)
})

test('values are read strictly', () => {
  for (const value of ['', ' ', 'x', null, true, NaN, Infinity, {}]) assert.equal(toNumber(value), undefined)
  assert.equal(toTime('not a date'), null)
  assert.equal(toTime(undefined), null)
})

test('text covers each state in both languages', () => {
  assert.equal(money(-0.001, 'USD'), '$0.00')
  assert.equal(money(-1234.5, 'CNY'), '-¥1,234.50')
  assert.equal(money(5, null), '5.00')
  const limited = { name: 'Example', state: 'ok', period: 'month', amounts: [{ currency: 'USD', remaining: 75, limit: 100, used: 25 }] }
  assert.equal(describe(limited, 'zh').summary, '剩余 $75.00 / $100.00')
  assert.equal(describe({ ...limited, amounts: [{ currency: 'USD', remaining: null, limit: null, used: 25 }] }, 'en').summary, 'Used this month $25.00 (no limit)')
  for (const lang of ['zh', 'en']) {
    for (const reason of ['unavailable', 'unauthorized', 'format']) assert.ok(describe({ state: 'error', reason }, lang).hint)
    assert.ok(describe({ state: 'no-key' }, lang).hint)
    assert.ok(commandText([], lang))
  }
})
