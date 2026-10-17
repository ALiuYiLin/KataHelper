/**
 * 用 CDP 验证**悬浮小窗**（设计稿 cffUE / Nnhun）。
 *
 * 流程：连主窗口 → 调 `window.api.overlayToggle()` 开窗 → 连小窗那个 page target →
 * 断言标题栏 / 两个 tab / 符文预览与列表 / 出装分区 → 测置顶与关闭。
 *
 * 用法（同 verify-panel）：先 `npm run dev -- --remoteDebuggingPort 9333`，再 `node scripts/verify-overlay.mjs`
 */
const CDP = 'http://127.0.0.1:9333'

async function listTargets() {
  return (await (await fetch(`${CDP}/json/list`)).json()).filter((t) => t.type === 'page')
}

function connect(wsUrl) {
  const ws = new WebSocket(wsUrl)
  let seq = 0
  const pending = new Map()
  const logs = []
  ws.addEventListener('message', (event) => {
    const msg = JSON.parse(event.data)
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg)
      pending.delete(msg.id)
    } else if (msg.method === 'Runtime.exceptionThrown') {
      logs.push(`EXCEPTION ${msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text}`)
    } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      logs.push(`console.error ${msg.params.args.map((a) => a.value ?? a.description).join(' ')}`)
    }
  })
  const ready = new Promise((resolve) => ws.addEventListener('open', resolve))
  const send = (method, params) =>
    new Promise((resolve) => {
      const id = ++seq
      pending.set(id, resolve)
      ws.send(JSON.stringify({ id, method, params }))
    })
  const evaluate = async (expression) => {
    const res = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (res.result?.exceptionDetails) {
      return { __error: res.result.exceptionDetails.exception?.description ?? res.result.exceptionDetails.text }
    }
    return res.result?.result?.value
  }
  return { ws, ready, send, evaluate, logs }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function main() {
  const targets = await listTargets()
  const main = targets.find((t) => !t.url.includes('overlay=1'))
  if (!main) throw new Error('找不到主窗口 target')

  const mainCdp = connect(main.webSocketDebuggerUrl)
  await mainCdp.ready
  await mainCdp.send('Runtime.enable')

  // 开窗（如果之前开过就先关掉，保证从干净状态开始）
  console.log('[toggle]', JSON.stringify(await mainCdp.evaluate('window.api.overlayClose()')))
  await sleep(600)
  const opened = await mainCdp.evaluate('window.api.overlayToggle()')
  console.log('[toggle]', JSON.stringify(opened))
  await sleep(3000)

  const after = await listTargets()
  console.log('[targets]', after.map((t) => t.url.replace('http://localhost:5173', '')).join(' | '))
  const overlay = after.find((t) => t.url.includes('overlay=1'))
  if (!overlay) {
    console.log('小窗没打开')
    mainCdp.ws.close()
    process.exit(1)
  }

  const cdp = connect(overlay.webSocketDebuggerUrl)
  await cdp.ready
  await cdp.send('Runtime.enable')
  await cdp.send('Page.enable')
  await sleep(2500)

  const size = await cdp.evaluate('({ w: window.outerWidth, h: window.outerHeight, dpr: window.devicePixelRatio })')
  console.log('[窗口尺寸]', JSON.stringify(size))

  const runes = await cdp.evaluate(`
    (() => {
      const root = document.querySelector('.overlay')
      if (!root) return { found: false, body: document.body.innerHTML.slice(0, 200) }
      return {
        found: true,
        title: document.title,
        champion: root.querySelector('.titlebar__name')?.textContent?.trim() ?? '',
        lane: root.querySelector('.titlebar__lane')?.textContent?.trim() ?? '',
        buttons: [...root.querySelectorAll('.titlebar__btn')].map((b) => b.getAttribute('title')),
        pinned: root.querySelector('.titlebar__btn--on') !== null,
        tabs: [...root.querySelectorAll('.tabs__item')].map((t) => t.textContent.trim()),
        activeTab: root.querySelector('.tabs__item--active')?.textContent?.trim() ?? '',
        previewTitle: root.querySelector('.preview__title')?.textContent?.trim() ?? '',
        previewWin: root.querySelector('.preview__rate')?.textContent?.trim() ?? '',
        previewRunes: root.querySelectorAll('.preview__tree .rune').length,
        shards: [...root.querySelectorAll('.preview__shards .shard')].map((s) => s.getAttribute('title')),
        options: root.querySelectorAll('.option').length,
        optionNames: [...root.querySelectorAll('.option__name')].map((n) => n.textContent.trim()),
        optionRates: [...root.querySelectorAll('.option')].slice(0, 3).map((o) => o.querySelector('.option__rates')?.innerText?.replace(/\\s+/g, ' ').trim()),
        applyLabel: root.querySelector('.footer__apply')?.textContent?.trim() ?? '',
        applyDisabled: root.querySelector('.footer__apply')?.disabled ?? null,
        empty: root.querySelector('.empty')?.innerText?.replace(/\\s+/g, ' ').trim() ?? ''
      }
    })()
  `)
  console.log('[符文 tab]', JSON.stringify(runes, null, 2))

  // 切到推荐出装
  await cdp.evaluate(`
    (() => {
      const btn = [...document.querySelectorAll('.tabs__item')].find((t) => t.textContent.trim() === '推荐出装')
      if (btn) btn.click()
    })()
  `)
  await sleep(600)
  const build = await cdp.evaluate(`
    (() => {
      const root = document.querySelector('.overlay')
      const phases = [...root.querySelectorAll('.phase')]
      return {
        phases: phases.map((p) => ({
          label: p.querySelector('.phase__label')?.textContent?.trim(),
          items: p.querySelectorAll('.item').length,
          rate: p.querySelector('.phase__rate')?.textContent?.trim()
        })),
        empty: root.querySelector('.empty')?.innerText?.replace(/\\s+/g, ' ').trim() ?? ''
      }
    })()
  `)
  console.log('[出装 tab]', JSON.stringify(build, null, 2))

  // 置顶开关
  const pinBefore = await cdp.evaluate('document.querySelector(".titlebar__btn--on") !== null')
  await cdp.evaluate('document.querySelector(".titlebar__btn").click()')
  await sleep(600)
  const pinAfter = await cdp.evaluate('document.querySelector(".titlebar__btn--on") !== null')
  console.log('[置顶]', `before=${pinBefore} after=${pinAfter}`)

  console.log('[runtime errors]', cdp.logs.length ? JSON.stringify(cdp.logs.slice(0, 5), null, 2) : '无')

  // 关闭小窗
  const closed = await mainCdp.evaluate('window.api.overlayClose()')
  await sleep(1200)
  const remain = (await listTargets()).filter((t) => t.url.includes('overlay=1'))
  console.log('[关闭]', JSON.stringify(closed), `剩余小窗 ${remain.length}`)

  // 设置页的「悬浮小窗」开关（真的写 localStorage）
  await mainCdp.evaluate(`
    (() => {
      const link = [...document.querySelectorAll('a, button')].find((el) =>
        (el.textContent || '').trim() === '设置'
      )
      if (link) link.click()
    })()
  `)
  await sleep(1600)
  const settingsReport = await mainCdp.evaluate(`
    (() => {
      const cards = [...document.querySelectorAll('.card')]
      const card = cards.find((c) => (c.querySelector('.card__title')?.textContent || '').trim() === '悬浮小窗')
      if (!card) return { found: false, url: location.pathname }
      const rows = [...card.querySelectorAll('.row')].map((row) => ({
        title: row.querySelector('.row__title')?.textContent?.trim(),
        on: row.querySelector('.switch--on') !== null
      }))
      const before = localStorage.getItem('kata.settings')
      // 点第一个开关（选人时自动打开）
      const firstSwitch = card.querySelector('.switch')
      firstSwitch?.click()
      return { found: true, rows, before, url: location.pathname }
    })()
  `)
  await sleep(500)
  const afterToggle = await mainCdp.evaluate(
    `({ stored: localStorage.getItem('kata.settings'), on: document.querySelectorAll('.card .switch--on').length })`
  )
  console.log('[设置页]', JSON.stringify(settingsReport, null, 2))
  console.log('[开关写入]', JSON.stringify(afterToggle))

  // 还原开关，别把用户配置改掉
  await mainCdp.evaluate(`
    (() => {
      const cards = [...document.querySelectorAll('.card')]
      const card = cards.find((c) => (c.querySelector('.card__title')?.textContent || '').trim() === '悬浮小窗')
      card?.querySelector('.switch')?.click()
    })()
  `)
  await sleep(400)
  const restored = await mainCdp.evaluate(`localStorage.getItem('kata.settings')`)
  console.log('[已还原]', restored)

  cdp.ws.close()
  mainCdp.ws.close()
}

main().catch((error) => {
  console.error('失败:', error)
  process.exit(1)
})
