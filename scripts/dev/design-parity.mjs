/**
 * 设计对差器：`.pen` 帧规格 ↔ 真实渲染（探针）逐项比对。
 *
 * 为什么需要它：这一轮改概览颜色时，我手工从 dump 里抄设计值、再手工量 DOM，
 * 21 项里第一遍漏了 5 项 —— 人工拷贝必然漏。这里把「设计值」直接从 `.pen` 节点读出来，
 * 「实测值」直接从 `window.__KATA_DEBUG__` 的探针读出来，差异表一条命令出结果。
 *
 * 用法：
 *   node scripts/design-parity.mjs overview --open-match     # 展开一局后对差概览
 *   node scripts/design-parity.mjs details --open-match --tab=详尽
 *   node scripts/design-parity.mjs overview --json           # 机器可读
 *   node scripts/design-parity.mjs overview --update         # 把当前实测存成基线
 *   node scripts/design-parity.mjs --all --open-match        # 5 个 tab 全跑
 *
 * 判定：
 *   ✅ 一致        数值差 ≤ 容差，颜色完全相同
 *   ⚠️ 接近        数值差在 2 倍容差内
 *   ❌ 不一致      超出容差 / 颜色不同
 *   ❓ 缺设计      设计稿里找不到对应节点（说明规格表要补，不是“通过”）
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { withPage } from './cdp.mjs'
import { withBrowser, openMatchDetail } from './pw.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(HERE, '../..')
const PEN = path.join(ROOT, 'DESIGN/kata-helper.pen')
const BASELINES = path.join(HERE, 'baselines')

/* ---------------- .pen 读取 ---------------- */

const doc = JSON.parse(fs.readFileSync(PEN, 'utf8'))
const nodeIndex = new Map()
const byName = new Map()
const walk = (node) => {
  nodeIndex.set(node.id, node)
  if (node.name) {
    if (!byName.has(node.name)) byName.set(node.name, [])
    byName.get(node.name).push(node)
  }
  for (const child of node.children ?? []) walk(child)
}
for (const child of doc.children ?? []) walk(child)

/** 设计稿里的 $token 要按暗色主题解析（颜色 / 字号 / 圆角都用它，与 pen-dump.cjs 同口径） */
function resolveToken(value) {
  if (value === undefined || value === null) return value
  if (typeof value === 'number') return value
  const DOLLAR = String.fromCharCode(36)
  if (typeof value !== 'string' || !value.startsWith(DOLLAR)) return value
  const def = doc.variables?.[value.slice(1)]
  if (!def) return value
  if (def.type === 'string') return def.value
  const list = Array.isArray(def.value) ? def.value : [def.value]
  const dark = list.find((v) => v && v.theme && v.theme.mode === 'dark')
  if (dark) return dark.value
  // 数值型变量（字号 / 圆角）可能是 number，也可能是 { value: number }
  const withValue = list.find((v) => v && typeof v.value !== 'undefined')
  if (withValue) return withValue.value
  const bare = list.find((v) => typeof v === 'number')
  if (typeof bare === 'number') return bare
  return typeof def.value !== 'undefined' ? def.value : value
}

function fillToColor(fill) {
  if (!fill) return null
  if (typeof fill === 'string') return String(resolveToken(fill))
  if (fill.type === 'gradient') {
    return `gradient(${(fill.colors ?? []).map((c) => resolveToken(c.color)).join(' → ')})`
  }
  if (fill.type === 'image') return `image(${fill.url})`
  return null
}

/** 广度遍历找所有同名节点（顺序即文档顺序，便于 pick 定位） */
function collectByName(root, name) {
  const out = []
  const queue = [root]
  while (queue.length) {
    const node = queue.shift()
    if (node.name === name) out.push(node)
    for (const child of node.children ?? []) queue.push(child)
  }
  return out
}

/**
 * 在指定帧里找设计节点。
 *
 * 同一帧里同名节点很多（`Bar` 有 TeamHead 的竖条、DmgCell 的血条…；`V` 有伤害值、
 * 补刀值、经济值），所以支持两个限定：
 *   - `parent`：只在这个祖先节点下面找
 *   - `pick`：同名的第几个（默认 0，即文档顺序第一个）
 */
/**
 * 收集候选设计节点（不直接取第一个）。
 *
 * 同一帧里同名节点不止一个，而且**先出现的那一个不一定有我们想要的属性**
 * （实测 gSxRz 里有两个 `Head`，第一个有 height，第二个没有）。
 * 所以这里返回全部候选，由 designValue 挑「第一个带该属性的」。
 */
function designCandidates(frameId, spec) {
  const frame = nodeIndex.get(frameId)
  if (!frame) return []
  const name = typeof spec === 'string' ? spec : spec.node
  const parentName = typeof spec === 'string' ? null : spec.parent
  const content = typeof spec === 'string' ? null : spec.content
  const pick = (typeof spec === 'string' ? 0 : spec.pick) ?? 0
  /** 同名节点可能有多个（gSxRz 里有两个 Head），可用 content 按文案精确锁定 */
  const filterContent = (list) =>
    content ? list.filter((node) => String(node.content ?? '').includes(content)) : list
  if (parentName) {
    for (const parent of collectByName(frame, parentName)) {
      const hits = filterContent(collectByName(parent, name))
      if (hits.length > pick) return hits
    }
    return []
  }
  return filterContent(collectByName(frame, name))
}

function designNode(frameId, spec) {
  return designCandidates(frameId, spec)[0] ?? null
}

/** 读设计节点的某个属性（同名节点里挑第一个带该属性的） */
function designValue(frameId, spec, prop) {
  const candidates = designCandidates(frameId, spec)
  if (!candidates.length) return { missing: true }
  const read = (node) => {
    if (prop === 'fill' || prop === 'background-color') return fillToColor(node.fill)
    if (prop === 'width') return node.width
    if (prop === 'height') return node.height
    // 文本节点的颜色就是它的 fill
    if (prop === 'color') return fillToColor(node.fill)
    if (prop === 'font-size') {
      const raw = node.fontSize
      if (raw === undefined || raw === null) return undefined
      return Number(String(resolveToken(raw)).replace('px', ''))
    }
    if (prop === 'corner-radius') {
      const raw = node.cornerRadius
      if (raw === undefined || raw === null) return undefined
      return Number(String(resolveToken(raw)).replace('px', ''))
    }
    return node[prop] ?? undefined
  }
  const pick = (typeof spec === 'string' ? 0 : spec.pick) ?? 0
  const ordered = pick > 0 ? candidates.slice(pick) : candidates
  for (const node of ordered) {
    const value = read(node)
    if (value !== undefined && value !== null) return { value }
  }
  return { value: null }
}

/* ---------------- 颜色工具 ---------------- */

const NAMED = { white: '#ffffff', black: '#000000', transparent: 'rgba(0,0,0,0)' }

function normalizeColor(raw) {
  if (raw === null || raw === undefined) return null
  let text = String(raw).trim().toLowerCase()
  if (NAMED[text]) text = NAMED[text]
  const rgba = /^rgba?\(([^)]+)\)$/.exec(text)
  if (rgba) {
    const parts = rgba[1].split(',').map((p) => Number(p.trim()))
    const [r, g, b] = parts
    const a = parts.length > 3 ? parts[3] : 1
    if (a === 0) return 'transparent'
    return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`
  }
  // #RRGGBBAA → #RRGGBB（alpha 单独不参与比较，设计稿基本不透明）
  const hex8 = /^#([0-9a-f]{6})([0-9a-f]{2})$/.exec(text)
  if (hex8) return `#${hex8[1]}`
  const hex3 = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(text)
  if (hex3) return `#${hex3[1]}${hex3[1]}${hex3[2]}${hex3[2]}${hex3[3]}${hex3[3]}`
  return text
}

/* ---------------- 规格表：探针字段 ↔ 设计节点 ---------------- */

const FRAMES = {
  overview: 'i7WJ81',
  builds: 'd0Ve37',
  events: 'z56QY8',
  timeline: 'gSxRz',
  details: 'ILtsw'
}

/**
 * 每行：{ path: 探针里的字段（点路径）, node: 设计节点名, prop: 设计属性, tol: 数值容差 }
 * 只列「设计稿明确写死」的项；动态内容（人数、文本）不在对差范围。
 */
const SPECS = {
  overview: [
    { path: 'tabBar.height', node: 'TabBar', prop: 'height', tol: 1 },
    { path: 'teamHead.height', node: 'TeamHead', prop: 'height', tol: 1 },
    { path: 'teamBar.width', node: 'Bar', parent: 'TeamHead', prop: 'width', tol: 1 },
    { path: 'teamBar.height', node: 'Bar', parent: 'TeamHead', prop: 'height', tol: 1 },
    {
      path: 'teamResult.background-color',
      skip: true,
      note: '胜负 pill 的底色=队伍色，两个队伍都有；探针取第一支队伍，与设计稿的蓝方不对应'
    },
    { path: 'teamResult.color', node: 'T', parent: 'Result', prop: 'fill', color: true },
    { path: 'teamName.color', node: 'TeamName', prop: 'fill', color: true },
    { path: 'teamKda.color', node: 'Kda', prop: 'fill', color: true },
    { path: 'teamGold.color', node: 'Gold', prop: 'fill', color: true },
    { path: 'banLabel.color', node: 'BanLabel', prop: 'fill', color: true },
    { path: 'objLabel.color', skip: true, note: '设计稿 Objectives 里标签节点的 name 不是 T，待补' },
    { path: 'playerRow.height', node: 'PlayerRow', prop: 'height', tol: 1 },
    { path: 'avatar.width', node: 'Av', prop: 'width', tol: 1 },
    { path: 'avatar.height', node: 'Av', prop: 'height', tol: 1 },
    { path: 'playerName.color', node: 'Name', parent: 'Identity', prop: 'fill', color: true },
    { path: 'kdaKill.color', node: 'K', prop: 'fill', color: true },
    { path: 'kdaDeath.color', node: 'D', prop: 'fill', color: true },
    { path: 'kdaAssist.color', node: 'A', prop: 'fill', color: true },
    { path: 'kdaSub.color', node: 'KdaV', prop: 'fill', color: true },
    { path: 'dmgDealt.color', node: 'V', parent: 'DmgCell', prop: 'fill', color: true },
    { path: 'dmgTaken.color', node: 'V', parent: 'DmgCell', pick: 1, prop: 'fill', color: true },
    { path: 'goldValue.color', node: 'V', parent: 'GoldCell', prop: 'fill', color: true },
    { path: 'csValue.color', node: 'V', parent: 'CsCell', prop: 'fill', color: true }
  ],
  events: [
    { path: 'anchor.height', node: 'Anchor', prop: 'height', tol: 1 },
    { path: 'row.height', node: 'Event', prop: 'height', tol: 1 },
    { path: 'rail.width', node: 'Rail', prop: 'width', tol: 1 },
    { path: 'dot.width', node: 'Dot', parent: 'Event', prop: 'width', tol: 1 },
    { path: 'time.width', node: 'Time', prop: 'width', tol: 1 }
  ],
  builds: [
    { path: 'skillSquare.width', node: 'Sq', prop: 'width', tol: 1 },
    { path: 'skillSquare.height', node: 'Sq', prop: 'height', tol: 1 },
    { path: 'keyBadge.width', node: 'Key', prop: 'width', tol: 1 },
    { path: 'keyBadge.height', node: 'Key', prop: 'height', tol: 1 }
  ],
  timeline: [
    { path: 'side.width', node: 'Side', prop: 'width', tol: 1 },
    { path: 'sideRadius', node: 'Side', prop: 'corner-radius', tol: 1 },
    { path: 'chartHead.height', node: 'Head', prop: 'height', tol: 1 },
    { path: 'chartTitleSize', node: 'Title', parent: 'Head', content: '金币曲线', prop: 'font-size', tol: 1 },
    { path: 'legendDot.width', node: 'D', parent: 'Lg', prop: 'width', tol: 1 },
    { path: 'plot.height', node: 'Plot', prop: 'height', tol: 1 },
    { path: 'sideRowBox.height', node: 'Row', parent: 'Side', prop: 'height', tol: 1 }
  ],
  details: [
    { path: 'head.height', node: 'TableHead', prop: 'height', tol: 1 },
    { path: 'groupHead.height', node: 'GroupHead', prop: 'height', tol: 1 },
    { path: 'row.height', node: 'R', prop: 'height', tol: 1 },
    { path: 'groupDot.width', node: 'Dot', parent: 'GroupHead', prop: 'width', tol: 1 }
  ]
}

/* ---------------- 比较 ---------------- */

function readPath(object, dotted) {
  return dotted.split('.').reduce((acc, key) => (acc == null ? acc : acc[key]), object)
}

function compare(check, actual) {
  if (check.skip) return { status: 'skip', design: null, actual, note: check.note }
  const frame = FRAMES[currentProbe]
  const design = designValue(frame, check, check.prop)
  if (design.missing) return { status: 'missing-design', design: null, actual }
  if (design.value === null || design.value === undefined) {
    return { status: 'no-design-value', design: null, actual }
  }
  if (actual === null || actual === undefined) return { status: 'missing-actual', design: design.value, actual: null }

  if (check.color) {
    const a = normalizeColor(design.value)
    const b = normalizeColor(actual)
    return { status: a === b ? 'ok' : 'diff', design: a, actual: b }
  }
  const tol = check.tol ?? 1
  const toNumber = (v) => Number(String(v).replace('px', '').trim())
  const delta = Math.abs(toNumber(design.value) - toNumber(actual))
  if (!Number.isFinite(delta)) return { status: 'diff', design: design.value, actual }
  const status = delta <= tol ? 'ok' : delta <= tol * 2 ? 'close' : 'diff'
  return { status, design: design.value, actual, delta: Math.round(delta * 10) / 10 }
}

const ICONS = { ok: '✅', close: '⚠️', diff: '❌', 'missing-design': '❓', 'missing-actual': '➖', 'no-design-value': '❓', skip: '⏭️' }

function printTable(rows) {
  const head = ['状态', '项', '设计', '实测', '差']
  const widths = [4, 26, 12, 22, 6]
  const pad = (text, width) => {
    const text2 = String(text ?? '')
    const visual = [...text2].reduce((n, ch) => n + (ch.charCodeAt(0) > 0x2e80 ? 2 : 1), 0)
    return text2 + ' '.repeat(Math.max(0, width - visual))
  }
  console.log(head.map((h, i) => pad(h, widths[i])).join(' '))
  console.log(widths.map((w) => '─'.repeat(w)).join(' '))
  for (const row of rows) {
    console.log(
      [
        pad(ICONS[row.status] ?? row.status, widths[0]),
        pad(row.path, widths[1]),
        pad(row.design ?? '—', widths[2]),
        pad(row.actual ?? '—', widths[3]),
        pad(row.delta ?? '', widths[4])
      ].join(' ')
    )
  }
}

/* ---------------- 主流程 ---------------- */

const args = process.argv.slice(2)
const json = args.includes('--json')
const update = args.includes('--update')
const all = args.includes('--all')
const openMatch = args.includes('--open-match')
const tabArg = args.find((a) => a.startsWith('--tab='))?.slice('--tab='.length)
const probeArg = args.find((a) => !a.startsWith('--'))

let currentProbe = probeArg ?? 'overview'
const probes = all ? Object.keys(SPECS) : [currentProbe]
const TAB_LABEL = { overview: '概览', builds: '构建', events: '事件', timeline: '时间线', details: '详尽' }

/**
 * 默认用 **Playwright** 驱动页面：它自己起浏览器、自己关，不用记 PID，
 * 也不会碰到使用者自己的浏览器窗口。加 `--cdp` 则改为连已开着的浏览器（9333/9334）。
 */
const useCdp = args.includes('--cdp')
const runOnPage = useCdp
  ? (fn) => withPage('localhost:5173', fn)
  : (fn) => withBrowser(async (page) => { await openMatchDetail(page); return await fn(page) })

await runOnPage(async (page) => {
  if (!(await page.evaluate('Boolean(window.__KATA_DEBUG__)'))) {
    throw new Error('页面没有 window.__KATA_DEBUG__（dev 启动 + 刷新过页面？）')
  }

  if (openMatch) {
    // 不在战绩页就先跳过去（上一个脚本可能停在 /debug 之类的路由）
    const onRecord = await page.evaluate("Boolean(document.querySelector('.row-wrap'))")
    if (!onRecord) {
      await page.evaluate("location.href = '/record'")
      await new Promise((r) => setTimeout(r, 4000))
    }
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
    if (!opened) throw new Error('没找到带真实数据的对局行')
    await new Promise((r) => setTimeout(r, 4500))
  }

  const summary = { ok: 0, close: 0, diff: 0, missing: 0, skip: 0 }
  for (const probe of probes) {
    currentProbe = probe
    const label = tabArg ?? TAB_LABEL[probe]
    if (label) {
      await page.evaluate(`(() => {
        const hit = [...document.querySelectorAll('.detail .segmented__item')].find((el) => el.textContent.trim() === ${JSON.stringify(label)})
        if (hit) hit.click()
        return Boolean(hit)
      })()`)
      await new Promise((r) => setTimeout(r, 1500))
    }

    const snapshot = await page.evaluate(`__KATA_DEBUG__.probe(${JSON.stringify(probe)})`)
    const rows = (SPECS[probe] ?? []).map((check) => ({ path: check.path, ...compare(check, readPath(snapshot, check.path)) }))

    if (update) {
      fs.mkdirSync(BASELINES, { recursive: true })
      fs.writeFileSync(path.join(BASELINES, `${probe}.json`), JSON.stringify(snapshot, null, 2) + '\n')
      console.log(`[基线已更新] scripts/dev/baselines/${probe}.json`)
      continue
    }

    if (json) {
      console.log(JSON.stringify({ probe, rows }, null, 2))
    } else {
      console.log(`\n=== ${probe}（设计稿帧 ${FRAMES[probe]}）===`)
      printTable(rows)
    }

    for (const row of rows) {
      if (row.status === 'skip') summary.skip = (summary.skip ?? 0) + 1
      else if (row.status === 'ok') summary.ok++
      else if (row.status === 'close') summary.close++
      else if (row.status === 'diff') summary.diff++
      else summary.missing++
    }
  }

  if (!update && !json) {
    console.log(
      `\n合计：✅ ${summary.ok} · ⚠️ ${summary.close} · ❌ ${summary.diff} · ❓ ${summary.missing} · ⏭️ ${summary.skip}`
    )
    if (summary.diff > 0) {
      console.log('提示：❓ 表示设计稿里找不到该节点名，需要补规格表（不是通过）。')
      process.exitCode = 2
    }
  }
})
