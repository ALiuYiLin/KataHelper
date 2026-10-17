/**
 * 逐屏「一致度」审计：把设计稿每屏的文案抽出来，看实现里真正渲染了多少。
 *
 * 这是一把**客观尺子**：设计稿里写死的文案（"对局记录""我的排名""已禁用英雄"…）
 * 如果实现里根本没出现，说明那一块要么没做、要么文案不同 —— 两者都值得看。
 * 反过来，mock 数据（"Hide on bush"、假的胜率）本来就不该出现在实现里，
 * 所以这个数值不是「分数」，而是「哪些设计文案没落地」的线索。
 *
 * 用法：先 `npm run dev -- --remoteDebuggingPort 9333`，再
 *   node scripts/audit-design-parity.mjs [--verbose]
 */
import { execFileSync } from 'node:child_process'

const CDP = 'http://127.0.0.1:9333'
const verbose = process.argv.includes('--verbose')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** 设计稿帧 ↔ 实现路由（赤刃变体） */
const SCREENS = [
  { frame: 'xEBSa', route: '/record', name: '战绩查询 · 赤刃' },
  { frame: 'FdsFG', route: '/game', name: '对局助手 · 赤刃' },
  { frame: 'QCDDF', route: '/champions', name: '英雄数据 · 赤刃' },
  { frame: 'VLaxp', route: '/rank', name: '排行榜 · 赤刃' },
  { frame: 'm7MIwd', route: '/automation', name: '自动化 · 赤刃' },
  { frame: 'YTpuS', route: '/settings', name: '设置 · 赤刃' },
  { frame: 'i7WJ81', route: '/record', name: '对局展开 · 概览', expand: true },
  // 小窗要在另一个窗口里量（见 scripts/verify-overlay.mjs），主窗口量不到\n  { frame: 'cffUE', route: '/record', name: '小窗 · 符文与出装', overlay: true }
]

/** 设计稿里的「假数据」文案，不该出现在实现里（出现了反而说明硬编码） */
const MOCK_HINTS = [
  'Hide on bush',
  '夏福涛',
  '劫',
  '亚索',
  '亚托克斯',
  '卡莎',
  '32.4K',
  '62.4K',
  '18,400',
  '7.87',
  '15.04',
  '04:32',
  '09:12',
  '2026-10-16'
]

/** 抽设计稿某帧的所有文案 */
function frameTexts(frameId) {
  const output = execFileSync(
    process.execPath,
    ['DESIGN/pen-survey.cjs', frameId],
    { encoding: 'utf8', cwd: process.cwd() }
  )
  // pen-survey 默认模式每行就是一条文案（缩进表示层级），没有引号
  return output
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'))
}

function connect(wsUrl) {
  const ws = new WebSocket(wsUrl)
  let seq = 0
  const pending = new Map()
  ws.addEventListener('message', (event) => {
    const msg = JSON.parse(event.data)
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg)
      pending.delete(msg.id)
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
    return res.result?.result?.value
  }
  return { ws, ready, send, evaluate }
}

async function main() {
  const targets = await (await fetch(`${CDP}/json/list`)).json()
  const target = targets.find((t) => t.type === 'page' && !t.url.includes('overlay=1'))
  const cdp = connect(target.webSocketDebuggerUrl)
  await cdp.ready
  await cdp.send('Runtime.enable')
  await cdp.send('Page.enable')

  const rows = []
  for (const screen of SCREENS) {
    if (screen.overlay) {
      // 小窗是独立 BrowserWindow，主窗口里量不到它的文案
      rows.push({
        name: screen.name,
        frame: screen.frame,
        route: '（另一个窗口）',
        skipped: '小窗在独立窗口里，用 scripts/verify-overlay.mjs 验证'
      })
      continue
    }
    const designTexts = frameTexts(screen.frame)
    /*
     * 只比「UI 文案」：设计稿里有大量假数据（Hide on bush、62%、1,204 场、14:32…），
     * 那些本来就不该出现在实现里，混进来会把一致度算低。
     * 规则：不含数字、长度 2~14、且不在假名字名单里。
     */
    const candidates = [...new Set(designTexts)].filter(
      (text) =>
        text.length >= 2 &&
        text.length <= 14 &&
        !/\d/.test(text) &&
        !/^[\s:./+%-]+$/.test(text) &&
        !MOCK_HINTS.includes(text)
    )

    await cdp.evaluate(`location.href = '${screen.route}'`)
    await sleep(3200)
    if (screen.expand) {
      await cdp.evaluate(`
        (() => {
          if (document.querySelector('.detail')) return
          document.querySelector('.mrow')?.click()
        })()
      `)
      await sleep(2500)
      // 概览 tab 是默认，展开即可
    }
    // 除了可见文本，把 placeholder / title / aria-label 也算进来（输入框提示语不在 innerText 里）
    const rendered = await cdp.evaluate(`
      (() => {
        const attrs = [...document.querySelectorAll('[placeholder],[title],[aria-label]')]
          .map((el) =>
            [el.getAttribute('placeholder'), el.getAttribute('title'), el.getAttribute('aria-label')]
              .filter(Boolean)
              .join(' ')
          )
          .join(' ')
        return ((document.body.innerText || '') + ' ' + attrs).replace(/\\s+/g, ' ')
      })()
    `)

    const missing = candidates.filter((text) => !rendered.includes(text))
    const hit = candidates.length - missing.length
    rows.push({
      name: screen.name,
      frame: screen.frame,
      route: screen.route,
      designTexts: candidates.length,
      hit,
      coverage: candidates.length ? Math.round((hit / candidates.length) * 100) : 100,
      missing: verbose ? missing : missing.slice(0, 6)
    })
  }

  console.log(JSON.stringify(rows, null, 2))
  const totalDesign = rows.reduce((sum, row) => sum + row.designTexts, 0)
  const totalHit = rows.reduce((sum, row) => sum + row.hit, 0)
  console.log(
    `\n合计：设计文案 ${totalDesign} 条，实现中出现 ${totalHit} 条（${Math.round(
      (totalHit / Math.max(1, totalDesign)) * 100
    )}%）`
  )
  cdp.ws.close()
}

main().catch((error) => {
  console.error('失败:', error)
  process.exit(1)
})