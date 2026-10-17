/**
 * 验证「应用这套符文」真的写入了客户端 —— 已包含**备份与还原**，可以重复跑。
 *
 * 为什么这个能验：符文页是 LCU 的 `/lol-perks/v1/pages`，**不需要在对局里**。
 * 流程：
 *   1. 备份客户端里现有的「卡特助手…」符文页（没有就记下来）
 *   2. 通过 CDP 打开小窗，点「应用这套符文」
 *   3. 从 LCU 读回符文页，断言：名字带当前英雄、主/副系非空、9 个符文
 *   4. 还原成备份内容（原本没有就删掉刚建的那页）
 *
 * 用法：先 `npm run dev -- --remoteDebuggingPort 9333`，再
 *   node scripts/verify-rune-apply.mjs
 */
import { execFileSync } from 'node:child_process'
import path from 'node:path'

const CDP = 'http://127.0.0.1:9333'
const ROOT = path.resolve(import.meta.dirname, '..')
const ELECTRON = path.join(ROOT, 'node_modules/electron/dist/electron.exe')
const PROBE = path.join(ROOT, 'scripts/probe-lcu-endpoints.cjs')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** 用探测器调一次 LCU（它自带凭证发现），返回解析后的 data */
function lcu(method, target, body) {
  const args = [PROBE, '--call', method, target]
  if (body !== undefined) args.push(JSON.stringify(body))
  const output = execFileSync(ELECTRON, args, { encoding: 'utf8', cwd: ROOT })
  const start = output.indexOf('{')
  const parsed = JSON.parse(output.slice(start))
  return { status: parsed.status, data: parsed.data }
}

function pages() {
  const { data } = lcu('GET', '/lol-perks/v1/pages')
  return Array.isArray(data) ? data : []
}

function ourPage(list) {
  return list.find((page) => String(page?.name ?? '').startsWith('卡特助手'))
}

const results = []
function check(name, pass, detail) {
  results.push({ name, pass, detail })
  console.log(`${pass ? '✓' : '✗'} ${name}${detail ? ' — ' + detail : ''}`)
}

/* ---------------------------------------------------------------- 1. 备份 */
const before = pages()
const backup = ourPage(before)
console.log(
  `[备份] ${backup ? `已有「${backup.name}」(id ${backup.id})` : '客户端里没有「卡特助手」页'}；符文页总数 ${before.length}`
)

/* ------------------------------------------------------- 2. 打开小窗并应用 */
const targets = await (await fetch(`${CDP}/json/list`)).json()
const main = targets.find((t) => t.type === 'page' && !t.url.includes('overlay=1'))
const mainWs = new WebSocket(main.webSocketDebuggerUrl)
let seq = 0
const pending = new Map()
await new Promise((resolve) => mainWs.addEventListener('open', resolve))
mainWs.addEventListener('message', (event) => {
  const msg = JSON.parse(event.data)
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg)
    pending.delete(msg.id)
  }
})
const call = (method, params) =>
  new Promise((resolve) => {
    const id = ++seq
    pending.set(id, resolve)
    mainWs.send(JSON.stringify({ id, method, params }))
  })
await call('Runtime.enable')
await call('Runtime.evaluate', { expression: 'window.api.overlayToggle()', awaitPromise: true })
mainWs.close()
await sleep(2500)

const list = await (await fetch(`${CDP}/json/list`)).json()
const overlay = list.find((t) => t.url.includes('overlay=1'))
if (!overlay) {
  console.error('打不开小窗，无法验证')
  process.exit(1)
}
const overlayWs = new WebSocket(overlay.webSocketDebuggerUrl)
const pending2 = new Map()
let seq2 = 0
const errors = []
await new Promise((resolve) => overlayWs.addEventListener('open', resolve))
overlayWs.addEventListener('message', (event) => {
  const msg = JSON.parse(event.data)
  if (msg.id && pending2.has(msg.id)) {
    pending2.get(msg.id)(msg)
    pending2.delete(msg.id)
  } else if (msg.method === 'Runtime.exceptionThrown') {
    errors.push(msg.params.exceptionDetails.exception?.description)
  }
})
const send2 = (method, params) =>
  new Promise((resolve) => {
    const id = ++seq2
    pending2.set(id, resolve)
    overlayWs.send(JSON.stringify({ id, method, params }))
  })
const evaluate = async (expression) => {
  const res = await send2('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
  return res.result?.result?.value
}
await send2('Runtime.enable')
await send2('Page.enable')
await send2('Page.reload', { ignoreCache: false })
await sleep(4500)

const champion = await evaluate(`document.querySelector('.titlebar__name')?.textContent?.trim() ?? ''`)
const options = await evaluate(`document.querySelectorAll('.list > *').length`)
console.log(`[小窗] 英雄「${champion}」，符文方案 ${options} 套`)
check('小窗拿到符文方案（不是空状态）', Number(options) > 0, `方案数 ${options}`)

const clicked = await evaluate(`(() => {
  const button = document.querySelector('.footer__apply')
  if (!button) return 'no-button'
  if (button.disabled) return 'disabled'
  button.click()
  return 'clicked'
})()`)
await sleep(3500)
const footer = await evaluate(`document.querySelector('.footer')?.innerText?.replace(/\\s+/g, ' ').trim() ?? ''`)
console.log(`[点击应用] ${clicked} → ${footer}`)
check('点击后没有克隆/IPC 报错', !/could not be cloned/i.test(footer), footer.slice(0, 60))

/* ------------------------------------------------------ 3. 读回并断言 */
const after = pages()
const written = ourPage(after)
check('客户端里存在「卡特助手」符文页', Boolean(written), written?.name ?? '（无）')
if (written) {
  check('符文页名字带当前英雄', String(written.name).includes(champion), written.name)
  check('主/副系都有值', Boolean(written.primaryStyleId && written.subStyleId), `${written.primaryStyleId} / ${written.subStyleId}`)
  check('9 个符文齐全', Array.isArray(written.selectedPerkIds) && written.selectedPerkIds.length === 9, (written.selectedPerkIds ?? []).join(','))
  check('有基石符文', Boolean(written.pageKeystone?.name), written.pageKeystone?.name ?? '（无）')
}

/* ------------------------------------------------------------ 4. 还原 */
if (backup) {
  lcu('PUT', `/lol-perks/v1/pages/${backup.id}`, {
    name: backup.name,
    primaryStyleId: backup.primaryStyleId,
    subStyleId: backup.subStyleId,
    selectedPerkIds: backup.selectedPerkIds
  })
  const restored = ourPage(pages())
  check(
    '已还原成原符文页',
    restored?.name === backup.name &&
      JSON.stringify(restored?.selectedPerkIds) === JSON.stringify(backup.selectedPerkIds),
    restored?.name ?? '（无）'
  )
} else if (written) {
  lcu('DELETE', `/lol-perks/v1/pages/${written.id}`)
  check('已删除本次新建的符文页', !ourPage(pages()))
}

check('无运行时错误', errors.length === 0, errors[0] ?? '')
const failed = results.filter((item) => !item.pass)
console.log(`\n${results.length - failed.length}/${results.length} 项通过`)
overlayWs.close()
process.exit(failed.length ? 2 : 0)
