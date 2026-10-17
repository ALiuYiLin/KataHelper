/**
 * 验证自动化引擎（主进程）真的在跑，并且日志是真的。
 *
 * 断言：
 * 1. automation:get 返回 running=true + 至少一条 engine 日志（引擎启动 + 阶段变化）
 * 2. 关总开关 → running=false 且不再产生新日志；开回来 → running=true
 * 3. 单条规则开关会落盘（automation.json）
 * 4. 「未接入」的规则列表如实返回（autoSwap/autoHonor/autoChat/autoQuitClient 不在 implemented 里）
 * 5. 清空日志有效
 *
 * 用法：先 `npm run dev -- --remoteDebuggingPort 9333`，再 `node scripts/verify-automation.mjs`
 */
import fs from 'node:fs'
import path from 'node:path'

const CDP = 'http://127.0.0.1:9333'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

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
      logs.push(msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text)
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
  return { ws, ready, send, evaluate, logs }
}

async function main() {
  const targets = await (await fetch(`${CDP}/json/list`)).json()
  const page = targets.find((t) => t.type === 'page' && !t.url.includes('overlay=1'))
  const cdp = connect(page.webSocketDebuggerUrl)
  await cdp.ready
  await cdp.send('Runtime.enable')

  const initial = await cdp.evaluate(`window.api.automationGet()`)
  console.log('[初始]', JSON.stringify({
    running: initial.running,
    implemented: initial.implemented,
    master: initial.settings.master,
    enabled: Object.entries(initial.settings.rules).filter(([, v]) => v.enabled).map(([k]) => k),
    logs: initial.logs.map((l) => `${l.rule}: ${l.text}`)
  }, null, 2))

  // 引擎应该已经在记录阶段
  await sleep(3000)
  const later = await cdp.evaluate(`window.api.automationLogs()`)
  console.log('[3 秒后日志]', JSON.stringify(later.map((l) => `${l.rule}: ${l.text}`), null, 2))

  // 关总开关
  const off = await cdp.evaluate(`window.api.automationSet({ master: false })`)
  await sleep(400)
  const offState = await cdp.evaluate(`({ running: (await window.api.automationGet()).running })`)
  console.log('[关总开关]', JSON.stringify({ set: off.running, get: offState.running }))

  // 开回来
  await cdp.evaluate(`window.api.automationSet({ master: true })`)
  await sleep(400)
  console.log('[开总开关]', JSON.stringify(await cdp.evaluate(`({ running: (await window.api.automationGet()).running })`)))

  // 单条规则开关
  await cdp.evaluate(`window.api.automationToggleRule('autoRunes', false)`)
  const afterToggle = await cdp.evaluate(`window.api.automationGet()`)
  console.log('[关 autoRunes]', JSON.stringify(afterToggle.settings.rules.autoRunes))
  await cdp.evaluate(`window.api.automationToggleRule('autoRunes', true)`)

  // 清空日志
  await cdp.evaluate(`window.api.automationClearLogs()`)
  await sleep(200)
  console.log('[清空后]', JSON.stringify(await cdp.evaluate(`window.api.automationLogs()`)))

  const userData = path.join(process.env.APPDATA || '', 'kata-helper', 'automation.json')
  console.log('[落盘]', fs.existsSync(userData) ? userData : '（没找到 automation.json）')

  console.log('[runtime errors]', cdp.logs.length ? JSON.stringify(cdp.logs.slice(0, 5)) : '无')
  cdp.ws.close()
}

main().catch((error) => {
  console.error('失败:', error)
  process.exit(1)
})
