# UI / 设计稿规则

设计稿 `DESIGN/kata-helper.pen` 是**唯一真源**。改界面前先读规格，改完必须对差。

**要做哪条 UI 变更？先看 `DESIGN/todo.md` 的「待实现」**（闭环规则：`.agents/rules/design-loop.md`，
实现侧技能：`kata-todo`；设计侧技能：`kata-design`）。

## 1. 读设计稿

```bash
node DESIGN/pen-dump.cjs <frameId> --depth 8
```

常用帧：

| frameId | 内容 |
| --- | --- |
| `i7WJ81` | 战绩概览（MatchRow） |
| `d0Ve37` | 构建 |
| `z56QY8` / `qFJsc` | 事件（新） |
| `gSxRz` | 时间线 |
| `ILtsw` | 详尽 |
| `f8EI4S` | 伤害明细弹层（DamagePop） |
| `D6h8C` | 状态卡四态 |

设计 token（`.pen` 里的 `variables`）：`space-1..10`、`radius-*`、`fs-*`。
**间距/圆角/字号必须来自 token**，不要写 `padding: 0 12px` 这种魔数（这是 0 内距 bug 的来源）。

## 2. 改完必须验证

```bash
node scripts/dev/design-parity.mjs --all          # 目标：❌ 0
node scripts/dev/design-parity.mjs overview --open-match --json
node scripts/dev/visual-guard.mjs capture         # 改动**前**存视觉基线（%TEMP%/kata-visual）
node scripts/dev/visual-guard.mjs check           # 改动后比：DOM 逐元素 + 样式像素，0 差异才算过
```

视觉守卫是「看起来没变」的机器判据（细节见 `docs/shadcn-tailwind.md` §5）：
DOM 快照抓每个可见元素的 rect 与关键计算样式，样式像素图会先抹掉文字/图片/canvas，
所以真实数据每轮变化不会污染门禁。

判定：`✅` 一致 / `⚠️` 接近 / `❌` 不一致 / `➖` 实测缺值 / `❓` 缺设计节点 / `⏭️` 不可比。
`❓` 不是通过：要么补规格表，要么显式 `skip + note`。

改界面还要留证据：组件/元素截图写 `%TEMP%/*.png` 并在提交信息里引用路径。

## 3. 布局硬规则

1. **块内多段并排必须 `display: flex`**
   反例：`.dmg__bar` 用默认 `block`，三段（物理/魔法/真实）上下堆叠，4px 高的条里只有第一段可见。
2. **验证几何要同时看 `width` 与 `top/left`**
   只量宽度会误判“显示正确”（宽度有值 ≠ 看得见）。
3. **图表容器常驻**
   `v-if` 卸载会让 ECharts 绑定到脱离 DOM 的 div；改用 `v-show` 或保持挂载 + `ensureChart()`。
4. **flex 子项默认会被压缩**
   行高被挤成 18.2px 是因为缺少 `flex: none`；列表行/卡片内容要显式 `flex: none`。
5. **数字用 `font-variant-numeric: tabular-nums`**，中英文分别用 `Noto Sans SC` / `Inter`。

## 4. 组件职责

| 目录 | 放什么 |
| --- | --- |
| `components/ui/` | 设计稿级原子组件（`MatchRow`、`StatusCard`、`AppIcon`、`Avatar`），不含业务取数 |
| `components/shadcn/` | shadcn 原语（Button/Dialog/Select…），**视觉必须与设计稿一致**；加组件用 `node scripts/dev/shadcn.mjs add <name>` |
| `views/<page>/` | 页面与其业务组合（`useMatchRows`、`useMatchDetail`） |
| `business/` | 跨页面业务逻辑（`record/recordSource`、`record/usePaging`） |

新组件先问：**它是否在设计稿里有对应节点？** 有 → 名称与设计稿节点一致（`MatchHeader`、`DamagePop`）。

## 5. 文案与状态

- 空态必须说明**真实原因 + 下一步**，不能只写“无数据”
  例：`LCU 的时间线接口（game-timelines）没有返回这一局的数据，曲线和事件流都依赖它。`
- 降级提示要写清数据来源：`SGP 没有这一局的详情（HTTP 503）—— 老对局或跨区对局可能不在 SGP 里`
- 颜色：胜/负、物理/魔法/真实等语义色集中在 CSS 变量或常量表，不散落

## 6. 图标

- 官方有资源：DDragon `img/spell`、`img/passive`、`img/item`、`img/map`、`perk-images`
- 官方没有：普攻 / 小兵 / 野怪 / 防御塔 → 自绘 SVG 放 `src/renderer/src/assets/icons/common/`
- 自绘规格：**24 网格 / 2px 描边 / 圆角端点 / `stroke=currentColor`**（对齐 lucide 与 `basicattack.svg`）
