/**
 * Browser half: the balance button, its panel and the settings form.
 * Written in the module format that DSH loads, so no build step is needed.
 */
window.__ModuleLoader__.load({
  id: 'dsh-provider-credits',
  factory: (require) => {
    const React = require('react')
    const { createPortal } = require('react-dom')
    const h = React.createElement

    const NS = 'providerCredits'
    const PACKAGE = 'dsh-provider-credits'
    const ENTRY = 'provider-credits'

    const zh = {
      title: '余额',
      close: '关闭',
      refresh: '刷新',
      refreshing: '刷新中…',
      updated: '更新于 {time}',
      current: '当前模型',
      none: '没有可以查询余额的供应商。',
      interval: '刷新间隔（分钟）',
      placement: '显示位置',
      'placement.auto': '自动：侧边栏展开时在侧边栏，收起时在输入框旁',
      'placement.sidebar': '侧边栏',
      'placement.composer': '输入框旁',
      'placement.both': '两处都显示',
      providers: '供应商',
      providersEmpty: '尚未配置供应商，请先在「设置 → 模型」中添加。',
      'format.auto': '自动识别',
      'format.deepseek': 'DeepSeek',
      'format.openrouter': 'OpenRouter',
      'format.one-api': 'One API / New API',
      'format.custom': '自定义接口',
      'format.off': '不显示',
      detected: '已识别为 {format}',
      unsupported: '未识别到余额接口',
      'field.path': '接口路径（以 / 开头）',
      'field.header': '认证请求头',
      'field.prefix': '密钥前缀',
      'field.remaining': '剩余额度的 JSON 路径',
      'field.limit': '上限的 JSON 路径',
      'field.used': '已用额度的 JSON 路径',
      'field.period': '已用额度的统计范围',
      'period.total': '累计',
      'period.month': '本月',
      'field.currency': '币种代码或 JSON 路径',
      'field.resetsAt': '重置时间的 JSON 路径',
      'field.divisor': '数值除以（如单位为分，填 100）',
      save: '保存',
      saving: '保存中…',
      saved: '已保存。',
      failed: '未能保存，请检查各项内容后重试。',
      unavailable: '当前页面不能修改设置，请编辑配置文件。',
    }
    const en = {
      title: 'Balance',
      close: 'Close',
      refresh: 'Refresh',
      refreshing: 'Refreshing…',
      updated: 'Updated {time}',
      current: 'Current model',
      none: 'No configured provider reports a balance.',
      interval: 'Refresh interval (minutes)',
      placement: 'Position',
      'placement.auto': 'Automatic: sidebar when open, otherwise next to the message box',
      'placement.sidebar': 'Sidebar',
      'placement.composer': 'Next to the message box',
      'placement.both': 'Both',
      providers: 'Providers',
      providersEmpty: 'No provider is configured. Add one under Settings → Models first.',
      'format.auto': 'Detect automatically',
      'format.deepseek': 'DeepSeek',
      'format.openrouter': 'OpenRouter',
      'format.one-api': 'One API / New API',
      'format.custom': 'Custom endpoint',
      'format.off': 'Do not show',
      detected: 'Detected as {format}',
      unsupported: 'No balance endpoint found',
      'field.path': 'Endpoint path (starts with /)',
      'field.header': 'Authentication header',
      'field.prefix': 'Key prefix',
      'field.remaining': 'JSON path of the remaining amount',
      'field.limit': 'JSON path of the limit',
      'field.used': 'JSON path of the used amount',
      'field.period': 'Period of the used amount',
      'period.total': 'In total',
      'period.month': 'This month',
      'field.currency': 'Currency code or JSON path',
      'field.resetsAt': 'JSON path of the reset time',
      'field.divisor': 'Divide amounts by (100 if in cents)',
      save: 'Save',
      saving: 'Saving…',
      saved: 'Saved.',
      failed: 'Not saved. Check the values and try again.',
      unavailable: 'Settings cannot be changed from this page. Edit the configuration file.',
    }

    const FORMATS = ['auto', 'deepseek', 'openrouter', 'one-api', 'custom', 'off']
    const PLACEMENTS = ['auto', 'sidebar', 'composer', 'both']
    const CUSTOM_FIELDS = { path: '', header: 'Authorization', prefix: 'Bearer', remaining: '', limit: '', used: '', period: 'total', currency: '', resetsAt: '', divisor: 1 }

    const CSS = `
.dpc-button{box-sizing:border-box;display:flex;align-items:center;gap:8px;border:none;border-radius:var(--dsw-radius-md,8px);background:0 0;color:var(--dsw-alias-label-secondary,inherit);font:inherit;font-size:13px;line-height:20px;text-align:left;cursor:pointer;overflow:hidden}
.dpc-button:hover,.dpc-button[aria-expanded=true]{background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.15))}
.dpc-sidebar{width:calc(100% + 4px);height:34px;margin:0 -2px;padding:0 10px 0 8px}
.dpc-rail{width:36px;height:36px;padding:0;justify-content:center}
.dpc-composer{flex:none;height:28px;max-width:220px;padding:0 8px;gap:6px}
.dpc-button svg{flex:none}
.dpc-label{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-variant-numeric:tabular-nums}
.dpc-panel{box-sizing:border-box;position:fixed;z-index:1001;width:304px;max-width:calc(100vw - 16px);max-height:min(560px,calc(100vh - 80px));overflow:auto;padding:14px 16px 0;border:1px solid var(--dsw-alias-border-l3,rgba(128,128,128,.3));border-radius:var(--dsw-radius-panel,16px);background:var(--dsw-alias-bg-layer-2,Canvas);box-shadow:var(--dsw-elevation-prominent,0 8px 30px rgba(0,0,0,.2));color:var(--dsw-alias-label-primary,CanvasText);font-size:13px;line-height:20px}
.dpc-panel:focus{outline:none}
.dpc-panel h2{margin:0 0 8px;font-size:14px;font-weight:500;line-height:22px}
.dpc-panel section+section{margin-top:10px;padding-top:10px;border-top:1px solid var(--dsw-alias-border-l3,rgba(128,128,128,.3))}
.dpc-panel h3{display:flex;justify-content:space-between;gap:8px;margin:0 0 4px;font-size:13px;font-weight:500;line-height:20px}
.dpc-panel h3 span+span,.dpc-muted{color:var(--dsw-alias-label-secondary,inherit);font-weight:400}
.dpc-panel dl{display:grid;grid-template-columns:auto 1fr;gap:2px 16px;margin:0}
.dpc-panel dt{color:var(--dsw-alias-label-secondary,inherit)}
.dpc-panel dd{margin:0;text-align:right;font-variant-numeric:tabular-nums}
.dpc-panel p{margin:2px 0 0}
.dpc-foot{position:sticky;bottom:0;display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:4px;padding:8px 0 12px;background:inherit;color:var(--dsw-alias-label-secondary,inherit);font-size:12px}
.dpc-action{height:28px;padding:0 10px;border:1px solid var(--dsw-alias-border-l3,rgba(128,128,128,.4));border-radius:var(--dsw-radius-md,8px);background:0 0;color:var(--dsw-alias-label-primary,inherit);font:inherit;font-size:12px;cursor:pointer}
.dpc-action:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.15))}
.dpc-action:disabled{opacity:.5;cursor:default}
.dpc-button:focus-visible,.dpc-action:focus-visible,.dpc-form :is(input,select):focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,Highlight);outline-offset:-1px}
.dpc-form{display:grid;gap:14px;font-size:13px;line-height:20px;color:var(--dsw-alias-label-primary,inherit)}
.dpc-form label{display:grid;gap:4px}
.dpc-form :is(input,select){box-sizing:border-box;width:100%;height:34px;padding:0 10px;border:1px solid var(--dsw-alias-border-l3,rgba(128,128,128,.4));border-radius:var(--dsw-radius-md,8px);background:var(--dsw-alias-bg-layer-2,Canvas);color:inherit;font:inherit}
.dpc-form fieldset{display:grid;gap:12px;min-width:0;margin:0;padding:0;border:none}
.dpc-form legend{margin-bottom:8px;padding:0;font-weight:500}
.dpc-provider{display:grid;gap:10px}
.dpc-custom{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;padding-left:12px;border-left:2px solid var(--dsw-alias-border-l3,rgba(128,128,128,.4))}
.dpc-save{display:flex;align-items:center;gap:12px}
`

    /** A value that slot components read through the hooks DSH creates from it. */
    function createStore(value) {
      const listeners = new Set()
      return {
        getSnapshot: () => value,
        set(next) {
          value = next
          for (const listener of [...listeners]) listener()
        },
        subscribe(listener) {
          listeners.add(listener)
          return () => listeners.delete(listener)
        },
      }
    }

    const languageOf = () => (document.documentElement.lang.toLowerCase().startsWith('zh') ? 'zh' : 'en')
    const isShown = (provider, currentId) => provider.state === 'ok' || provider.state === 'error'
      || (provider.state === 'no-key' && provider.id === currentId)

    function Gauge() {
      return h('svg', { width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round', 'aria-hidden': true },
        h('path', { d: 'M3.4 12.6a6 6 0 1 1 9.2 0' }), h('path', { d: 'm8 9 2.4-2.8' }))
    }

    function Panel({ anchor, providers, currentId, refresh, onClose, t }) {
      const panel = React.useRef(null)
      const [position, setPosition] = React.useState({ opacity: 0, left: 0, top: 0 })
      const [busy, setBusy] = React.useState(false)
      const language = languageOf()

      React.useLayoutEffect(() => {
        const place = () => {
          const from = anchor.current?.getBoundingClientRect()
          const size = panel.current?.getBoundingClientRect()
          if (from === undefined || size === undefined) return
          const above = from.top - size.height - 6
          setPosition({
            left: Math.max(8, Math.min(from.left, window.innerWidth - size.width - 8)),
            top: above >= 8 ? above : Math.max(8, Math.min(from.bottom + 6, window.innerHeight - size.height - 8)),
          })
        }
        place()
        const observer = new ResizeObserver(place)
        observer.observe(panel.current)
        window.addEventListener('resize', place)
        return () => {
          observer.disconnect()
          window.removeEventListener('resize', place)
        }
      }, [])

      React.useEffect(() => {
        panel.current.focus()
        const onPointer = (event) => {
          if (!panel.current?.contains(event.target) && !anchor.current?.contains(event.target)) onClose(false)
        }
        document.addEventListener('pointerdown', onPointer)
        return () => document.removeEventListener('pointerdown', onPointer)
      }, [])

      const onKeyDown = (event) => {
        if (event.key === 'Escape') {
          event.stopPropagation()
          onClose(true)
        } else if (event.key === 'Tab') {
          // Refresh is the only control, so Tab leaves the panel from it.
          if (event.shiftKey || event.target !== panel.current) {
            event.preventDefault()
            onClose(true)
          }
        }
      }
      const updatedAt = Math.max(0, ...providers.map((provider) => provider.updatedAt))

      return createPortal(h('div', { ref: panel, role: 'dialog', 'aria-label': t('title'), tabIndex: -1, className: 'dpc-panel', style: position, onKeyDown },
        h('h2', null, t('title')),
        providers.length === 0 && h('p', { className: 'dpc-muted' }, t('none')),
        providers.map((provider) => {
          const { summary, rows, hint } = provider.text[language]
          return h('section', { key: provider.id },
            h('h3', null, h('span', null, provider.name), provider.id === currentId && h('span', null, t('current'))),
            rows.length > 0
              ? h('dl', null, rows.map(([label, value], index) => h(React.Fragment, { key: index }, h('dt', null, label), h('dd', null, value))))
              : h('p', null, summary),
            hint !== null && h('p', { className: 'dpc-muted' }, hint))
        }),
        h('div', { className: 'dpc-foot', role: 'status' },
          h('span', null, updatedAt === 0 ? '' : t('updated', { time: new Date(updatedAt).toLocaleTimeString(document.documentElement.lang || 'en', { hour: '2-digit', minute: '2-digit' }) })),
          h('button', {
            type: 'button',
            className: 'dpc-action',
            // Stays focusable while busy, so that keyboard focus is not lost.
            'aria-disabled': busy,
            onClick: () => {
              if (busy) return
              setBusy(true)
              refresh().finally(() => setBusy(false))
            },
          }, t(busy ? 'refreshing' : 'refresh')))), document.body)
    }

    /** The button in either position. It shows the provider of the selected model. */
    function BalanceButton({ place, className, compact, view, currentId, openRequest, refresh, t }) {
      const anchor = React.useRef(null)
      const [open, setOpen] = React.useState(false)
      // Only a request made after this button appeared opens its panel.
      const handled = React.useRef(openRequest)
      React.useEffect(() => {
        if (openRequest !== handled.current && openRequest.place === place) setOpen(true)
        handled.current = openRequest
      }, [openRequest])

      const providers = view.providers.filter((provider) => isShown(provider, currentId))
        .sort((a, b) => Number(b.id === currentId) - Number(a.id === currentId))
      if (providers.length === 0) return null
      const current = providers.find((provider) => provider.id === currentId)
      const label = current === undefined ? t('title') : current.text[languageOf()].summary
      const description = current === undefined ? label : `${current.name} ${label}`
      return h(React.Fragment, null,
        h('button', {
          ref: anchor,
          type: 'button',
          className: `dpc-button ${className}`,
          title: description,
          'aria-label': description,
          'aria-haspopup': 'dialog',
          'aria-expanded': open,
          onClick: () => setOpen((value) => !value),
        }, h(Gauge), !compact && h('span', { className: 'dpc-label' }, label)),
        open && h(Panel, {
          anchor, providers, currentId, refresh, t,
          onClose: (restoreFocus) => {
            setOpen(false)
            if (restoreFocus) anchor.current?.focus()
          },
        }))
    }

    function SidebarBalance({ wide, useView, useCurrent, useRequest, setSidebarOpen, refresh, t }) {
      const view = useView((value) => value)
      const currentId = useCurrent((value) => value)
      const openRequest = useRequest((value) => value)
      React.useEffect(() => {
        setSidebarOpen(wide)
        return () => setSidebarOpen(false)
      }, [wide])
      if (view.placement === 'composer' || (view.placement === 'auto' && !wide)) return null
      return h(BalanceButton, { place: 'sidebar', className: wide ? 'dpc-sidebar' : 'dpc-rail', compact: !wide, view, currentId, openRequest, refresh, t })
    }

    function ComposerBalance({ sessionId, watchModel, useView, useCurrent, useSidebarOpen, useRequest, refresh, t }) {
      const view = useView((value) => value)
      const currentId = useCurrent((value) => value)
      const sidebarOpen = useSidebarOpen((value) => value)
      const openRequest = useRequest((value) => value)
      React.useEffect(() => watchModel(sessionId), [sessionId])
      if (view.placement === 'sidebar' || (view.placement === 'auto' && sidebarOpen)) return null
      return h(BalanceButton, { place: 'composer', className: 'dpc-composer', view, currentId, openRequest, refresh, t })
    }

    function Field({ label, children }) {
      return h('label', null, h('span', null, label), children)
    }

    function Settings({ form, useForm, useView, refresh, t }) {
      const stored = useForm((value) => value)
      const view = useView((value) => value)
      const [draft, setDraft] = React.useState(null)
      const [status, setStatus] = React.useState(null)
      if (stored.status !== 'ready' || !stored.writable) return h('p', { className: 'dpc-muted' }, stored.status === 'loading' ? '' : t('unavailable'))

      const value = draft ?? stored.value
      const change = (patch) => {
        setStatus(null)
        setDraft({ ...value, ...patch })
      }
      const changeProvider = (id, patch) => change({ providers: { ...value.providers, [id]: { ...value.providers[id], ...patch } } })
      const save = async (event) => {
        event.preventDefault()
        setStatus('saving')
        const providers = Object.fromEntries(Object.entries(value.providers).filter(([, item]) => (item.format ?? 'auto') !== 'auto'))
        const next = { refreshMinutes: Number(value.refreshMinutes), placement: value.placement, providers }
        const operations = Object.entries(next).map(([field, content]) => ({ op: 'set', path: [field], value: content }))
        const accepted = await form.mutate(operations).catch(() => false)
        setStatus(accepted ? 'saved' : 'failed')
        if (!accepted) return
        setDraft(null)
        await refresh()
      }

      return h('form', { className: 'dpc-form', onSubmit: save },
        h(Field, { label: t('interval') }, h('input', { type: 'number', min: 1, max: 1440, required: true, value: value.refreshMinutes, onChange: (event) => change({ refreshMinutes: event.target.value }) })),
        h(Field, { label: t('placement') }, h('select', { value: value.placement, onChange: (event) => change({ placement: event.target.value }) },
          PLACEMENTS.map((id) => h('option', { key: id, value: id }, t(`placement.${id}`))))),
        h('fieldset', null,
          h('legend', null, t('providers')),
          view.providers.length === 0 && h('p', { className: 'dpc-muted' }, t('providersEmpty')),
          view.providers.map(({ id, name, state, format: detected }) => {
            const item = value.providers[id] ?? {}
            const format = item.format ?? 'auto'
            const note = format !== 'auto' ? undefined
              : state === 'ok' ? t('detected', { format: t(`format.${detected}`) })
                : state === 'unsupported' ? t('unsupported') : undefined
            return h('div', { key: id, className: 'dpc-provider' },
              h(Field, { label: name },
                h('select', { value: format, onChange: (event) => changeProvider(id, { format: event.target.value }) },
                  FORMATS.map((option) => h('option', { key: option, value: option }, t(`format.${option}`)))),
                note !== undefined && h('span', { className: 'dpc-muted' }, note)),
              format === 'custom' && h('div', { className: 'dpc-custom' }, Object.entries(CUSTOM_FIELDS).map(([field, initial]) => {
                if (field === 'period') {
                  return h(Field, { key: field, label: t('field.period') },
                    h('select', { value: item.period ?? initial, onChange: (event) => changeProvider(id, { period: event.target.value }) },
                      ['total', 'month'].map((period) => h('option', { key: period, value: period }, t(`period.${period}`)))))
                }
                const numeric = field === 'divisor'
                return h(Field, { key: field, label: t(`field.${field}`) }, h('input', {
                  type: numeric ? 'number' : 'text',
                  ...(numeric ? { min: 0.000001, step: 'any' } : { spellCheck: false }),
                  ...(field === 'path' ? { required: true, pattern: '/.*' } : {}),
                  value: item[field] ?? initial,
                  onChange: (event) => changeProvider(id, { [field]: numeric ? Number(event.target.value) : event.target.value }),
                }))
              })))
          })),
        h('div', { className: 'dpc-save' },
          h('button', { type: 'submit', className: 'dpc-action', disabled: draft === null || status === 'saving' }, t(status === 'saving' ? 'saving' : 'save')),
          h('span', { role: 'status', className: 'dpc-muted' }, status === 'saved' || status === 'failed' ? t(status) : '')))
    }

    const REMOTE = {
      package: PACKAGE,
      descriptors: ['read', 'refresh'].map((method) => ({
        id: `${PACKAGE}#${NS}/${method}`,
        service: NS,
        namespace: NS,
        method,
        invocation: { kind: 'direct' },
        parameters: [],
        result: { mode: 'src-json' },
      })),
    }

    function start(ctx) {
      const view = createStore({ refreshMinutes: 5, placement: 'auto', providers: [] })
      const current = createStore(null)
      const sidebarOpen = createStore(false)
      const request = createStore(null)

      ctx.effect(() => {
        const style = document.createElement('style')
        style.dataset.plugin = PACKAGE
        style.textContent = CSS
        document.head.appendChild(style)
        return () => style.remove()
      }, 'provider-credits: style')
      ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'provider-credits: text')

      let timer
      let closed = false
      /** Results of older calls are dropped, and the next timed read is planned after each reply. */
      let latest = 0
      const load = async (method) => {
        const call = ++latest
        clearTimeout(timer)
        const result = await ctx.remote[NS][method]().catch(() => undefined)
        if (closed || call !== latest) return
        if (result?.ok) view.set(result.value)
        timer = setTimeout(() => void load('read'), view.getSnapshot().refreshMinutes * 60_000 + 500)
      }
      const refresh = () => load('refresh')
      ctx.effect(() => {
        void load('read')
        return () => {
          closed = true
          clearTimeout(timer)
        }
      }, 'provider-credits: refresh timer')
      ctx.on('connection/reset', () => void load('read'))
      ctx.remote.$on('credentials/reference-updated', () => void refresh())
      ctx.remote.$on('settings/document-updated', () => void refresh())

      ctx.on('command/executed', (sessionId, name) => {
        if (name !== 'balance') return
        void load('read')
        // DSH hides command results until a session has its first message, so show the panel instead.
        if (!ctx.sessions.list.getSnapshot().byId[sessionId]?.blank) return
        const { placement } = view.getSnapshot()
        request.set({ place: placement === 'composer' || (placement !== 'sidebar' && !sidebarOpen.getSnapshot()) ? 'composer' : 'sidebar' })
      })

      // The host reads again shortly after a turn; pick up that result when a session stops running.
      ctx.effect(() => {
        let running = new Set()
        let settle
        const update = () => {
          const { byId } = ctx.sessions.list.getSnapshot()
          const next = new Set(Object.keys(byId).filter((id) => byId[id].running))
          if ([...running].some((id) => !next.has(id))) {
            clearTimeout(settle)
            settle = setTimeout(() => void load('read'), 2000)
          }
          running = next
        }
        const stop = ctx.sessions.list.subscribe(update)
        update()
        return () => {
          stop()
          clearTimeout(settle)
        }
      }, 'provider-credits: finished turns')

      const shared = { view, current, request }
      ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({
        name: 'sidebar.footer.action',
        id: PACKAGE,
        order: 100,
        locale: NS,
        inject: () => ({ hooks: shared, refresh, setSidebarOpen: sidebarOpen.set }),
      }, SidebarBalance))

      ctx.slots.inject('conversation.input.right', () => ctx.slots.register({
        name: 'conversation.input.right',
        id: PACKAGE,
        order: -100,
        locale: NS,
        inject: () => ({
          hooks: { ...shared, sidebarOpen },
          refresh,
          /** Follow the model selected in the visible session. */
          watchModel: (sessionId) => {
            const model = ctx.modelDirectories.directoryFor(sessionId).store
            const update = () => {
              const provider = model.getSnapshot().current?.provider ?? null
              if (provider !== current.getSnapshot()) current.set(provider)
            }
            update()
            return model.subscribe(update)
          },
        }),
      }, ComposerBalance))

      ctx.inject(['configForms'], (scope) => {
        const form = scope.configForms.get(ENTRY)
        scope.slots.inject('plugins.bundle.config', () => scope.slots.register({
          name: 'plugins.bundle.config',
          key: PACKAGE,
          locale: NS,
          inject: () => ({ hooks: { form, view }, form, refresh }),
        }, Settings))
      })
    }

    return {
      inject: ['remote', 'slots', 'locale', 'sessions', 'modelDirectories'],
      apply: async (ctx) => {
        const unmount = await ctx.remote.$mount(REMOTE)
        const scope = ctx.inject([`remote.${NS}`, 'slots', 'locale', 'sessions', 'modelDirectories'], start)
        await scope
        return async () => {
          await scope.dispose()
          await unmount()
        }
      },
    }
  },
})
