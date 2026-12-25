/** Find the providers that DSH is configured with. No key is read here. */
import { launchEnvironmentOf } from '@deepseek-ai/dsh-launch-environment'

const DEEPSEEK = '@deepseek-ai/dsh-llm-deepseek-api-key'
const PI_AI = '@deepseek-ai/dsh-llm-pi-ai'

/** Endpoints of catalog providers that need no baseURL in the configuration. */
const CATALOG_URLS = { deepseek: 'https://api.deepseek.com', openrouter: 'https://openrouter.ai/api/v1' }

/** Live configuration fields are references with `get()`; the others are plain values. */
const current = (value) => (typeof value?.get === 'function' ? value.get() : value)

/** @returns `{ id, name, baseURL, keyRef }` for each provider that names both an address and a key. */
export function configuredProviders(ctx) {
  const found = []
  for (const entry of ctx.get('loader')?.entries() ?? []) {
    const config = entry.fiber?.config
    if (config === undefined) continue
    if (entry.options.name === DEEPSEEK) {
      found.push({
        id: 'deepseek-official',
        name: 'DeepSeek',
        baseURL: current(config.baseURL) ?? launchEnvironmentOf(ctx).get('DEEPSEEK_BASE_URL')?.value ?? CATALOG_URLS.deepseek,
        keyRef: current(config.apiKeyEnv) ?? 'DEEPSEEK_API_KEY',
      })
    } else if (entry.options.name === PI_AI) {
      for (const [id, provider] of Object.entries(current(config.providers) ?? {})) {
        const baseURL = provider.baseURL ?? CATALOG_URLS[id]
        if (baseURL && provider.apiKeyEnv) found.push({ id, name: provider.displayName ?? id, baseURL, keyRef: provider.apiKeyEnv })
      }
    }
  }
  return found
}
