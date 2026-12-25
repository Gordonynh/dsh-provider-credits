/** Bounded, same-origin GET requests that carry a provider's key. */

const MAX_BYTES = 64 * 1024
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])

/**
 * Parse a provider base URL that may receive a key.
 * @returns the URL, or undefined unless it is https (http is accepted for this machine only).
 */
export function trustedBase(baseURL) {
  if (!URL.canParse(baseURL)) return undefined
  const url = new URL(baseURL)
  if (url.username !== '' || url.password !== '') return undefined
  if (url.protocol === 'https:' || (url.protocol === 'http:' && LOCAL_HOSTS.has(url.hostname))) return url
  return undefined
}

async function readBounded(response) {
  const chunks = []
  let size = 0
  for await (const chunk of response.body ?? []) {
    size += chunk.byteLength
    if (size > MAX_BYTES) throw new Error('response too large')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks).toString('utf8')
}

/**
 * GET JSON from the provider's own origin.
 *
 * Errors never include the request, so a key cannot reach a log or the page.
 * @returns `{ status, body }`; status 0 means no usable reply, and body is undefined unless it is JSON.
 */
export async function getJson(base, path, headers, timeoutMs) {
  const url = new URL(path, base)
  if (url.origin !== base.origin) return { status: 0 }
  try {
    const response = await fetch(url, {
      headers: { accept: 'application/json', ...headers },
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (response.status !== 200) {
      await response.body?.cancel()
      return { status: response.status }
    }
    const text = await readBounded(response)
    try {
      return { status: 200, body: JSON.parse(text) }
    } catch {
      return { status: 200 }
    }
  } catch {
    return { status: 0 }
  }
}
