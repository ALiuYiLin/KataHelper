/**
 * 零依赖 CDP 客户端（Node 内置 `fetch` + 全局 `WebSocket`，不需要 ws / playwright）。
 *
 * 为什么要有它：之前每次验证都往 `%TEMP%` 里现写一份连接代码，几十份互相复制、
 * 不进版本库、也没法复用。这里把「连上某个 Electron 窗口 → 求值 → 截图」收成一套 API，
 * 上层只写探针逻辑。
 *
 * 参照 LeagueAkari 的 `DESIGN/.tmp/cdp.mjs`（同样的 listTargets / connect / withPage 结构）。
 *
 * 用法：
 *   import { listTargets, withPage, evaluate } from './cdp.mjs'
 *   await withPage('record', async (page) => { console.log(await evaluate(page, '1+1')) })
 */
const DEFAULT_PORT = Number(process.env.CDP_PORT || 9333)

/** 列出所有可调试页面（过滤 devtools 自身） */
export async function listTargets(port = DEFAULT_PORT) {
  const res = await fetch(`http://127.0.0.1:${port}/json/list`)
  if (!res.ok) throw new Error(`CDP /json/list 返回 ${res.status}（dev 是否带 --remoteDebuggingPort？）`)
  const targets = await res.json()
  return targets.filter((t) => t.type === 'page' && !String(t.url).startsWith('devtools://'))
}

/** 按 URL 子串或 targetId 找页面 */
export function findTarget(targets, matcher) {
  const hit = targets.find((t) => String(t.url).includes(matcher) || t.id === matcher)
  if (!hit) {
    const list = targets.map((t) => `${t.id} ${t.url}`).join('\n  ')
    throw new Error(`找不到匹配「${matcher}」的页面，现有：\n  ${list}`)
  }
  return hit
}

/** 连接一个 target，返回 { send, evaluate, screenshot, close, events } */
export function connect(target) {
  if (typeof WebSocket === 'undefined') {
    throw new Error('需要 Node 22+（内置 WebSocket）；当前 node 版本：' + process.version)
  }
  const ws = new WebSocket(target.webSocketDebuggerUrl)
  let seq = 0
  const pending = new Map()
  const events = []
  const listeners = []

  ws.addEventListener('message', (event) => {
    const msg = JSON.parse(event.data)
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id)
      pending.delete(msg.id)
      msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result)
      return
    }
    if (msg.method) {
      events.push(msg)
      for (const listener of listeners) listener(msg)
    }
  })

  const ready = new Promise((resolve, reject) => {
    ws.addEventListener('open', () => resolve())
    ws.addEventListener('error', (e) => reject(new Error('CDP 连接失败: ' + (e?.message ?? 'unknown'))))
  })

  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = ++seq
      pending.set(id, { resolve, reject })
      ws.send(JSON.stringify({ id, method, params }))
    })

  /** 在页面里求值：返回 JSON 可序列化的值（异常会带着堆栈抛回来） */
  const evaluate = async (expression, { awaitPromise = true } = {}) => {
    const result = await send('Runtime.evaluate', {
      expression,
      awaitPromise,
      returnByValue: true,
      userGesture: true
    })
    if (result.exceptionDetails) {
      const detail = result.exceptionDetails
      throw new Error(
        `页面求值异常: ${detail.exception?.description ?? detail.text ?? 'unknown'}`
      )
    }
    return result.result?.value
  }

  /** 截图：返回 Buffer；传 clip 可只截一块 */
  const screenshot = async ({ clip, format = 'png' } = {}) => {
    const result = await send('Page.captureScreenshot', { format, fromSurface: true, ...(clip ? { clip } : {}) })
    return Buffer.from(result.data, 'base64')
  }

  return {
    ws,
    send,
    evaluate,
    screenshot,
    ready,
    events,
    on: (fn) => listeners.push(fn),
    close: () => ws.close()
  }
}

/** 连上去跑一段逻辑，结束后自动关闭 */
export async function withPage(matcher, fn, port = DEFAULT_PORT) {
  const target = findTarget(await listTargets(port), matcher)
  const page = connect(target)
  await page.ready
  await page.send('Runtime.enable')
  await page.send('Page.enable')
  try {
    return await fn(page, target)
  } finally {
    page.close()
  }
}

/** 简单轮询等待某个表达式为真（导航后等元素出现时用） */
export async function waitFor(page, expression, { timeout = 15000, interval = 250 } = {}) {
  const started = Date.now()
  while (Date.now() - started < timeout) {
    const ok = await page.evaluate(`Boolean(${expression})`).catch(() => false)
    if (ok) return true
    await new Promise((r) => setTimeout(r, interval))
  }
  throw new Error(`等待超时：${expression}`)
}
