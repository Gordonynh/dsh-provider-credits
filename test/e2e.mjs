/**
 * End-to-end check against a real DSH installation and local stand-in providers.
 *
 *   DSH_BIN=<path to @deepseek-ai/dsh/lib/bin.js> npm run test:e2e
 *
 * Needs pnpm on PATH and an installed Google Chrome. Everything DSH writes goes to a
 * temporary directory. Optional: PLUGIN_SPEC installs from another source,
 * TEST_LANGUAGE=zh uses the Chinese interface, SCREENSHOTS=<dir> saves pictures.
 */
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, readdir, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { KEY, startProvider } from './fake-provider.mjs'

const dshBin = process.env.DSH_BIN
assert.ok(dshBin, 'set DSH_BIN')
const plugin = process.env.PLUGIN_SPEC ?? resolve(dirname(fileURLToPath(import.meta.url)), '..')
const language = process.env.TEST_LANGUAGE ?? 'en'
const shots = process.env.SCREENSHOTS

const work = await realpath(await mkdtemp(join(tmpdir(), 'dsh-credits-')))
const home = join(work, 'dsh-home')
const project = join(work, 'example-project')
await mkdir(project)
const env = {
  TZ: 'UTC',
  ...process.env, HOME: work, USERPROFILE: work, DSH_HOME: home, DSH_TELEMETRY_DISABLED: '1', EXAMPLE_API_KEY: KEY, NO_PROXY: '127.0.0.1,localhost',
}
delete env.DEEPSEEK_BASE_URL
let output = ''

function dsh(...args) {
  const child = spawn(process.execPath, [dshBin, ...args], { cwd: project, env, stdio: ['ignore', 'pipe', 'pipe'] })
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (chunk) => { output += chunk })
  child.finished = new Promise((done) => { child.on('exit', done) })
  return child
}

async function until(check, what, timeout = 30_000) {
  const end = Date.now() + timeout
  for (;;) {
    const value = await check()
    if (value) return value
    if (Date.now() > end) throw new Error(`timed out: ${what}`)
    await new Promise((done) => { setTimeout(done, 200) })
  }
}

const kinds = ['custom', 'deepseek', 'openrouter', 'one-api', 'quota', 'none']
const providers = Object.fromEntries(await Promise.all(kinds.map(async (kind) => [kind, await startProvider(kind)])))
const names = { custom: 'Example Custom', openrouter: 'Example Router', 'one-api': 'Example Gateway', quota: 'Example Quota', none: 'Example Without Balance' }
const route = (kind) => ({
  displayName: names[kind],
  apiKeyEnv: 'EXAMPLE_API_KEY',
  api: 'anthropic-messages',
  baseURL: providers[kind].url,
  reasoning: 'medium',
  compat: { forceAdaptiveThinking: true, supportsTemperature: false },
  models: [{
    id: `example-${kind}`, name: `${names[kind]} Model`, contextWindow: 1_000_000, maxTokens: 128_000,
    reasoningEfforts: { low: 'low', medium: 'medium', high: 'high' },
  }],
})
/** JSON is valid YAML. */
const patch = [
  { id: 'locale', config: { preference: language } },
  { id: 'workspace-controller', config: { documentsDirectory: work } },
  { id: 'agent-default-model', config: { provider: 'example-custom', model: 'example-custom', reasoningEffort: 'medium' } },
  {
    id: 'provider-credits',
    config: { providers: { 'example-custom': {
      format: 'custom', path: '/account/usage', used: 'usage.month', limit: 'usage.limit', period: 'month', currency: 'currency', resetsAt: 'renews_at',
    } } },
  },
  { id: 'llm-deepseek', config: { baseURL: providers.deepseek.url, apiKeyEnv: 'EXAMPLE_API_KEY' } },
  { id: 'llm-pi-ai', config: { providers: Object.fromEntries(Object.keys(names).reverse().map((kind) => [`example-${kind}`, route(kind)])) } },
]

let server
let browser
try {
  assert.equal(await dsh('plugin', '--profile', 'web', 'add', plugin).finished, 0, 'plugin installation')
  const patchFile = join(home, 'profiles', 'web', 'cordis.patch.yml')
  await writeFile(patchFile, JSON.stringify(patch))

  server = dsh('--profile', 'web', '--no-open', '--port', '0')
  const url = await until(() => output.match(/http:\/\/127\.0\.0\.1:\d+\/\S*token=\S+/)?.[0], 'DSH start', 90_000)
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  const page = await browser.newPage({ viewport: { width: 1200, height: 760 }, locale: language === 'zh' ? 'zh-CN' : 'en-US', deviceScaleFactor: 2, timezoneId: 'UTC' })
  const received = []
  const errors = []
  page.on('response', async (response) => { received.push(await response.text().catch(() => '')) })
  page.on('websocket', (socket) => { socket.on('framereceived', ({ payload }) => { received.push(String(payload)) }) })
  page.on('console', (message) => { received.push(message.text()) })
  page.on('pageerror', (error) => { errors.push(String(error)) })
  const shot = async (name, clip) => { if (shots) await page.screenshot({ path: join(shots, `${name}.png`), ...(clip ? { clip } : {}) }) }
  const zh = language === 'zh'

  await page.goto(url)
  const button = page.locator('.dpc-button')
  await button.waitFor()
  // First-run notices of DSH cover the page.
  for (const name of [zh ? '继续' : 'Continue', zh ? '稍后配置' : 'Set up later']) {
    await page.waitForTimeout(800)
    const dismiss = page.getByRole('button', { name, exact: true })
    if (await dismiss.count() > 0) await dismiss.click()
  }

  const remaining = (used) => (zh ? `剩余 $${100 - used}.00 / $100.00` : `Remaining $${100 - used}.00 / $100.00`)
  const label = (text) => until(async () => (await button.count()) === 1 && (await button.innerText()) === text, `label ${text}`)
  await label(remaining(25))
  await page.waitForTimeout(500)

  // The panel lists every provider with a balance, opens and closes with the keyboard.
  await button.focus()
  await page.keyboard.press('Enter')
  const panel = page.locator('.dpc-panel')
  await until(async () => (await panel.locator('section').count()) === 4, 'panel')
  const text = await panel.innerText()
  for (const expected of ['Example Custom', zh ? '本月已用' : 'Used this month', '2030', 'DeepSeek', '¥88.00', '$10.00', 'Example Router', '$20.00', 'Example Gateway', '150.00']) assert.ok(text.includes(expected), expected)
  for (const hidden of ['Example Without Balance', 'Example Quota']) assert.ok(!text.includes(hidden), hidden)
  await shot(`panel-${language}`)
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.waitForTimeout(300)
  await shot(`panel-dark-${language}`)
  await page.emulateMedia({ colorScheme: 'light' })
  await page.keyboard.press('Escape')
  await until(async () => (await panel.count()) === 0, 'Escape')
  assert.ok(await button.evaluate((element) => element === document.activeElement), 'focus returns to the button')

  const editor = page.locator('[contenteditable=true], textarea').last()
  const send = async (message) => {
    await editor.click()
    await page.keyboard.type(message)
    await page.waitForTimeout(500)
    await page.keyboard.press('Enter')
  }

  // In a session without messages /balance opens the panel.
  await send('/balance')
  await panel.waitFor()
  await page.keyboard.press('Escape')

  // With the sidebar collapsed the button moves next to the message box.
  const inSidebar = () => page.locator('.dpc-sidebar').count()
  assert.equal(await inSidebar(), 1)
  await page.getByRole('button', { name: zh ? '收起侧边栏' : 'Collapse sidebar' }).click()
  await until(async () => (await page.locator('.dpc-composer').count()) === 1 && (await inSidebar()) === 0, 'button in the composer')
  await page.waitForTimeout(500)
  assert.equal(await panel.count(), 0, 'the panel stays closed')
  await shot(`composer-${language}`)
  await send('/balance')
  await panel.waitFor()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: zh ? '打开侧边栏' : 'Open sidebar' }).first().click()
  await until(inSidebar, 'button in the sidebar')

  // A turn uses quota, and the balance follows without a click.
  await send(zh ? '你好' : 'Hello')
  await page.getByText('Example reply').first().waitFor()
  await until(async () => (await button.innerText()) !== remaining(25), 'refresh after a turn')
  const { state } = providers.custom
  await label(remaining(state.used))

  // In a session with messages /balance answers in the conversation and is not sent to the model.
  await send('/balance')
  await page.getByText(new RegExp(`Example Custom.*\\$${100 - state.used}\\.00.*Example Gateway`)).waitFor()
  await page.waitForTimeout(500)
  await shot(`command-${language}`)
  await send(zh ? '再次问候' : 'Hello again')
  await until(() => state.requests.filter(({ body }) => JSON.stringify(body ?? '').includes(zh ? '再次问候' : 'Hello again')).length > 0, 'second turn')
  const calls = state.requests.filter(({ path }) => path === '/v1/messages')
  for (const { body } of calls) {
    assert.ok(!JSON.stringify(body.messages).includes('Example Gateway'), 'balances are not sent to the model')
    assert.equal(body.thinking.type, 'adaptive')
    assert.ok(['low', 'medium'].includes(body.output_config.effort)) // DSH may use a lower effort for titles.
    for (const field of ['temperature', 'top_p', 'top_k']) assert.ok(!(field in body), field)
  }

  // Failures are shown for a provider that worked before, and recover.
  const refresh = async () => {
    if (await panel.count() === 0) await button.click()
    await panel.getByRole('button', { name: zh ? '刷新' : 'Refresh' }).click()
  }
  state.mode = 'denied'
  await refresh()
  await label(zh ? '余额暂时无法读取' : 'Balance unavailable')
  await shot(`error-${language}`)
  state.mode = 'ok'
  await refresh()
  await label(remaining(state.used))
  await page.keyboard.press('Escape')

  // Settings: choose a custom endpoint for one provider and hide another.
  await page.getByText(zh ? '插件' : 'Plugins', { exact: true }).first().click()
  await page.getByText(zh ? '余额' : 'Balance', { exact: true }).first().click()
  const form = page.locator('.dpc-form')
  await form.waitFor()
  const quota = form.locator('.dpc-provider').filter({ hasText: 'Example Quota' })
  await quota.getByLabel('Example Quota').selectOption('custom')
  await quota.getByLabel(zh ? '接口路径（以 / 开头）' : 'Endpoint path (starts with /)').fill('/account/quota')
  await quota.getByLabel(zh ? '剩余额度的 JSON 路径' : 'JSON path of the remaining amount').fill('quota.left')
  await quota.getByLabel(zh ? '上限的 JSON 路径' : 'JSON path of the limit').fill('quota.total')
  await quota.getByLabel(zh ? '币种代码或 JSON 路径' : 'Currency code or JSON path').fill('unit')
  await quota.getByLabel(zh ? '数值除以（如单位为分，填 100）' : 'Divide amounts by (100 if in cents)').fill('100')
  await form.getByLabel('Example Router').selectOption('off')
  await form.evaluate((element) => { element.scrollIntoView({ block: 'start' }) })
  await shot(`settings-${language}`)
  await form.getByRole('button', { name: zh ? '保存' : 'Save' }).click()
  await form.getByText(zh ? '已保存。' : 'Saved.').waitFor()
  await button.click()
  await until(async () => (await panel.innerText()).includes('€12.34'), 'custom endpoint')
  assert.ok(!(await panel.innerText()).includes('Example Router'), 'hidden provider')
  assert.match(await readFile(patchFile, 'utf8'), /quota\.left/, 'settings are stored in the profile')

  // A provider without an endpoint is asked once per format, and a key never leaves the host.
  const probes = providers.none.state.requests.map(({ path }) => path)
  assert.deepEqual(probes, ['/user/balance', '/api/v1/key', '/v1/dashboard/billing/subscription'])
  assert.ok(!received.some((content) => content.includes(KEY)), 'key in the page')
  assert.ok(!output.includes(KEY), 'key in the output')
  for (const name of await readdir(home, { recursive: true })) {
    if (name.includes('node_modules')) continue
    const content = await readFile(join(home, name)).catch(() => Buffer.alloc(0))
    assert.ok(!content.includes(KEY), `key in ${name}`)
  }
  assert.deepEqual(errors, [])
  console.log(`passed: ${process.platform}, Node ${process.version}, ${language}`)
} catch (error) {
  console.error(output.replaceAll(/token=\S+/g, 'token=…'))
  throw error
} finally {
  await browser?.close()
  server?.kill()
  await server?.finished
  await Promise.all(Object.values(providers).map((provider) => provider.close()))
  // Windows may keep files of the stopped process open for a moment.
  await rm(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }).catch(() => {})
}
