/**
 * 验证自动化页：开关真的写主进程、运行日志是真的、未接入的规则是禁用的。
 *
 * 用法：先 `npm run dev -- --remoteDebuggingPort 9333`，再 `node scripts/verify-automation-page.mjs`
 */
import fs from 'node:fs'
import path from 'node:path'

const CDP = 'http://127.0.0.1:9333'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function connect(wsUrl) {
  const ws = new WebSocket(wsUrl)
  let seq = 0
  const pending = new Map()
  const errors = []
  ws.addEventListener('message', (event) => {
    const msg = JSON.parse(event.data)
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg)
      pending.delete(msg.id)
    } else if (msg.method === 'Runtime.exceptionThrown') {
      errors.push(msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text)
    } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      errors.push('console.error ' + msg.params.args.map((a) => a.value ?? a.description).join(' '))
    }
  })
  const ready = new Promise((r) => ws.addEventListener('open', r))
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
  return { ws, ready, send, evaluate, errors }
}

async function main() {
  const targets = await (await fetch(`${CDP}/json/list`)).json()
  const page = targets.find((t) => t.type === 'page' && !t.url.includes('overlay=1'))
  const cdp = connect(page.webSocketDebuggerUrl)
  await cdp.ready
  await cdp.send('Runtime.enable')
  await cdp.send('Page.enable')

  await cdp.evaluate(`location.pathname !== '/automation' && (location.href = '/automation')`)
  await sleep(3500)

  const snapshot = await cdp.evaluate(`
    (() => {
      const rules = [...document.querySelectorAll('.rule')].map((card) => {
        const btn = card.querySelector('.toggle')
        return {
          title: card.querySelector('.rule__title')?.textContent?.trim(),
          state: card.querySelector('.rule__state')?.textContent?.trim(),
          on: card.classList.contains('rule--on'),
          disabled: btn?.disabled ?? null
        }
      })
      const logs = [...document.querySelectorAll('.log')].map((row) =>
        (row.innerText || '').replace(/\\s+/g, ' ').trim()
      )
      const master = document.querySelector('.master .toggle, .master-card .toggle')
      return {
        rules,
        logs,
        logCount: logs.length,
        masterOn: master ? master.classList.contains('toggle--on') : null,
        hotkeys: [...document.querySelectorAll('.hotkey')].map((h) => (h.innerText || '').replace(/\\s+/g, ' ').trim())
      }
    })()
  `)
  console.log('[页面快照]', JSON.stringify(snapshot, null, 2))

  // 点第 2 条规则（自动禁用）→ 应该写进主进程
  const toggled = await cdp.evaluate(`
    (() => {
      const card = [...document.querySelectorAll('.rule')][1]
      const btn = card?.querySelector('.toggle')
      if (!btn || btn.disabled) return 'disabled'
      btn.click()
      return 'clicked'
    })()
  `)
  await sleep(900)
  const afterToggle = await cdp.evaluate(`
    (async () => {
      const state = await window.api.automationGet()
      return { rules: state.settings.rules, pageState: [...document.querySelectorAll('.rule')].map((c) => c.querySelector('.rule__state')?.textContent?.trim()) }
    })()
  `)
  console.log('[点第 2 条]', toggled, JSON.stringify({ autoBan: afterToggle.rules.autoBan, pageState: afterToggle.pageState }))
  // 还原
  await cdp.evaluate(`window.api.automationToggleRule('autoBan', true)`)

  // 点「未接入」那条（自动交换位置，索引 4）→ 按钮应禁用
  const unimplemented = await cdp.evaluate(`
    (() => {
      const card = [...document.querySelectorAll('.rule')][4]
      const btn = card?.querySelector('.toggle')
      return { disabled: btn?.disabled ?? null, state: card?.querySelector('.rule__state')?.textContent?.trim() }
    })()
  `)
  console.log('[未接入规则]', JSON.stringify(unimplemented))

  const shot = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })
  const out = path.join(process.env.TEMP || '.', 'kata-automation.png')
  if (shot.result?.data) fs.writeFileSync(out, Buffer.from(shot.result.data, 'base64'))
  console.log('[截图]', out)

  console.log('[runtime errors]', cdp.errors.length ? JSON.stringify(cdp.errors.slice(0, 5)) : '无')
  cdp.ws.close()
}

main().catch((error) => {
  console.error('失败:', error)
  process.exit(1)
})
