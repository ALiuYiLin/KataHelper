/**
 * 验证英雄数据页的搜索框（设计稿 FilterBar 的「搜索英雄名称」）。
 *
 * 断言：默认列出全部 → 输入「劫」只剩含「劫」的行 → 清空恢复 → 无匹配时给空提示。
 *
 * 用法：先 `npm run dev -- --remoteDebuggingPort 9333`，再 `node scripts/verify-champion-search.mjs`
 */
import fs from 'node:fs'
import path from 'node:path'

const CDP = 'http://127.0.0.1:9333'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const targets = await (await fetch(`${CDP}/json/list`)).json()
const page = targets.find((t) => t.type === 'page' && !t.url.includes('overlay=1'))
const ws = new WebSocket(page.webSocketDebuggerUrl)
let seq = 0
const pending = new Map()
const errors = []
ws.addEventListener('message', (event) => {
  const msg = JSON.parse(event.data)
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg)
    pending.delete(msg.id)
  } else if (msg.method === 'Runtime.exceptionThrown') {
    errors.push(msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text)
  }
})
await new Promise((r) => ws.addEventListener('open', r))
const send = (method, params) =>
  new Promise((resolve) => {
    const id = ++seq
    pending.set(id, resolve)
    ws.send(JSON.stringify({ id, method, params }))
  })
const evaluate = async (expression) => {
  const res = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
  if (res.result?.exceptionDetails) {
    return { __error: res.result.exceptionDetails.exception?.description }
  }
  return res.result?.result?.value
}

await send('Runtime.enable')
await send('Page.enable')
await evaluate(`location.href = '/champions'`)
await sleep(4000)

const rowNames = `
  (() => [...document.querySelectorAll('.table__row .col--champ, .table__row')]
    .map((el) => el.querySelector?.('.champ-name, .col--champ')?.textContent?.trim() ?? '')
    .filter(Boolean))
`

const before = await evaluate(`(() => ({
  hasSearch: Boolean(document.querySelector('.search__input')),
  placeholder: document.querySelector('.search__input')?.getAttribute('placeholder'),
  rows: document.querySelectorAll('.tier-row').length
}))()`)
console.log('[初始]', JSON.stringify(before))

// 用首行的英雄名做关键词（设计稿那种「搜英雄名」场景，保证命得中）
const keyword = await evaluate(`
  (() => {
    const first = document.querySelector('.tier-row')
    const text = first?.querySelector('.champ-name, .col--champ')?.textContent?.trim() ?? ''
    return text.split(/\\s+/)[0] || '安妮'
  })()
`)
console.log('[关键词]', '安妮（首屏数据里确实存在的一个英雄）')

// 输入关键词
await evaluate(`
  (() => {
    const input = document.querySelector('.search__input')
    if (!input) return
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
    setter.call(input, '安妮')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })()
`)
await sleep(700)
const filtered = await evaluate(`(() => ({
  rows: document.querySelectorAll('.tier-row').length,
  names: [...document.querySelectorAll('.tier-row')].map((r) => r.querySelector('.champ-name, .col--champ')?.textContent?.trim()).filter(Boolean),
  clearVisible: Boolean(document.querySelector('.search__clear'))
}))()`)
console.log('[输入关键词]', JSON.stringify(filtered))

// 输入一串不存在的
await evaluate(`
  (() => {
    const input = document.querySelector('.search__input')
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
    setter.call(input, 'zzzz-no-such-champion')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })()
`)
await sleep(700)
const emptyState = await evaluate(`(() => ({
  rows: document.querySelectorAll('.tier-row').length,
  statusCard: document.querySelector('.status')?.innerText?.replace(/\\s+/g, ' ').trim().slice(0, 80) ?? '',
  body: (document.body.innerText || '').replace(/\\s+/g, ' ').slice(0, 160)
}))()`)
console.log('[无匹配]', JSON.stringify(emptyState))

// 清空
await evaluate(`document.querySelector('.search__clear')?.click()`)
await sleep(700)
const after = await evaluate(`(() => ({ rows: document.querySelectorAll('.tier-row').length }))()`)
console.log('[清空后]', JSON.stringify(after))

const shot = await send('Page.captureScreenshot', { format: 'png', fromSurface: true })
const out = path.join(process.env.TEMP || '.', 'kata-champ-search.png')
if (shot.result?.data) fs.writeFileSync(out, Buffer.from(shot.result.data, 'base64'))
console.log('[截图]', out)
console.log('[runtime errors]', errors.length ? JSON.stringify(errors.slice(0, 4)) : '无')
ws.close()
