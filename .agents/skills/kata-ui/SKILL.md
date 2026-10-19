---
name: kata-ui
description: 用设计稿对差与真实渲染验证来改 kata-helper 的界面。改任何 UI / 对齐设计稿 / 修「显示不对」类问题时用。
---

# kata-ui：改界面

## 0. 前置

- 设计稿是唯一真源：`DESIGN/kata-helper.pen`
- 详细规则：`.agents/rules/ui.md`（布局硬规则、组件职责、图标规格）

## 1. 读规格

```bash
node DESIGN/pen-dump.cjs <frameId> --depth 8
```

帧 ID 表见 `.agents/rules/ui.md`（`i7WJ81` 概览 / `f8EI4S` 伤害弹层 / `ILtsw` 详尽 …）。

记录这些值：`padding`、`gap`、`radius`、`fontSize`、`fill`、宽高。
**全部按 token 落地**（`space-*`、`radius-*`、`fs-*`），不要写魔数。

## 2. 量现状

```js
import { withBrowser } from './scripts/dev/pw.mjs'

await withBrowser(async (page) => {
  await page.goto('http://localhost:5173/record', { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('.row-wrap', { timeout: 30000 })
  const info = await page.evaluate(`(() => {
    const el = document.querySelector('.row-wrap .mrow')
    const r = el.getBoundingClientRect()
    const cs = getComputedStyle(el)
    return { rect: [r.x, r.y, r.width, r.height], padding: cs.padding, gap: cs.gap, radius: cs.borderRadius }
  })()`)
  console.log(info)
})
```

**几何必须同时看 `width` 与 `top/left`**：宽度有值 ≠ 看得见
（真实事故：伤害构成条 `width` 都有值，但三段上下堆叠被 `overflow:hidden` 裁掉）。

## 3. 对差

```bash
node scripts/dev/design-parity.mjs --all            # 目标 ❌ 0
node scripts/dev/design-parity.mjs builds --open-match --tab=构建 --json
node scripts/dev/design-parity.mjs overview --update   # 只在确认识别规格变了时用
```

判定：`✅ 一致 / ⚠️ 接近 / ❌ 不一致 / ➖ 实测缺值 / ❓ 缺设计节点 / ⏭️ 不可比`
`❓` 不是通过：补 `SPECS` 或显式 `skip + note`。

## 4. 改代码

| 改什么 | 改哪里 |
| --- | --- |
| 行/卡片布局 | `src/renderer/src/components/ui/*.vue` + 同名 css |
| 页面结构 | `src/renderer/src/views/<page>/*.vue` |
| 组合/取数 | `src/renderer/src/business/<area>/*.ts` |
| 图标 | `src/renderer/src/assets/icons/common/*.svg`（24 网格 / 2px / currentColor） |

布局三条硬规则：

1. 多段并排 → `display: flex`
2. flex 子项要 `flex: none`（否则被压缩，行高 20→18.2）
3. 图表容器常驻，`v-if` 会绑定到脱离 DOM（用 `v-show` + `ensureChart()`）

## 5. 留证据

- 组件截图：`await page.locator('.detail .dmgpop').screenshot()` → `%TEMP%/*.png`
- 关键几何/颜色打印到 console
- 提交信息里贴数字与截图路径

## 6. 收尾

```bash
npm run typecheck && npm run lint && npm run build
node scripts/dev/design-parity.mjs --all    # ❌ 必须 0
```

提交前确认 `DESIGN/` 没进暂存（`.agents/rules/commit.md`）。
