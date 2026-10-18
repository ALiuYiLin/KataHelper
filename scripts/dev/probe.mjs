/**
 * 跑一个（或全部）应用内探针，输出 JSON。
 *
 * 前置：`npm run dev -- --remoteDebuggingPort 9333`，并在页面上把要测的界面打开
 * （比如对局详情要先展开一局、切到对应 tab）。
 *
 * 用法：
 *   node scripts/dev/probe.mjs --list           # 有哪些探针
 *   node scripts/dev/probe.mjs overview         # 跑一个
 *   node scripts/dev/probe.mjs --all            # 全跑
 *   node scripts/dev/probe.mjs overview --tab=事件   # 先点 tab 再跑
 */
import { withPage } from './cdp.mjs'

const args = process.argv.slice(2)
const tabArg = args.find((a) => a.startsWith('--tab='))?.slice('--tab='.length)
const wantAll = args.includes('--all')
const openMatch = args.includes('--open-match')
const wantList = args.includes('--list')
const name = args.find((a) => !a.startsWith('--'))

function fail(message) {
  console.error(`✖ ${message}`)
  process.exit(1)
}

await withPage('localhost:5173', async (page) => {
  const hasApi = await page.evaluate('Boolean(window.__KATA_DEBUG__)')
  if (!hasApi) fail('页面里没有 window.__KATA_DEBUG__（是否 dev 启动？是否刷新过？）')

  if (openMatch) {
    // 展开一局有真实数据的对局（跳过重开局的 0/0/0）
    const opened = await page.evaluate(`(() => {
      // 幂等：已经展开就不动了（再点一次会收起）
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
    await new Promise((r) => setTimeout(r, 4500))
  }

  if (tabArg) {
    const clicked = await page.evaluate(`(() => {
        const label = ${JSON.stringify(tabArg)}
        const hit = [...document.querySelectorAll('.detail .segmented__item')].find(
          (el) => el.textContent.trim() === label
        )
        if (!hit) return false
        hit.click()
        return true
      })()`
    )
    if (!clicked) fail(`没找到「${tabArg}」这个 tab`)
    // 给切换后的渲染留一点时间
    await new Promise((r) => setTimeout(r, 1200))
  }

  if (wantList) {
    console.log(JSON.stringify(await page.evaluate('__KATA_DEBUG__.list()'), null, 2))
    return
  }

  if (wantAll) {
    const all = await page.evaluate('__KATA_DEBUG__.probeAll()')
    console.log(JSON.stringify(all, null, 2))
    return
  }

  if (!name) fail('用法：node scripts/dev/probe.mjs <探针名> | --all | --list')
  const result = await page.evaluate(`__KATA_DEBUG__.probe(${JSON.stringify(name)})`)
  console.log(JSON.stringify(result, null, 2))
})
