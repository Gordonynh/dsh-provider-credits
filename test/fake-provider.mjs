/** Local stand-in for model providers, with synthetic amounts. */
import { createServer } from 'node:http'

export const KEY = 'example-key-0000'

const json = (response, status, body, headers = {}) => {
  response.writeHead(status, { 'content-type': 'application/json', ...headers })
  response.end(JSON.stringify(body))
}

const BALANCES = {
  deepseek: { '/user/balance': () => ({ is_available: true, balance_infos: [
    { currency: 'CNY', total_balance: '88.00', granted_balance: '0.00', topped_up_balance: '88.00' },
    { currency: 'USD', total_balance: '10.00', granted_balance: '0.00', topped_up_balance: '10.00' },
  ] }) },
  custom: { '/account/usage': (used) => ({ usage: { month: used, limit: 100 }, currency: 'USD', renews_at: '2030-02-01T00:00:00Z' }) },
  openrouter: { '/api/v1/key': () => ({ data: { label: 'example', limit: 50, limit_remaining: 20, usage: 30 } }) },
  'one-api': {
    '/v1/dashboard/billing/subscription': () => ({ object: 'billing_subscription', hard_limit_usd: 200 }),
    '/v1/dashboard/billing/usage': () => ({ object: 'list', total_usage: 5000 }),
  },
  quota: { '/account/quota': () => ({ quota: { left: 1234, total: 5000 }, unit: 'EUR' }) },
  none: {},
}

function reply(response, model) {
  response.writeHead(200, { 'content-type': 'text/event-stream' })
  const send = (type, data) => response.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`)
  send('message_start', { message: { id: 'msg_example', type: 'message', role: 'assistant', model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 1 } } })
  send('content_block_start', { index: 0, content_block: { type: 'text', text: '' } })
  send('content_block_delta', { index: 0, delta: { type: 'text_delta', text: 'Example reply' } })
  send('content_block_stop', { index: 0 })
  send('message_delta', { delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 5 } })
  send('message_stop', {})
  response.end()
}

/** Start one provider. `state.mode` may be `ok`, `denied`, `timeout`, `redirect` or `large`. */
export async function startProvider(kind) {
  const state = { mode: 'ok', used: 25, requests: [] }
  const server = createServer(async (request, response) => {
    let body = ''
    for await (const chunk of request) body += chunk
    const path = request.url.split('?')[0]
    const key = request.headers['x-api-key'] ?? request.headers.authorization?.replace(/^Bearer /, '')
    state.requests.push({ method: request.method, path, key, body: body === '' ? undefined : JSON.parse(body) })
    if (key !== KEY || state.mode === 'denied') return json(response, 401, { error: { message: 'invalid key' } })
    if (request.method === 'POST' && path === '/v1/messages') {
      state.used += 1
      return reply(response, JSON.parse(body).model)
    }
    if (state.mode === 'timeout') return
    if (state.mode === 'redirect') return json(response, 302, {}, { location: state.location })
    if (state.mode === 'large') return json(response, 200, { padding: 'x'.repeat(100_000) })
    const balance = BALANCES[kind][path]
    return balance === undefined ? json(response, 404, { error: { message: 'not found' } }) : json(response, 200, balance(state.used))
  })
  await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve) })
  return {
    state,
    url: `http://127.0.0.1:${server.address().port}`,
    close: () => new Promise((resolve) => {
      server.close(resolve)
      server.closeAllConnections()
    }),
  }
}
