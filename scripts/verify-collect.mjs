/**
 * 验证战绩页的「采集模式」（设计稿 zRdg0）。
 *
 * 点「采集」→ 观察横幅计数（已收集 N 页 / 已扫描 M 场 / 命中 K 场）→ 中止 → 回常规页。
 * 顺便断言：采集中筛选被禁用、列表行仍然渲染、没有运行时错误。
 *
 * 用法：先 `npm run dev -- --remoteDebuggingPort 9333`，再 `node scripts/verify-collect.mjs`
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
    } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      logs.push('console.error ' + msg.params.args.map((a) => a.value ?? a.description).join(' '))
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

const readBanner = `
  (() => {
    const banner = document.querySelector('.collect')
    if (!banner) return { present: false }
    return {
      present: true,
      title: banner.querySelector('.collect__title')?.textContent?.replace(/\\s+/g, ' ').trim(),
      sub: banner.querySelector('.collect__sub')?.textContent?.replace(/\\s+/g, ' ').trim(),
      buttons: [...banner.querySelectorAll('.collect__btn')].map((b) => ({
        label: b.textContent.trim(),
        disabled: b.disabled
      })),
      filterHidden: document.querySelector('.collect__locked') !== null,
      pager: document.querySelector('.collect__page')?.textContent?.trim() ?? '',
      firstRow: document.querySelector('.mrow .mrow__champ-name')?.textContent?.trim() ?? '',
      segmented: document.querySelectorAll('.segmented').length,
      rows: document.querySelectorAll('.mrow').length
    }
  })()
`

async function main() {
  const targets = await (await fetch(`${CDP}/json/list`)).json()
  const page = targets.find((t) => t.type === 'page' && !t.url.includes('overlay=1'))
  if (!page) throw new Error('没有主窗口 target')
  const cdp = connect(page.webSocketDebuggerUrl)
  await cdp.ready
  await cdp.send('Runtime.enable')
  await cdp.send('Page.enable')

  await cdp.evaluate(`location.pathname !== '/record' && (location.href = '/record')`)
  await sleep(3500)

  const before = await cdp.evaluate(readBanner)
  console.log('[开始前]', JSON.stringify(before))

  // 点采集
  const started = await cdp.evaluate(`
    (() => {
      const btn = document.querySelector('.collect__start')
      if (!btn) return 'no-button'
      btn.click()
      return 'clicked'
    })()
  `)
  console.log('[点击采集]', started)

  for (const wait of [2500, 4000, 6000]) {
    await sleep(wait)
    const banner = await cdp.evaluate(readBanner)
    console.log(`[采集 +${wait}ms]`, JSON.stringify(banner))
    if (!banner.present) break
  }

  // 翻页：点 › 应该换到第 2 页且首行变化
  const pageOne = await cdp.evaluate(`document.querySelector('.mrow .mrow__champ-name')?.textContent?.trim() ?? ''`)
  await cdp.evaluate(`
    (() => {
      const btn = [...document.querySelectorAll('.collect__btn')].find((b) => b.textContent.trim() === '›')
      if (btn && !btn.disabled) btn.click()
    })()
  `)
  await sleep(900)
  const pageTwo = await cdp.evaluate(`
    (() => ({
      pager: document.querySelector('.collect__page')?.textContent?.trim() ?? '',
      firstRow: document.querySelector('.mrow .mrow__champ-name')?.textContent?.trim() ?? '',
      rows: document.querySelectorAll('.mrow').length
    }))()
  `)
  console.log('[第 1 页首行]', pageOne, '| [翻页后]', JSON.stringify(pageTwo))

  // 截个图看横幅
  const shot = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })
  const out = path.join(process.env.TEMP || '.', 'kata-collect.png')
  if (shot.result?.data) fs.writeFileSync(out, Buffer.from(shot.result.data, 'base64'))
  console.log('[截图]', out)

  // 中止
  await cdp.evaluate(`
    (() => {
      const btn = [...document.querySelectorAll('.collect__btn')].find((b) => b.textContent.includes('中止'))
      if (btn && !btn.disabled) btn.click()
    })()
  `)
  await sleep(1200)
  console.log('[中止后]', JSON.stringify(await cdp.evaluate(readBanner)))

  // 回常规页
  await cdp.evaluate(`
    (() => {
      const btn = [...document.querySelectorAll('.collect__btn')].find((b) => b.textContent.includes('重新加载常规页'))
      if (btn) btn.click()
    })()
  `)
  await sleep(2500)
  const back = await cdp.evaluate(`
    (() => ({
      banner: document.querySelector('.collect') !== null,
      segmented: document.querySelectorAll('.segmented').length,
      rows: document.querySelectorAll('.mrow').length,
      startButton: document.querySelector('.collect__start') !== null
    }))()
  `)
  console.log('[回常规页]', JSON.stringify(back))
  console.log('[runtime errors]', cdp.logs.length ? JSON.stringify(cdp.logs.slice(0, 5), null, 2) : '无')
  cdp.ws.close()
}

main().catch((error) => {
  console.error('失败:', error)
  process.exit(1)
})
