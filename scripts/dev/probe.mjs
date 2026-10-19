/**
 * 跑一个（或全部）应用内探针，输出 JSON。
 *
 * **默认用 Playwright**（自己起/关浏览器，不碰使用者正在用的窗口），
 * 加 `--cdp` 才改为连已开着的浏览器（9333/9334）—— 与 `design-parity.mjs` 一致。
 *
 * 用法：
 *   node scripts/dev/probe.mjs --list           # 有哪些探针
 *   node scripts/dev/probe.mjs overview         # 跑一个
 *   node scripts/dev/probe.mjs --all            # 全跑
 *   node scripts/dev/probe.mjs overview --tab=事件   # 先点 tab 再跑
 *   node scripts/dev/probe.mjs overview --cdp       # 连已开的浏览器
 */
import { withBrowser, openMatchDetail, selectTab } from './pw.mjs'
import { withPage } from './cdp.mjs'

const args = process.argv.slice(2)
const tabArg = args.find((a) => a.startsWith('--tab='))?.slice('--tab='.length)
const wantAll = args.includes('--all')
const openMatch = args.includes('--open-match')
const wantList = args.includes('--list')
const useCdp = args.includes('--cdp')
const name = args.find((a) => !a.startsWith('--'))

function fail(message) {
  console.error(`✖ ${message}`)
  process.exit(1)
}

/** 打开一局有真实数据的对局（跳过 0/0/0 的重开局），已展开则不动 */
async function openFirstRealMatch(page) {
  const opened = await page.evaluate(`(() => {
    if (document.querySelector('.detail')) return 'already-open'
    for (const row of document.querySelectorAll('.row-wrap')) {
      const kda = row.querySelector('.mrow__col--kda .mrow__strong')
      if (kda && kda.textContent.trim() !== '0 / 0 / 0') {
        row.querySelector('.mrow')?.click()
        return kda.textContent.trim()
      }
    }
    return null
  })()`)
  if (!opened) fail('没找到带真实数据的对局行（先在 /record 页面）')
  console.log('[展开对局]', opened)
  await page.waitForTimeout(4500)
}

async function run(page) {
  const hasApi = await page.evaluate('Boolean(window.__KATA_DEBUG__)')
  if (!hasApi) fail('页面里没有 window.__KATA_DEBUG__（是否 dev 启动？是否刷新过？）')

  if (openMatch) await openFirstRealMatch(page)
  if (tabArg) await selectTab(page, tabArg)

  if (wantList) {
    console.log(JSON.stringify(await page.evaluate('__KATA_DEBUG__.list()'), null, 2))
    return
  }
  if (wantAll) {
    console.log(JSON.stringify(await page.evaluate('__KATA_DEBUG__.probeAll()'), null, 2))
    return
  }
  if (!name) fail('用法：node scripts/dev/probe.mjs <探针名> | --all | --list')
  console.log(
    JSON.stringify(await page.evaluate(`__KATA_DEBUG__.probe(${JSON.stringify(name)})`), null, 2)
  )
}

if (useCdp) {
  await withPage('localhost:5173', async (page) => run(page))
} else {
  await withBrowser(async (page, ctx) => {
    await page.goto('http://localhost:5173/record', { waitUntil: 'domcontentloaded' })
    await page.waitForTimeout(2500)
    await run(page)
    // 过滤已知噪音（favicon 404 / 扩展协议），只报真错误
    const real = (ctx?.errors ?? []).filter(
      (e) => !/favicon|404 \(Not Found\)|ERR_UNKNOWN_URL_SCHEME/.test(e)
    )
    if (real.length) console.error('[页面错误]', JSON.stringify(real.slice(0, 3)))
  })
}
