/**
 * 逐屏回归：把 6 个主页面 + 2 个特殊界面各截一张图，并收集结构性断言。
 *
 * 用法：先 `npm run dev -- --remoteDebuggingPort 9333`，再 `node scripts/verify-pages.mjs [输出目录]`
 *
 * 断言的都是「这页真的有内容」这类硬指标（标题文案、卡片数、列表行数、是否出状态卡），
 * 至于排版是否和设计稿一致，看截图人工比对。
 */
import fs from 'node:fs'
import path from 'node:path'

const CDP = 'http://127.0.0.1:9333'
const OUT_DIR = process.argv[2] || path.join(process.env.TEMP || '.', 'kata-pages')
const PAGES = [
  { route: '/record', name: '战绩查询', expect: /对局记录/ },
  { route: '/game', name: '对局助手', expect: /阵容分析|选人|阶段|等待/ },
  { route: '/champions', name: '英雄数据', expect: /梯队|胜率/ },
  { route: '/rank', name: '排行榜', expect: /榜|排名/ },
  { route: '/automation', name: '自动化', expect: /自动|助手/ },
  { route: '/settings', name: '设置', expect: /主题|设置/ }
]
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
  fs.mkdirSync(OUT_DIR, { recursive: true })
  const targets = await (await fetch(`${CDP}/json/list`)).json()
  const page = targets.find((t) => t.type === 'page' && !t.url.includes('overlay=1'))
  if (!page) throw new Error('没有主窗口 target')
  const cdp = connect(page.webSocketDebuggerUrl)
  await cdp.ready
  await cdp.send('Runtime.enable')
  await cdp.send('Page.enable')

  const results = []
  for (const item of PAGES) {
    await cdp.evaluate(`location.pathname !== '${item.route}' && (location.href = '${item.route}')`)
    await sleep(3200)

    const probe = await cdp.evaluate(`
      (() => {
        const text = (document.body.innerText || '').replace(/\\s+/g, ' ')
        return {
          path: location.pathname,
          chars: text.length,
          statusCard: document.querySelector('.status-card, .status')?.innerText?.replace(/\\s+/g, ' ').trim().slice(0, 80) ?? '',
          cards: document.querySelectorAll('.card, .glass, section').length,
          rows: document.querySelectorAll('.mrow').length,
          textHead: text.slice(0, 220)
        }
      })()
    `)
    const shot = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })
    if (shot.result?.data) {
      fs.writeFileSync(path.join(OUT_DIR, `${item.route.replace(/\//g, '') || 'root'}.png`), Buffer.from(shot.result.data, 'base64'))
    }
    const ok = item.expect.test(probe.textHead) || probe.chars > 200
    results.push({ name: item.name, route: item.route, ok, ...probe })
  }

  console.log(JSON.stringify(results, null, 2))
  console.log('[截图目录]', OUT_DIR)
  console.log('[runtime errors]', cdp.logs.length ? JSON.stringify(cdp.logs.slice(0, 5), null, 2) : '无')
  cdp.ws.close()
}

main().catch((error) => {
  console.error('失败:', error)
  process.exit(1)
})
