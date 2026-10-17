/**
 * 验证战绩页的「滚动到顶部浮标」（设计稿 zRdg0 最后一行）。
 *
 * 断言：顶部时浮标不出现 → 往下滚一段后出现 → 点它回到顶部且浮标消失。
 *
 * 用法：先 `npm run dev -- --remoteDebuggingPort 9333`，再 `node scripts/verify-back-to-top.mjs`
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

const probe = `
  (() => {
    const btn = document.querySelector('.back-to-top')
    const scroller = document.querySelector('.shell__content')
    return {
      visible: Boolean(btn),
      label: btn?.textContent?.trim() ?? '',
      scrollTop: scroller ? Math.round(scroller.scrollTop) : -1,
      scrollable: scroller ? scroller.scrollHeight > scroller.clientHeight : false
    }
  })()
`

async function main() {
  const targets = await (await fetch(`${CDP}/json/list`)).json()
  const page = targets.find((t) => t.type === 'page' && !t.url.includes('overlay=1'))
  const cdp = connect(page.webSocketDebuggerUrl)
  await cdp.ready
  await cdp.send('Runtime.enable')
  await cdp.send('Page.enable')

  await cdp.evaluate(`location.pathname !== '/record' && (location.href = '/record')`)
  await sleep(4000)
  await cdp.evaluate(`document.querySelector('.shell__content')?.scrollTo({ top: 0 })`)
  await sleep(600)
  console.log('[顶部]', JSON.stringify(await cdp.evaluate(probe)))

  // 往下滚 1200px
  await cdp.evaluate(`document.querySelector('.shell__content')?.scrollTo({ top: 1200 })`)
  await sleep(900)
  const scrolled = await cdp.evaluate(probe)
  console.log('[滚下去]', JSON.stringify(scrolled))

  const shot = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })
  const out = path.join(process.env.TEMP || '.', 'kata-backtotop.png')
  if (shot.result?.data) fs.writeFileSync(out, Buffer.from(shot.result.data, 'base64'))
  console.log('[截图]', out)

  // 点浮标
  await cdp.evaluate(`document.querySelector('.back-to-top')?.click()`)
  await sleep(1500)
  console.log('[点浮标后]', JSON.stringify(await cdp.evaluate(probe)))

  console.log('[runtime errors]', cdp.logs.length ? JSON.stringify(cdp.logs.slice(0, 5), null, 2) : '无')
  cdp.ws.close()
}

main().catch((error) => {
  console.error('失败:', error)
  process.exit(1)
})
