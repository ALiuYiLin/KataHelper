/**
 * 用 Playwright 驱动**页面**（不是驱动 Electron 窗口）。
 *
 * ## 为什么不再手工 CDP
 *
 * 之前那套「起 Chrome + 连 CDP 端口 + 自己管 PID」是因为页面只有在 Electron 窗口里
 * 才有数据（没有 preload 就没有 `window.api`）。现在有了 IPC 桥
 * （`src/main/devBridge.ts` + `src/renderer/src/debug/browserBridge.ts`），
 * `http://localhost:5173` 在**普通浏览器**里就能拿到真实数据 ——
 * 那 Playwright 就是更好的工具：
 *
 * - **生命周期自己管**：launch → 用 → close，不用记 PID、不用 `taskkill`，
 *   绝不会碰到使用者自己的浏览器窗口（这正是之前出过事故的地方）
 * - **不用手工等**：`page.goto` / `waitForSelector` / `expect` 都有内建重试
 * - **一次跑完就关**：CI 友好；还能拿 trace / video
 *
 * 用的是 `playwright-core`（**不下载浏览器**），直接指向本机已安装的 Chrome/Edge。
 *
 * ## CDP 还有用的地方
 *
 * - 要调试**真实的 Electron 窗口**（preload/IPC、悬浮小窗 overlay）—— 那时用
 *   `chromium.connectOverCDP('http://127.0.0.1:9333')` 或 `scripts/dev/cdp.mjs`
 * - 想复用使用者已经开着的浏览器 —— 同上，连 CDP 即可
 *
 * 用法：
 *   import { withBrowser } from './pw.mjs'
 *   await withBrowser(async (page) => {
 *     await page.goto('/record')
 *     console.log(await page.evaluate("__KATA_DEBUG__.probe('overview')"))
 *   })
 */
import { existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { chromium } from 'playwright-core'

const BASE = process.env.KATA_BASE_URL || 'http://localhost:5173'

const CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  path.join(process.env.LOCALAPPDATA ?? '', 'Google/Chrome/Application/chrome.exe'),
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
].filter(Boolean)

function findBrowser() {
  const hit = CANDIDATES.find((candidate) => existsSync(candidate))
  if (!hit) throw new Error('没找到 Chrome / Edge，可用 CHROME_PATH 指定')
  return hit
}

/**
 * 起一个**独立**浏览器（临时 profile，用完即关），把 page 交给回调。
 *
 * @param fn      回调，拿到 Playwright 的 Page
 * @param options headless 默认 true；viewport 默认 1440×900（与设计稿画布同宽）
 */
export async function withBrowser(fn, options = {}) {
  const { headless = true, viewport = { width: 1440, height: 900 }, slowMo = 0 } = options
  // Playwright 每次 launch 自带独立临时 profile，不需要（也不允许）传 --user-data-dir；
  // 这样和使用者的日常浏览器天然隔离，关掉时只关自己这一个进程。
  const browser = await chromium.launch({
    executablePath: findBrowser(),
    headless,
    slowMo,
    args: ['--no-first-run', '--no-default-browser-check']
  })
  const context = await browser.newContext({ viewport })
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(String(error)))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  try {
    return await fn(page, { browser, context, errors, baseUrl: BASE })
  } finally {
    // 自己起的自己关：不依赖 PID、不影响别人
    await context.close().catch(() => {})
    await browser.close().catch(() => {})
  }
}

/** 打开战绩页并展开一局有真实数据的对局（幂等） */
export async function openMatchDetail(page) {
  await page.goto(`${BASE}/record`, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('.row-wrap', { timeout: 20000 })
  const already = await page.$('.detail')
  if (already) return
  const clicked = await page.evaluate(`(() => {
    for (const row of document.querySelectorAll('.row-wrap')) {
      const kda = row.querySelector('.mrow__col--kda .mrow__strong')
      if (kda && kda.textContent.trim() !== '0 / 0 / 0') {
        row.querySelector('.mrow')?.click()
        return kda.textContent.trim()
      }
    }
    return null
  })()`)
  if (!clicked) throw new Error('没找到带真实数据的对局行')
  await page.waitForSelector('.detail', { timeout: 20000 })
}

/** 切到详情里的某个 tab（按文案） */
export async function selectTab(page, label) {
  const hit = await page.evaluate(`(() => {
    const el = [...document.querySelectorAll('.detail .segmented__item')].find((x) => x.textContent.trim() === ${JSON.stringify(label)})
    if (!el) return false
    el.click()
    return true
  })()`)
  if (!hit) throw new Error(`没找到 tab「${label}」`)
  await page.waitForTimeout(600)
}

/** 跑一个探针 */
export async function probe(page, name) {
  return await page.evaluate(`__KATA_DEBUG__.probe(${JSON.stringify(name)})`)
}
