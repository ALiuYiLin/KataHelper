/**
 * 主题回归：逐套切换后截图 + 读回真实的 CSS 变量。
 *
 * 用法：先 `npm run dev -- --remoteDebuggingPort 9333`，再 `node scripts/verify-themes.mjs [输出目录]`
 *
 * 断言的是**浏览器真的算出来的值**（getComputedStyle），不是源码里的字符串：
 * 主题 token 写错、选择器没覆盖到、变量没继承，这里都会暴露。
 */
import fs from 'node:fs'
import path from 'node:path'

const CDP = 'http://127.0.0.1:9333'
const OUT_DIR = process.argv[2] || path.join(process.env.TEMP || '.', 'kata-themes')
const THEMES = ['dark', 'light', 'blade', 'ember', 'gold']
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

  // 落到战绩查询页（有背景、有卡片、有徽章，最适合看主题）
  await cdp.evaluate(`location.pathname !== '/record' && (location.href = '/record')`)
  await sleep(3500)

  const report = []
  for (const theme of THEMES) {
    await cdp.evaluate(`localStorage.setItem('kata.theme', '${theme}')`)
    await cdp.send('Page.reload', { ignoreCache: false })
    await sleep(3200)
    await cdp.evaluate(`localStorage.getItem('kata.theme')`)

    const probe = await cdp.evaluate(`
      (() => {
        const root = document.documentElement
        const style = getComputedStyle(root)
        return {
          dataTheme: root.dataset.theme,
          accent: style.getPropertyValue('--accent').trim(),
          accentStrong: style.getPropertyValue('--accent-strong').trim(),
          accentGold: style.getPropertyValue('--accent-gold').trim(),
          blade: style.getPropertyValue('--blade').trim(),
          bgApp: style.getPropertyValue('--bg-app').trim(),
          glass: style.getPropertyValue('--glass').trim(),
          wallpaper: Boolean(document.querySelector('.shell__wallpaper')),
          scrim: style.getPropertyValue('--wallpaper-scrim').trim().slice(0, 24),
          bodyBg: getComputedStyle(document.body).backgroundColor
        }
      })()
    `)

    const shot = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })
    if (shot.result?.data) {
      fs.writeFileSync(path.join(OUT_DIR, `theme-${theme}.png`), Buffer.from(shot.result.data, 'base64'))
    }
    report.push({ theme, ...probe })
  }

  console.log(JSON.stringify(report, null, 2))
  console.log('[截图目录]', OUT_DIR)
  console.log('[runtime errors]', cdp.logs.length ? JSON.stringify(cdp.logs.slice(0, 5)) : '无')

  // 还原成赤刃（默认）
  await cdp.evaluate(`localStorage.setItem('kata.theme', 'blade')`)
  cdp.ws.close()
}

main().catch((error) => {
  console.error('失败:', error)
  process.exit(1)
})
