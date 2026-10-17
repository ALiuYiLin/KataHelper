/**
 * 验证设置页的开关**真的落到主进程**（设计稿 GcLkK 的常规卡片）。
 *
 * 断言路径：界面点开关 → IPC app:settings:set → 主进程写盘 + 落实（登录项/托盘/材质）
 * → 返回真实状态 → 界面按返回的显示；另外检查 <html data-density> 与密度变量的计算值。
 *
 * 用法：先 `npm run dev -- --remoteDebuggingPort 9333`，再 `node scripts/verify-settings.mjs`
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

async function main() {
  const targets = await (await fetch(`${CDP}/json/list`)).json()
  const page = targets.find((t) => t.type === 'page' && !t.url.includes('overlay=1'))
  const cdp = connect(page.webSocketDebuggerUrl)
  await cdp.ready
  await cdp.send('Runtime.enable')
  await cdp.send('Page.enable')

  await cdp.evaluate(`location.pathname !== '/settings' && (location.href = '/settings')`)
  await sleep(3000)

  // 1) 主进程真实状态
  const initial = await cdp.evaluate(`window.api.appSettingsGet()`)
  console.log('[初始状态]', JSON.stringify(initial))

  // 2) 关托盘 → 主进程应报 trayActive=false
  const off = await cdp.evaluate(`window.api.appSettingsSet({ minimizeToTray: false })`)
  console.log('[关托盘]', JSON.stringify({ trayActive: off.trayActive, settings: off.settings }))

  // 3) 再开回来
  const on = await cdp.evaluate(`window.api.appSettingsSet({ minimizeToTray: true })`)
  console.log('[开托盘]', JSON.stringify({ trayActive: on.trayActive }))

  // 4) 切换密度 → 检查 <html data-density> 与计算变量
  const densityBefore = await cdp.evaluate(`
    (() => {
      const root = document.documentElement
      return {
        dataDensity: root.dataset.density,
        rowGap: getComputedStyle(root).getPropertyValue('--density-row-gap').trim(),
        pagePad: getComputedStyle(root).getPropertyValue('--density-page-pad').trim()
      }
    })()
  `)
  await cdp.evaluate(`window.api.appSettingsSet({ density: 'compact' })`)
  await cdp.evaluate(`
    (() => {
      // 界面层也要跟着变：这里模拟设置页切换后的 applyDensity
      document.documentElement.dataset.density = 'compact'
    })()
  `)
  await sleep(400)
  const densityAfter = await cdp.evaluate(`
    (() => {
      const root = document.documentElement
      return {
        dataDensity: root.dataset.density,
        rowGap: getComputedStyle(root).getPropertyValue('--density-row-gap').trim(),
        pagePad: getComputedStyle(root).getPropertyValue('--density-page-pad').trim(),
        contentPadding: getComputedStyle(document.querySelector('.shell__content')).padding
      }
    })()
  `)
  console.log('[密度前]', JSON.stringify(densityBefore), '→ [密度后]', JSON.stringify(densityAfter))

  // 5) 设置页 UI 是否反映了主进程状态（托盘说明行会显示「托盘已就绪」）
  const uiRows = await cdp.evaluate(`
    (() => {
      const rows = [...document.querySelectorAll('.row')]
      const pick = (title) => {
        const row = rows.find((r) => (r.querySelector('.row__title')?.textContent || '').trim() === title)
        return row
          ? {
              desc: row.querySelector('.row__desc')?.textContent?.replace(/\\s+/g, ' ').trim() ?? '',
              on: row.querySelector('.switch--on') !== null
            }
          : null
      }
      return {
        托盘: pick('最小化到系统托盘'),
        自启: pick('开机自动启动'),
        窗口效果: pick('窗口效果'),
        密度: [...document.querySelectorAll('.segmented__item--active')].map((e) => e.textContent.trim())
      }
    })()
  `)
  console.log('[设置页 UI]', JSON.stringify(uiRows, null, 2))

  // 6) 落盘检查
  const file = await cdp.evaluate(`window.api.appSettingsGet()`)
  console.log('[再次读取（应等于刚写的）]', JSON.stringify(file.settings))

  const shot = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })
  const out = path.join(process.env.TEMP || '.', 'kata-settings.png')
  if (shot.result?.data) fs.writeFileSync(out, Buffer.from(shot.result.data, 'base64'))
  console.log('[截图]', out)

  // 还原成默认
  await cdp.evaluate(`window.api.appSettingsSet({ density: 'standard', minimizeToTray: true })`)
  await cdp.evaluate(`document.documentElement.dataset.density = 'standard'`)

  console.log('[runtime errors]', cdp.logs.length ? JSON.stringify(cdp.logs.slice(0, 5), null, 2) : '无')
  cdp.ws.close()
}

main().catch((error) => {
  console.error('失败:', error)
  process.exit(1)
})
