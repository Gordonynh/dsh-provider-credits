/** Text for balances, used by the page and by /balance. */

const TEXT = {
  zh: {
    locale: 'zh-CN',
    command: '查看已配置供应商的余额',
    colon: '：',
    remaining: '剩余',
    balance: '余额',
    usedMonth: '本月已用',
    usedTotal: '累计已用',
    limit: '上限',
    noLimit: '未设上限',
    paren: (text, note) => `${text}（${note}）`,
    resets: '重置时间',
    status: '状态',
    insufficient: '余额不足，接口暂不可用',
    'no-key': '未填写密钥',
    'no-key-hint': '请在「设置 → 模型」中填写该供应商的 API 密钥。',
    unavailable: '余额暂时无法读取',
    'unavailable-hint': '请检查网络，稍后刷新。',
    'unauthorized-hint': '密钥无效，请在「设置 → 模型」中重新填写。',
    'format-hint': '返回内容与所选接口格式不符，请检查插件设置。',
    none: '没有可以查询余额的供应商。',
  },
  en: {
    locale: 'en-US',
    command: 'Show the balance of the configured providers',
    colon: ': ',
    remaining: 'Remaining',
    balance: 'Balance',
    usedMonth: 'Used this month',
    usedTotal: 'Used in total',
    limit: 'Limit',
    noLimit: 'No limit',
    paren: (text, note) => `${text} (${note.toLowerCase()})`,
    resets: 'Resets',
    status: 'Status',
    insufficient: 'Balance too low for API calls',
    'no-key': 'No API key',
    'no-key-hint': 'Enter the API key of this provider under Settings → Models.',
    unavailable: 'Balance unavailable',
    'unavailable-hint': 'Check the network and refresh later.',
    'unauthorized-hint': 'The API key is invalid. Enter it again under Settings → Models.',
    'format-hint': 'The reply does not match the selected format. Check the plugin settings.',
    none: 'No configured provider reports a balance.',
  },
}

export const LANGUAGES = Object.keys(TEXT)
const SYMBOLS = { USD: '$', CNY: '¥', EUR: '€', GBP: '£' }

export function money(value, currency) {
  const digits = Math.abs(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const sign = value < 0 && Number(digits.replaceAll(',', '')) !== 0 ? '-' : ''
  if (currency === null) return `${sign}${digits}`
  return SYMBOLS[currency] === undefined ? `${currency} ${sign}${digits}` : `${sign}${SYMBOLS[currency]}${digits}`
}

/** @returns `{ summary, rows, hint }` for one provider in one language. */
export function describe(result, lang) {
  const t = TEXT[lang]
  if (result.state !== 'ok') {
    const reason = result.state === 'no-key' ? 'no-key' : result.reason
    return { summary: t[result.state === 'no-key' ? 'no-key' : 'unavailable'], rows: [], hint: t[`${reason}-hint`] }
  }
  const usedLabel = result.period === 'month' ? t.usedMonth : t.usedTotal
  const rows = []
  const parts = []
  for (const { currency, remaining, limit, used } of result.amounts) {
    const m = (value) => money(value, currency)
    if (remaining !== null) {
      parts.push(limit === null ? `${t.balance} ${m(remaining)}` : `${t.remaining} ${m(remaining)} / ${m(limit)}`)
      rows.push([limit === null ? t.balance : t.remaining, m(remaining)])
    } else {
      parts.push(t.paren(`${usedLabel} ${m(used)}`, t.noLimit))
    }
    if (used !== null) rows.push([usedLabel, m(used)], [t.limit, limit === null ? t.noLimit : m(limit)])
  }
  if (result.resetsAt) {
    const format = new Intl.DateTimeFormat(t.locale, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
    rows.push([t.resets, format.format(new Date(result.resetsAt))])
  }
  if (result.available === false) rows.push([t.status, t.insufficient])
  return { summary: parts.join(' · ') || t.balance, rows, hint: undefined }
}

/** One line for /balance: DSH shows a command result on a single line. */
export function commandText(results, lang) {
  const t = TEXT[lang]
  if (results.length === 0) return t.none
  return results.map((result) => {
    const { summary, rows, hint } = describe(result, lang)
    const extra = rows.filter(([label]) => label === t.resets || label === t.status).map(([label, value]) => `${label} ${value}`)
    return `${result.name}${t.colon}${[summary, ...extra, ...(hint ? [hint] : [])].join(' · ')}`
  }).join(' ｜ ')
}

export const commandDescription = (lang) => TEXT[lang].command
