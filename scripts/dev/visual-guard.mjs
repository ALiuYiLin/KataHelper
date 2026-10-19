/**
 * 视觉守卫：重构前后「页面长得一样」的机器判据。
 *
 * 为什么还要这个东西：`design-parity.mjs` 只比 **5 个 tab 的规格项**（行高、间距、颜色…），
 * 覆盖不到 rank / champions / automation / settings / game / overlay 这些页面，
 * 也覆盖不到「工具类重写把某个 flex 挤歪」这类整体退化。这里做两层：
 *
 * 1. **DOM 快照**：遍历 `#app` 下所有可见元素，存 `rect + 尺寸/间距/颜色/圆角/字号/阴影`
 *    → 重写 CSS 后必须逐元素对齐（容差 0.5px，颜色必须是同一个 rgb 字符串）。
 * 2. **像素快照**：整页 PNG，重写后用 canvas 在浏览器里做像素差，出百分比和差异图。
 *
 * 确定性手段（不然 LCU 数据一动，像素差全是噪声）：
 * - `page.clock.setFixedTime()` 冻住 `Date.now()`（「更新于 x 分钟前」不会跳），但定时器照跑；
 * - 注入 CSS 关掉 transition / animation / caret；
 * - 固定 `deviceScaleFactor: 1`、`colorScheme`、视口 1440×900（与设计稿同宽）。
 * - 建议 dev 用 `KATA_MOCK=1` 回放 fixtures（数据也确定）。
 *
 * 用法：
 *   node scripts/dev/visual-guard.mjs capture            # 存基线（默认 %TEMP%/kata-visual）
 *   node scripts/dev/visual-guard.mjs capture --out=_x   # 换目录
 *   node scripts/dev/visual-guard.mjs check              # 与基线比，0 差异 → exit 0
 *   node scripts/dev/visual-guard.mjs capture --routes=record,rank --themes=dark
 *
 * 退出码：0 = 全一致；1 = 有差异（看输出里的明细与差异图路径）。
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { withBrowser } from './pw.mjs'

/** 冻住的时间：只用它让相对时间文案稳定，不是业务断言 */
const FIXED_TIME = new Date('2026-10-19T22:17:00+08:00')
/** 与 pw.mjs 同源（那边没给 context 设 baseURL，所以这里自己拼绝对地址） */
const BASE = process.env.KATA_BASE_URL || 'http://localhost:5173'
/** 几何容差（px）：0.5 以下属于子像素取整，不算回归 */
const RECT_TOLERANCE = 0.5
/** 像素差阈值：单通道 delta 之和超过它才算「这个像素变了」（压掉抗锯齿噪声） */
const PIXEL_DELTA = 12

const ROUTES = [
  { name: 'record', path: '/record', ready: '.page' },
  // 战绩页工具栏的三个浮层：队列下拉 / 每页下拉 / 筛选面板。
  // 浮层默认是关着的，主用例永远看不到它们的配色与阴影（accent-soft 选中项、0 10 30 的投影），
  // 所以单独采。触发按钮按文案找：队列是「全部队列」、每页是「20 / 页」、筛选是「筛选」。
  {
    name: 'record-queue',
    path: '/record',
    ready: '.page',
    openDialog: '全部队列',
    dialogReady: '.hd-menu',
    themes: ['dark', 'blade']
  },
  {
    name: 'record-size',
    path: '/record',
    ready: '.page',
    openDialog: '20 / 页',
    dialogReady: '.hd-menu',
    themes: ['dark', 'blade']
  },
  {
    name: 'record-filter',
    path: '/record',
    ready: '.page',
    openDialog: '筛选',
    dialogReady: '.filter-panel',
    themes: ['dark', 'blade']
  },
  { name: 'match-overview', path: '/record', ready: '.row-wrap', openMatch: true },
  // 详情页四个非默认 tab：默认用例只截「概览」，事件流 / 图表 / 出装 / 详尽表从来没被门禁看过。
  // 点 tab 就是点 button，复用 openDialog 的「按文案点 + 等选择器」。
  {
    name: 'match-events',
    path: '/record',
    ready: '.row-wrap',
    openMatch: true,
    openDialog: '事件',
    dialogReady: '.events',
    themes: ['dark', 'blade']
  },
  {
    name: 'match-timeline',
    path: '/record',
    ready: '.row-wrap',
    openMatch: true,
    openDialog: '时间线',
    dialogReady: '.timeline',
    themes: ['dark', 'blade']
  },
  {
    name: 'match-builds',
    path: '/record',
    ready: '.row-wrap',
    openMatch: true,
    openDialog: '构建',
    dialogReady: '.builds',
    themes: ['dark', 'blade']
  },
  {
    name: 'match-details',
    path: '/record',
    ready: '.row-wrap',
    openMatch: true,
    openDialog: '详尽',
    dialogReady: '.details',
    themes: ['dark', 'blade']
  },
  { name: 'rank', path: '/rank', ready: '.page' },
  { name: 'champions', path: '/champions', ready: '.page' },
  { name: 'automation', path: '/automation', ready: '.page' },
  { name: 'settings', path: '/settings', ready: '.page' },
  // 弹窗是独立一层：设置页的「保存当前」会打开 SaveSnapshotDialog（Modal → 以后换 Dialog），
  // 输入框 / 勾选框 / 按钮全在里面，不单独采一张就永远测不到。
  {
    name: 'settings-dialog',
    path: '/settings',
    ready: '.page',
    openDialog: '保存当前',
    dialogReady: '.modal__card, [data-slot="dialog-content"]'
  },
  // 快照功能另外三个弹窗：导入 / 应用确认 / 详情（详情里有差异表）。
  // 都只跑 dark + blade，理由见 `wanted()`。
  {
    name: 'settings-import',
    path: '/settings',
    ready: '.page',
    openDialog: '导入',
    dialogReady: '.modal__card, [data-slot="dialog-content"]',
    themes: ['dark', 'blade']
  },
  {
    name: 'settings-apply',
    path: '/settings',
    ready: '.page',
    openDialog: '应用',
    dialogReady: '.modal__card, [data-slot="dialog-content"]',
    themes: ['dark', 'blade']
  },
  {
    name: 'settings-detail',
    path: '/settings',
    ready: '.page',
    openDialog: '详情',
    dialogReady: '[data-slot="dialog-content"]',
    // 比对表是异步算出来的：等「正在比对当前设置…」消失，否则会截到加载态（差 44px）
    waitGone: '.dialog__empty',
    themes: ['dark', 'blade']
  },
  // 导出菜单要「详情弹窗里再点导出」两步，用 thenClick 表达
  {
    name: 'settings-export',
    path: '/settings',
    ready: '.page',
    openDialog: '详情',
    dialogReady: '[data-slot="dialog-content"]',
    waitGone: '.dialog__empty',
    thenClick: '导出',
    // 只跑 blade：dark 下头像偶发走 img/占位两条分支（加载竞态），会让基线抖动
    themes: ['blade']
  },
  { name: 'game', path: '/game', ready: '.page' },
  { name: 'debug', path: '/debug', ready: '.debug' }
]

const DEFAULT_THEMES = ['dark', 'light', 'blade', 'ember', 'gold']

const argv = process.argv.slice(2)
const command = argv.find((a) => !a.startsWith('--')) ?? 'check'
const flag = (name, fallback) => {
  const hit = argv.find((a) => a.startsWith(`--${name}=`))
  return hit ? hit.slice(name.length + 3) : fallback
}
const OUT = path.resolve(flag('out', path.join(os.tmpdir(), 'kata-visual')))
const onlyRoutes = flag('routes', '')
  .split(',')
  .filter(Boolean)
const onlyThemes = flag('themes', '').split(',').filter(Boolean)

const routes = onlyRoutes.length ? ROUTES.filter((r) => onlyRoutes.includes(r.name)) : ROUTES
const themes = onlyThemes.length ? onlyThemes : DEFAULT_THEMES

/**
 * 某个用例要不要跑这个主题。
 * 弹窗用例（导入 / 应用确认 / 详情）只跑 dark + blade：一是它们和保存弹窗共用同一套
 * Dialog 原语（主题切换已被那些用例覆盖），二是每多一整套就把门禁跑时拉长 1.5 分钟。
 */
function wanted(route, theme) {
  return !route.themes || route.themes.includes(theme)
}

/** 关掉动画/光标/平滑滚动：这些会让同一页面两次截图不一样 */
const FREEZE_CSS = `
*, *::before, *::after {
  transition: none !important;
  animation: none !important;
  caret-color: transparent !important;
  scroll-behavior: auto !important;
}
`

/**
 * 「只看样式」的截图：把**数据**全部抹掉，只留 CSS 决定的像素。
 *
 * 为什么需要这一层：页面上有大量异步到达的真实数据（大区名、段位、好友在线数、LP 曲线、
 * 对局列表），两次抓取之间它们会变（实测同一页面 6/16 张能测出 0.002%~0.18% 的像素差，
 * 而 DOM 快照完全一致）。像素差混着数据噪声就没法当门禁 —— 但「颜色/圆角/阴影/玻璃模糊/
 * 层级叠加」这些只有像素能证明。所以拆两刀：
 *   - 正常截图：给人看、给提交信息留证据；
 *   - 抹掉文字/图片/canvas 后的截图：**门禁**用，数据再怎么变它都不变。
 */
const CHROME_CSS = `
*, *::before, *::after {
  color: transparent !important;
  text-shadow: none !important;
  background-image: none !important;
  border-image: none !important;
  list-style: none !important;
}
img, canvas, video, svg, iframe { visibility: hidden !important; }
`

/* ------------------------------------------------------------------ 快照 */

/**
 * 遍历 `#app` 下所有可见元素，抓「身份 + 几何 + 关键计算样式」。
 *
 * 索引路径（`0.2.1` 这种）当主键：只要模板结构不变，同一元素两次抓到的路径就一样，
 * 因此可以直接逐项比；结构变了会立刻在 tag/class 上暴露。
 */
async function snapshotDom(page) {
  return page.evaluate(() => {
    const round = (n) => Math.round(n * 100) / 100
    const out = []
    const SKIP = new Set(['SCRIPT', 'STYLE', 'PATH', 'G', 'DEFS', 'LINE', 'CIRCLE', 'RECT', 'POLYGON', 'TEXT'])
    const walk = (el, prefix) => {
      const children = [...el.children]
      children.forEach((child, index) => {
        const key = prefix ? `${prefix}.${index}` : String(index)
        if (SKIP.has(child.tagName)) return
        const rect = child.getBoundingClientRect()
        const cs = getComputedStyle(child)
        if (rect.width === 0 || rect.height === 0 || cs.visibility === 'hidden' || cs.display === 'none') {
          return
        }
        out.push({
          p: key,
          t: child.tagName.toLowerCase(),
          c: child.className && typeof child.className === 'string' ? child.className : '',
          r: [round(rect.x), round(rect.y), round(rect.width), round(rect.height)],
          s: [
            cs.display,
            cs.flexDirection,
            cs.alignItems,
            cs.justifyContent,
            cs.gap,
            cs.padding,
            cs.margin,
            cs.borderRadius,
            cs.borderWidth,
            cs.borderColor,
            cs.backgroundColor,
            cs.color,
            cs.fontSize,
            cs.fontWeight,
            cs.lineHeight,
            cs.letterSpacing,
            cs.opacity,
            cs.boxShadow,
            cs.backdropFilter,
            cs.transform
          ]
        })
        if (out.length > 3000) return
        walk(child, key)
      })
    }
    const root = document.getElementById('app')
    if (root) walk(root, '')
    /*
     * 弹窗走 Teleport 挂在 <body> 上（Modal 现在就是，换成 reka-ui Dialog 之后也是），
     * 只遍历 #app 会把整层弹窗漏掉。这里把 body 下其它可见子节点也扫进来，
     * 前缀用 `@n` —— 没有弹窗的页面这一坨是空的，所以老基线路径不变、不用重采。
     */
    let portalIndex = 0
    for (const child of [...document.body.children]) {
      if (child.id === 'app' || SKIP.has(child.tagName)) continue
      const rect = child.getBoundingClientRect()
      if (rect.width === 0 || rect.height === 0) continue
      walk(child, `@${portalIndex}`)
      portalIndex += 1
    }
    return out
  })
}

/*
 * 值的归一化：把「写法不同但渲染一样」折成同一个字符串。
 * 归一化放在**比对时**做（不是采集时），这样老基线不用重采。
 * - boxShadow：Tailwind v4 的 `shadow-none` 会写成 5 段全透明阴影，视觉上就是 `none`
 * - borderRadius：`50%` 与 `rounded-full`（calc(infinity)）在方块上都是圆
 */
const normShadow = (value) => {
  // Tailwind v4 的阴影是「5 段合成」写法：4 段全透明占位 + 真正的阴影
  const stripped = String(value)
    .replace(/rgba?\(0, 0, 0, 0\) 0px 0px 0px 0px,?\s*/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  return stripped === '' ? 'none' : stripped
}
const normRadius = (value) => {
  const text = String(value)
  if (text.includes('%')) return 'full'
  const numbers = text.split(/[\s/]+/).map((part) => Number.parseFloat(part)).filter(Number.isFinite)
  return numbers.some((n) => n >= 1000) ? 'full' : text
}

/** CSS 的四值缩写展开（上 右 下 左） */
const expandFour = (text) => {
  const parts = String(text).trim().split(/\s+/)
  if (parts.length === 1) return [parts[0], parts[0], parts[0], parts[0]]
  if (parts.length === 2) return [parts[0], parts[1], parts[0], parts[1]]
  if (parts.length === 3) return [parts[0], parts[1], parts[2], parts[1]]
  return parts.slice(0, 4)
}

/**
 * 边框签名：宽度为 0 的那一侧，颜色写什么都不影响渲染。
 * 旧写法 `border-bottom: 1px solid X` 的 computed borderColor 是「上右下左」四段
 * （未设置的三侧 = currentColor），新写法 `border-b border-border` 四侧同色 ——
 * 字符串不同、像素一样，所以按「有效边」归一化后再比。
 */
const borderSignature = (width, color) => {
  const widths = expandFour(width).map((value) => Number.parseFloat(value) || 0)
  const colors = expandFour(color)
  return widths.map((w, i) => (w > 0 ? String(colors[i]).replace(/\s+/g, ' ') : 'none')).join(' | ')
}

/**
 * 等页面「数据落定」。
 *
 * 只等固定毫秒数是不够的：冷启动时 Vite 还在编译、LCU 首包要 1.5~3s，
 * 第一版就是等 1.4s 后抓到了**加载骨架屏**（283 元素），第二次是真实列表（2140 元素）→ 假差异。
 * 所以这里按「网络空闲 + DOM/文本稳定 + 图片 complete + 字体 ready」四件事一起等。
 */
async function settle(page) {
  await page.waitForLoadState('networkidle', { timeout: 12000 }).catch(() => {})
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        // 注意：Date.now() 被 page.clock 冻住了，计时必须用 performance.now()
        // 2 秒静默：LCU 的「大区名 / 段位」是**二级富化**，比列表晚到（实测能晚 1.5s 以上），
        // 之前 1.2s 静默就截图，导致同一页面两次分别截到「未知大区」和「艾欧尼亚」→ 假差异。
        const deadline = performance.now() + 20000
        let last = ''
        let stable = 0
        const tick = () => {
          const signature = `${document.querySelectorAll('#app *').length}|${(document.body.innerText ?? '').length}`
          if (signature === last) stable += 1
          else {
            stable = 0
            last = signature
          }
          if (stable >= 10 || performance.now() > deadline) return resolve(true)
          setTimeout(tick, 200)
        }
        tick()
      })
  )
  await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {})
  await page.waitForTimeout(400)
  await page.evaluate(() =>
    Promise.all(
      [...document.images].map((image) =>
        image.complete
          ? null
          : new Promise((resolve) => {
              image.onload = resolve
              image.onerror = resolve
              setTimeout(resolve, 3000)
            })
      )
    )
  )
  await page.evaluate(() => document.fonts?.ready)
  await page.waitForTimeout(300)
}

async function captureOne(page, route, theme) {
  // 先落到同源页面，才写得了 localStorage（about:blank 上访问会被 SecurityError 拦）
  if (!page.url().startsWith('http')) {
    await page.goto(`${BASE}/record`, { waitUntil: 'domcontentloaded' })
    // 冻住 Date.now()：相对时间文案（「3 分钟前」）不会随着两次采集中间的真实时间跳字
    await page.clock.setFixedTime(FIXED_TIME)
  }
  await page.evaluate((value) => window.localStorage.setItem('kata.theme', value), theme)
  await page.goto(`${BASE}${route.path}`, { waitUntil: 'domcontentloaded' })
  await page.waitForSelector(route.ready, { timeout: 30000 })
  if (route.openMatch) {
    // 展开第一局有真实数据的对局（幂等：已经展开就不点）
    await page.evaluate(() => {
      if (document.querySelector('.detail')) return
      for (const row of document.querySelectorAll('.row-wrap')) {
        const kda = row.querySelector('.mrow__col--kda .mrow__strong')
        if (kda && kda.textContent.trim() !== '0 / 0 / 0') {
          row.querySelector('.mrow')?.click()
          return
        }
      }
    })
    await page.waitForSelector('.detail', { timeout: 20000 })
  }
  await page.addStyleTag({ content: FREEZE_CSS })
  await settle(page)
  if (route.openDialog) {
    // 点开弹窗（按文案找按钮，幂等：已经开着就不点）
    await page.evaluate((text) => {
      if (document.querySelector('[data-slot="dialog-content"], .modal__card')) return
      const button = [...document.querySelectorAll('button')].find(
        (el) => el.textContent.trim() === text && !el.disabled
      )
      button?.click()
    }, route.openDialog)
    await page.waitForSelector(route.dialogReady, { timeout: 10000 })
    if (route.waitGone) {
      // 弹窗里还有异步内容（比如快照差异表）：等占位符消失再截，否则会截到加载态
      await page.waitForSelector(route.waitGone, { state: 'detached', timeout: 15000 }).catch(() => {})
    }
    await page.waitForTimeout(500)
    if (route.thenClick) {
      // 弹窗里再点一步（比如详情 → 导出），等弹窗层数变多再截
      const before = await page.evaluate(
        () => document.querySelectorAll('[data-slot="dialog-content"], .modal__card').length
      )
      await page.evaluate((text) => {
        const button = [...document.querySelectorAll('button')].find(
          (el) => el.textContent.trim() === text && !el.disabled
        )
        button?.click()
      }, route.thenClick)
      await page
        .waitForFunction(
          (count) =>
            document.querySelectorAll('[data-slot="dialog-content"], .modal__card').length > count,
          before,
          { timeout: 8000 }
        )
        .catch(() => {})
      await page.waitForTimeout(400)
    }
  }
  // settle 期间可能又挂上新节点，冻结样式要再补一次
  await page.addStyleTag({ content: FREEZE_CSS })

  const dom = await snapshotDom(page)
  const png = await page.screenshot({ type: 'png' })
  // 抹掉文字/图片后再来一张：数据变了它不变，用来当像素门禁
  await page.addStyleTag({ content: CHROME_CSS })
  const chromePng = await page.screenshot({ type: 'png' })
  return { dom, png, chromePng }
}

function fileOf(dir, route, theme, ext) {
  return path.join(dir, `${route}--${theme}.${ext}`)
}

async function captureAll() {
  mkdirSync(OUT, { recursive: true })
  // 增量采集：只采某几条（比如新加的 `--routes=settings-dialog`）时不能把已有 40 张的记录冲掉
  const manifestPath = path.join(OUT, 'manifest.json')
  const previous = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : null
  const items = new Map((previous?.items ?? []).map((item) => [`${item.route}/${item.theme}`, item]))
  const manifest = { fixedTime: FIXED_TIME.toISOString(), viewport: [1440, 900], items: [] }
  await withBrowser(
    async (page) => {
      for (const theme of themes) {
        for (const route of routes) {
          if (!wanted(route, theme)) continue
          const { dom, png, chromePng } = await captureOne(page, route, theme)
          writeFileSync(fileOf(OUT, route.name, theme, 'json'), JSON.stringify(dom))
          writeFileSync(fileOf(OUT, route.name, theme, 'png'), png)
          writeFileSync(fileOf(OUT, route.name, theme, 'chrome.png'), chromePng)
          items.set(`${route.name}/${theme}`, {
            route: route.name,
            theme,
            elements: dom.length,
            bytes: png.length
          })
          console.log(`captured ${route.name} / ${theme} · ${dom.length} 元素 · ${(png.length / 1024).toFixed(0)}KB`)
        }
      }
    },
    { viewport: { width: 1440, height: 900 } }
  )
  manifest.items = [...items.values()]
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2))
  console.log(`\n基线已写入 ${OUT}（本次 ${routes.length * themes.length} 张，记录共 ${manifest.items.length} 张）`)
}

/* ------------------------------------------------------------------ 比对 */

/** 逐元素比几何与样式 */
function diffDom(before, after) {
  const problems = []
  if (before.length !== after.length) {
    problems.push({ kind: '元素数量', detail: `${before.length} → ${after.length}` })
  }
  const length = Math.min(before.length, after.length)
  for (let i = 0; i < length; i += 1) {
    const a = before[i]
    const b = after[i]
    if (a.p !== b.p || a.t !== b.t) {
      problems.push({ kind: '结构错位', detail: `${a.p}<${a.t}> vs ${b.p}<${b.t}>`, at: a.p })
      break
    }
    if (a.c !== b.c) {
      // class 变了不算失败：重写样式本来就会把 BEM 类换成工具类。
      // 保留这条是为了失败时能看清「这个元素现在叫什么」。
      problems.push({ kind: 'class', detail: `${a.p} ${a.c} → ${b.c}`, at: a.p, soft: true })
    }
    const rectDelta = Math.max(...a.r.map((v, index) => Math.abs(v - b.r[index])))
    if (rectDelta > RECT_TOLERANCE) {
      problems.push({ kind: '几何', detail: `${a.p} <${a.t} class="${a.c}"> ${fmtRect(a.r)} → ${fmtRect(b.r)}`, at: a.p })
    }
    /*
     * 哪几项算「硬失败」：只看**肉眼能看见**的结果。
     * display / 盒模型 / 布局手法（flex vs 绝对定位）会在重写时换写法，
     * 但它们的效果一定会体现在子元素的 rect 上 —— 所以这些只报告，不拦截。
     * 颜色 / 字号 / 圆角 / 边框 / 阴影 / 透明度 / 字体度量变了就是真回归。
     */
    const styleFields = [
      { key: 'display', soft: true },
      { key: 'flexDirection', soft: true },
      { key: 'alignItems', soft: true },
      { key: 'justifyContent', soft: true },
      { key: 'gap', soft: true },
      { key: 'padding', soft: true },
      { key: 'margin', soft: true },
      { key: 'borderRadius' },
      { key: 'borderWidth' },
      { key: 'borderColor', soft: true },
      { key: 'backgroundColor' },
      { key: 'color' },
      { key: 'fontSize' },
      { key: 'fontWeight' },
      { key: 'lineHeight' },
      { key: 'letterSpacing' },
      { key: 'opacity' },
      { key: 'boxShadow' },
      { key: 'backdropFilter' },
      { key: 'transform', soft: true }
    ]
    for (let k = 0; k < a.s.length; k += 1) {
      const field = styleFields[k]?.key ?? String(k)
      let before = a.s[k]
      let after = b.s[k]
      if (field === 'boxShadow') {
        before = normShadow(before)
        after = normShadow(after)
      } else if (field === 'borderRadius') {
        before = normRadius(before)
        after = normRadius(after)
      } else if (field === 'borderColor') {
        // borderColor 的 computed 值会因「四边缩写 vs 单边 longhand」而字符串不同（像素一样），
        // 所以它降级成软信息；真正看得见的是像素门禁（1px 线换色一定会被像素差抓到）。
        before = borderSignature(a.s[8], a.s[9])
        after = borderSignature(b.s[8], b.s[9])
      }
      if (before !== after) {
        problems.push({
          kind: '样式',
          detail: `${a.p} <${a.t} class="${a.c}"> ${field}: ${a.s[k]} → ${b.s[k]}`,
          at: a.p,
          soft: Boolean(styleFields[k]?.soft)
        })
      }
    }
  }
  return problems
}

const fmtRect = (r) => `x${r[0]} y${r[1]} w${r[2]} h${r[3]}`

/**
 * 两张 PNG 的像素差。不引新依赖：把 PNG 塞进浏览器 canvas 取 ImageData 比。
 * 返回差异像素数 / 比例 / 差异图（红点标出来，方便肉眼定位）。
 */
async function diffPng(page, beforePng, afterPng, label) {
  const a = `data:image/png;base64,${beforePng.toString('base64')}`
  const b = `data:image/png;base64,${afterPng.toString('base64')}`
  const result = await page.evaluate(
    async ({ a, b, delta }) => {
      const load = (src) =>
        new Promise((resolve, reject) => {
          const image = new Image()
          image.onload = () => resolve(image)
          image.onerror = reject
          image.src = src
        })
      const [ia, ib] = await Promise.all([load(a), load(b)])
      if (ia.width !== ib.width || ia.height !== ib.height) {
        return { sizeMismatch: true, before: [ia.width, ia.height], after: [ib.width, ib.height] }
      }
      const canvas = document.createElement('canvas')
      canvas.width = ia.width
      canvas.height = ia.height
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      ctx.drawImage(ia, 0, 0)
      const da = ctx.getImageData(0, 0, canvas.width, canvas.height).data
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(ib, 0, 0)
      const db = ctx.getImageData(0, 0, canvas.width, canvas.height).data
      let count = 0
      let minX = Infinity
      let minY = Infinity
      let maxX = -1
      let maxY = -1
      // 按 80px 网格统计差异热点：失败时一眼看出是「文字行」还是「壁纸/模糊层」
      const CELL = 80
      const cols = Math.ceil(ia.width / CELL)
      const cells = new Map()
      const diffCanvas = document.createElement('canvas')
      diffCanvas.width = ia.width
      diffCanvas.height = ia.height
      const dctx = diffCanvas.getContext('2d')
      dctx.drawImage(ib, 0, 0)
      const image = dctx.getImageData(0, 0, canvas.width, canvas.height)
      for (let i = 0; i < da.length; i += 4) {
        const d =
          Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2])
        if (d > delta) {
          count += 1
          const pixel = i / 4
          const x = pixel % ia.width
          const y = Math.floor(pixel / ia.width)
          if (x < minX) minX = x
          if (y < minY) minY = y
          if (x > maxX) maxX = x
          if (y > maxY) maxY = y
          const key = Math.floor(y / CELL) * cols + Math.floor(x / CELL)
          cells.set(key, (cells.get(key) ?? 0) + 1)
          image.data[i] = 255
          image.data[i + 1] = 0
          image.data[i + 2] = 0
          image.data[i + 3] = 255
        }
      }
      dctx.putImageData(image, 0, 0)
      const worst = [...cells.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([key, n]) => ({ x: (key % cols) * CELL, y: Math.floor(key / cols) * CELL, n }))
      return {
        pixels: ia.width * ia.height,
        differing: count,
        ratio: count / (ia.width * ia.height),
        bbox: count ? [minX, minY, maxX, maxY] : null,
        worst,
        diff: diffCanvas.toDataURL('image/png')
      }
    },
    { a, b, delta: PIXEL_DELTA }
  )
  if (result.diff) {
    const base64 = result.diff.slice('data:image/png;base64,'.length)
    writeFileSync(path.join(OUT, `diff-${label}.png`), Buffer.from(base64, 'base64'))
    delete result.diff
  }
  return result
}

async function checkAll() {
  if (!existsSync(path.join(OUT, 'manifest.json'))) {
    console.error(`没有基线：${OUT} 里找不到 manifest.json，先跑 capture`)
    process.exit(2)
  }
  const failures = []
  const noisy = []
  await withBrowser(
    async (page) => {
      for (const theme of themes) {
        for (const route of routes) {
          if (!wanted(route, theme)) continue
          const jsonFile = fileOf(OUT, route.name, theme, 'json')
          const pngFile = fileOf(OUT, route.name, theme, 'png')
          const chromeFile = fileOf(OUT, route.name, theme, 'chrome.png')
          if (!existsSync(jsonFile) || !existsSync(chromeFile)) {
            failures.push(`${route.name}/${theme}: 基线缺失（${jsonFile}）`)
            continue
          }
          const { dom, png, chromePng } = await captureOne(page, route, theme)
          const before = JSON.parse(readFileSync(jsonFile, 'utf8'))
          const domProblems = diffDom(before, dom)
          // 硬失败 = 几何 / 样式 / 结构；class 名变化是软信息（重写样式必然会改类名）
          const hard = domProblems.filter((problem) => !problem.soft)
          // 门禁：抹掉数据后的像素（只由 CSS 决定）
          const chrome = await diffPng(page, readFileSync(chromeFile), chromePng, `${route.name}-${theme}`)
          // 参考：正常截图的像素差，只报告不拦截（数据本身会变）
          const live = await diffPng(page, readFileSync(pngFile), png, `${route.name}-${theme}-live`)
          const pixelBad = chrome.sizeMismatch || chrome.ratio > 0
          const label = `${route.name}/${theme}`
          if (hard.length === 0 && !pixelBad) {
            const note = live.differing ? ` · 数据像素差 ${(live.ratio * 100).toFixed(3)}%（不计入）` : ''
            console.log(`✅ ${label} · DOM ${dom.length} 元素一致 · 样式像素 0 差异${note}`)
            if (live.differing) noisy.push(`${label} ${(live.ratio * 100).toFixed(3)}%`)
            continue
          }
          failures.push(label)
          console.log(`\n❌ ${label}`)
          if (chrome.sizeMismatch) {
            console.log(`   截图尺寸变了：${chrome.before} → ${chrome.after}`)
          } else if (chrome.differing) {
            console.log(
              `   样式像素差 ${chrome.differing} / ${chrome.pixels}（${(chrome.ratio * 100).toFixed(4)}%）→ ${path.join(OUT, `diff-${route.name}-${theme}.png`)}`
            )
            console.log(`   差异范围 x${chrome.bbox[0]}..${chrome.bbox[2]} y${chrome.bbox[1]}..${chrome.bbox[3]}`)
            console.log(`   热点(80px 格) ${chrome.worst.map((c) => `(${c.x},${c.y})×${c.n}`).join(' ')}`)
          }
          for (const problem of hard.slice(0, 40)) {
            console.log(`   [${problem.kind}] ${problem.detail}`)
          }
          if (hard.length > 40) console.log(`   … 还有 ${hard.length - 40} 条`)
        }
      }
    },
    { viewport: { width: 1440, height: 900 } }
  )

  if (failures.length) {
    console.log(`\n${failures.length} 张有差异：${failures.join(', ')}`)
    process.exit(1)
  }
  if (noisy.length) console.log(`\n数据侧有变化的（不计入门禁）：${noisy.join(' · ')}`)
  console.log(`\n全部一致（${routes.length} 路由 × ${themes.length} 主题）`)
}

/**
 * 自校验：同一个会话里连抓两次同一页面，比较两次之间有没有差异。
 * 用来回答「这台机器上到底能不能要求 0 像素差」——如果有差异，说明是栅格化噪声
 * （文字抗锯齿 / backdrop-filter / canvas 图表落点），门禁就得带容差，不能假装 0。
 */
async function selfCheck() {
  let bad = 0
  await withBrowser(
    async (page) => {
      for (const theme of themes) {
        for (const route of routes) {
          if (!wanted(route, theme)) continue
          const first = await captureOne(page, route, theme)
          const second = await captureOne(page, route, theme)
          const domProblems = diffDom(first.dom, second.dom).filter((problem) => !problem.soft)
          const pixel = await diffPng(page, first.chromePng, second.chromePng, `self-${route.name}-${theme}`)
          const live = await diffPng(page, first.png, second.png, `self-${route.name}-${theme}-live`)
          const label = `${route.name}/${theme}`
          if (domProblems.length === 0 && pixel.ratio === 0) {
            const note = live.differing ? ` · 数据像素差 ${(live.ratio * 100).toFixed(3)}%` : ''
            console.log(`✅ ${label} · 两次抓取样式完全一致${note}`)
            continue
          }
          bad += 1
          console.log(`⚠️ ${label} · DOM ${domProblems.length} 处 · 像素 ${pixel.differing}（${(pixel.ratio * 100).toFixed(4)}%）`)
          if (pixel.bbox) {
            console.log(`   差异范围 x${pixel.bbox[0]}..${pixel.bbox[2]} y${pixel.bbox[1]}..${pixel.bbox[3]}`)
            console.log(`   热点(80px 格) ${pixel.worst.map((c) => `(${c.x},${c.y})×${c.n}`).join(' ')}`)
          }
          for (const problem of domProblems.slice(0, 10)) console.log(`   [${problem.kind}] ${problem.detail}`)
        }
      }
    },
    { viewport: { width: 1440, height: 900 } }
  )
  console.log(`\n自校验：${bad} / ${routes.length * themes.length} 张两次抓取不一致`)
}

if (command === 'capture') await captureAll()
else if (command === 'self') await selfCheck()
else await checkAll()
