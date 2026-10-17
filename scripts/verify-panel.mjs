/**
 * 用 CDP 验证战绩页的**内联对局面板**（设计稿 i7WJ81 / d0Ve37 / z56QY8 / gSxRz / ILtsw）。
 *
 * 这是本项目唯一能「看见」UI 的验证方式：起 dev 时带上调试端口，然后让脚本点开一局、
 * 断言面板结构，并把运行时的 console.error / 未捕获异常一并收集回来。
 *
 * 用法：
 *   1. 另开一个终端：`npm run dev -- --remoteDebuggingPort 9333`
 *   2. `node scripts/verify-panel.mjs`
 *
 * 断言内容：5 个 tab 文案、TabBar 元信息、两队各自的战略点/禁用/玩家行数、
 * 以及一行玩家的 KDA / 伤害双值 / 补刀 / 经济 / 装备位 / 双招 / 双符文。
 * 注意：战绩页需要有对局数据（客户端已连接）。
 */
const CDP = 'http://127.0.0.1:9333'

async function main() {
  const targets = await (await fetch(`${CDP}/json/list`)).json()
  const page = targets.find((t) => t.type === 'page')
  if (!page) throw new Error('没有 page target')

  const ws = new WebSocket(page.webSocketDebuggerUrl)
  let seq = 0
  const pending = new Map()
  const logs = []

  ws.addEventListener('message', (event) => {
    const msg = JSON.parse(event.data)
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg)
      pending.delete(msg.id)
    } else if (msg.method === 'Runtime.exceptionThrown') {
      logs.push(`EXCEPTION ${msg.params.exceptionDetails.text} ${msg.params.exceptionDetails.exception?.description ?? ''}`)
    } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      logs.push(`console.error ${msg.params.args.map((a) => a.value ?? a.description).join(' ')}`)
    }
  })
  await new Promise((resolve) => ws.addEventListener('open', resolve))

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

  await send('Runtime.enable')
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  await sleep(1500)

  // 1) 发现战绩行的 class
  const classNames = await evaluate(`
    (() => {
      const out = new Set()
      for (const el of document.querySelectorAll('[class]')) {
        const c = el.getAttribute('class') || ''
        if (/match|row/i.test(c)) out.add(c.split(' ')[0])
      }
      return [...out].slice(0, 40)
    })()
  `)
  console.log('[discover] 疑似行的 class:', JSON.stringify(classNames))

  // 2) 点开第一行（已经展开就不要再点，否则会收起）
  const clicked = await evaluate(`
    (() => {
      if (document.querySelector('.detail')) return 'already-open'
      const el = document.querySelector('.mrow')
      if (!el) return 'no-row'
      el.click()
      return el.className
    })()
  `)
  console.log('[click]', clicked)
  await sleep(2500)

  // 3) 断言
  const report = await evaluate(`
    (() => {
      const panel = document.querySelector('.detail')
      if (!panel) return { ok: false, reason: '没有 .detail 面板' }
      const tabs = [...panel.querySelectorAll('.detail__bar .segmented__item')].map((e) => e.textContent.trim())
      const teams = [...panel.querySelectorAll('.team')]
      return {
        ok: true,
        tabs,
        tabCount: tabs.length,
        meta: panel.querySelector('.detail__meta')?.textContent?.trim() ?? '',
        activeTab: panel.querySelector('.segmented__item--active')?.textContent?.trim() ?? '',
        teams: teams.map((t) => ({
          head: t.querySelector('.team__head')?.innerText?.replace(/\\s+/g, ' ').trim() ?? '',
          objectives: t.querySelectorAll('.obj').length,
          first: t.querySelector('.objectives__first')?.textContent?.trim() ?? '',
          bans: t.querySelectorAll('.ban').length,
          players: t.querySelectorAll('.player').length,
          sample: (() => {
            const p = t.querySelector('.player')
            if (!p) return null
            return {
              name: p.querySelector('.names__name')?.textContent?.trim(),
              rank: p.querySelector('.names__rank')?.textContent?.trim(),
              kda: p.querySelector('.kda-row')?.innerText?.replace(/\\s+/g, ' ').trim(),
              sub: p.querySelector('.kda-sub')?.textContent?.trim(),
              dmg: [...p.querySelectorAll('.dmg__num')].map((e) => e.textContent.trim()),
              cs: p.querySelector('.cell--cs')?.innerText?.replace(/\\s+/g, ' ').trim(),
              gold: p.querySelector('.cell--gold')?.innerText?.replace(/\\s+/g, ' ').trim(),
              items: p.querySelectorAll('.item img').length,
              avatar: Boolean(p.querySelector('.avatar img')),
              level: p.querySelector('.avatar__lv')?.textContent?.trim(),
              spells: p.querySelectorAll('.cfg__spell img').length,
              runes: p.querySelectorAll('.cfg__rune img').length
            }
          })()
        }))
      }
    })()
  `)
  console.log('[report]', JSON.stringify(report, null, 2))

  // 4) 切到「事件」和「时间线」tab，看有没有渲染
  for (const label of ['事件', '时间线']) {
    const switched = await evaluate(`
      (() => {
        const btn = [...document.querySelectorAll('.detail__bar .segmented__item')]
          .find((e) => e.textContent.trim() === '${label}')
        if (!btn) return 'no-tab'
        btn.click()
        return 'ok'
      })()
    `)
    await sleep(1200)
    const body = await evaluate(`
      (() => {
        const pane = document.querySelector('.detail .pane')
        if (!pane) return { found: false }
        return { found: true, text: (pane.innerText || '').replace(/\\s+/g, ' ').slice(0, 160), nodes: pane.querySelectorAll('*').length }
      })()
    `)
    console.log(`[tab:${label}]`, switched, JSON.stringify(body))
  }

  // 5) 构建 tab：SGP 按需加载 → 玩家切换 / 技能格 / 购买时间
  await evaluate(`
    (() => {
      const btn = [...document.querySelectorAll('.detail__bar .segmented__item')]
        .find((e) => e.textContent.trim() === '构建')
      if (btn) btn.click()
    })()
  `)
  await sleep(3500) // DETAILS 单局 0.8~1.2 MB
  const builds = await evaluate(`
    (() => {
      const pane = document.querySelector('.detail .pane')
      if (!pane) return { found: false }
      const cells = [...pane.querySelectorAll('.skill__cell')]
      const steps = [...pane.querySelectorAll('.buy__step')]
      return {
        found: true,
        pickers: pane.querySelectorAll('.picker__item').length,
        activePicker: pane.querySelector('.picker__item--active .picker__name')?.textContent?.trim() ?? '',
        current: pane.querySelector('.picker__current')?.textContent?.replace(/\\s+/g, ' ').trim() ?? '',
        skillHead: [...pane.querySelectorAll('.section__head')].map((e) => e.innerText.replace(/\\s+/g, ' ').trim()),
        skillCells: cells.length,
        skillKeys: cells.slice(0, 8).map((e) => e.querySelector('.skill__key')?.textContent?.trim()),
        skillEmpty: pane.querySelector('.section__empty')?.innerText?.replace(/\\s+/g, ' ').trim() ?? '',
        buySteps: steps.length,
        buyNames: steps.map((e) => e.querySelector('.buy__icon')?.getAttribute('title')),
        buyTimes: steps.map((e) => e.querySelector('.buy__time')?.textContent?.trim())
      }
    })()
  `)
  console.log('[tab:构建]', JSON.stringify(builds, null, 2))

  // 6) 切一个玩家，确认加点/出装跟着变
  const switchedPlayer = await evaluate(`
    (() => {
      const items = [...document.querySelectorAll('.detail .picker__item')]
      if (items.length < 2) return 'no-picker'
      items[1].click()
      return items[1].querySelector('.picker__name')?.textContent?.trim() ?? 'ok'
    })()
  `)
  await sleep(800)
  const afterSwitch = await evaluate(`
    (() => {
      const pane = document.querySelector('.detail .pane')
      if (!pane) return null
      return {
        current: pane.querySelector('.picker__current')?.textContent?.replace(/\\s+/g, ' ').trim() ?? '',
        skillCells: pane.querySelectorAll('.skill__cell').length,
        buyTimes: [...pane.querySelectorAll('.buy__time')].map((e) => e.textContent.trim())
      }
    })()
  `)
  console.log('[切换玩家]', switchedPlayer, JSON.stringify(afterSwitch))

  console.log('[runtime errors]', logs.length ? JSON.stringify(logs.slice(0, 8), null, 2) : '无')
  ws.close()
}

main().catch((error) => {
  console.error('失败:', error)
  process.exit(1)
})
