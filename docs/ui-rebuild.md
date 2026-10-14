# UI 重构说明（赤刃版本）

渲染层正在按 `DESIGN/kata-helper.pen` 的**赤刃**版本重做。
设计稿里同一个页面有 dark / light / 赤刃 / 暗金 多个变体，本项目的目标变体是 **赤刃（dark + 红色强调）**。

## 1. 怎么读设计稿

设计稿是 JSON（Pencil 格式）。不要直接读 `.pen`（3MB），用仓库里的展开工具：

```bash
node DESIGN/pen-dump.cjs <帧id>              # 展开成可读规格树（已解析 $token / ref 组件 / 文本）
node DESIGN/pen-dump.cjs <帧id> --depth 3    # 限制层数
```

赤刃版 6 个页面的帧 id：

| 帧 id | 页面 | 路由 |
| --- | --- | --- |
| `xEBSa` | 战绩查询 · 个人主页 | `/record` |
| `FdsFG` | 对局助手 · 选人阶段 | `/game` |
| `QCDDF` | 英雄数据 · 版本梯队 | `/champions` |
| `VLaxp` | 排行榜 · 巅峰榜单 | `/rank` |
| `m7MIwd` | 自动化 · 客户端助手 | `/automation` |
| `YTpuS` | 设置 · 偏好与外观 | `/settings` |

工具会把设计稿里的 `ref`（组件实例 + descendants 覆盖）展开成组件树，
所以规格树里的 `[ref=NavItem]`、`[ref=MatchRow]` 就是复用组件。

## 2. 设计令牌

全部在 `src/renderer/src/styles/tokens.css`，变量名与设计稿的 `$token` 对应：

| 设计稿 | CSS 变量 |
| --- | --- |
| `$bg-app` | `--bg-app` |
| `$bg-panel` / `$bg-elevated` / `$bg-hover` | `--bg-panel` / `--bg-elevated` / `--bg-hover` |
| `$border` / `$border-strong` | `--border` / `--border-strong` |
| `$text-primary` / `$text-secondary` / `$text-muted` | 同名 |
| `$accent-blade` / `-soft` / `-strong` | `--blade` / `--blade-soft` / `--blade-strong` |
| `$gold-blade` | `--blade-gold` |
| `$win` / `$win-soft` / `$loss` / `$loss-soft` | 同名 |
| `$slot` | `--slot` |

字体：`--font-body`（拉丁数字，设计稿是 Inter）、`--font-cn`（中文，设计稿是 Noto Sans SC）。
本机没装这两个字体，已回退到 Segoe UI / Microsoft YaHei。

## 3. 骨架与布局

`src/renderer/src/layout/` 已经是成品，**页面不要自己写侧栏和顶栏**：

- `layout/index.vue`：壁纸 + 遮罩 `WallpaperScrim` + `BladeGlow` + 侧栏 + 顶栏 + 内容区
- 内容区 `.shell__content` 已带 `padding: 24px`、`display:flex`、`overflow:auto`

所以每个页面组件的根节点只需要表达设计稿里 `Content` 帧内部的布局，例如战绩页：

```vue
<template>
  <div class="page">
    <div class="page__left">…</div>
    <aside class="page__rail">…</aside>
  </div>
</template>

<style scoped>
/* 对应设计稿 Content: gap 20 */
.page { flex: 1; display: flex; gap: 20px; min-width: 0; }
.page__left { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 16px; }
.page__rail { flex: none; width: 288px; display: flex; flex-direction: column; gap: 16px; }
</style>
```

窗口是无边框的（`frame: false`），顶栏已经处理了拖拽区域；页面里不要再加 `-webkit-app-region`。

## 4. 复用组件（`@renderer/components/ui/`）

| 组件 | 关键 props |
| --- | --- |
| `AppIcon` | `name`（设计稿里的 kebab-case Lucide 名）、`size`、`strokeWidth`；颜色走 `color` |
| `Avatar` | `size`、`radius`（默认 size*0.27）、`initial`、`color`、`src`（有图显示图） |
| `NavItem` | `icon`、`label`、`active` |
| `Chip` | `icon`、`text`、`tone`(default/blade/win/loss/gold) |
| `IconButton` | `icon`、`size`(36)、`iconSize`(16)、`active`、`badge`；`@click` |
| `Segmented` | `v-model`、`options: {label, value}[]` |
| `GlassCard` | `title`、`action`、`padding`(18)、`gap`(14)、`tone`(glass/panel)；`@action` |
| `SectionHeader` | `title`、`sub` + 右侧默认插槽 |
| `StatCard` | `label`、`value`、`delta`、`sub`、`deltaTone`、`icon` |
| `WinRateDonut` | `percent`、`size`(76)、`tone`(win/loss/blade)、`label` |
| `ProgressRow` | `name`、`initial`、`color`、`src`、`games`、`percent`、`tone` |
| `MiniBarChart` | `bars: {height(0-100), tone(win/loss/accent), label}[]`、`height`(86) |
| `PlayerCard` | `name`、`rank`、`winRate`、`recent`、`initial`、`color`、`src` |
| `MatchRow` | `match: MatchRowData`；`@click` |

`MatchRowData`：`win`、`championName`、`championIcon?`、`position?`、`queue?`、`kda?`(如 `"8 / 2 / 12"`)、
`kdaRatio?`(如 `"KDA 10.0"`)、`cs?`、`csPerMin?`(如 `"6.2 /分"`)、`items?: (string|null)[]`、`duration?`、`timeAgo?`

## 5. 数据层（重要）

真实可用的数据（`@renderer/api`、`@renderer/store`）：

- `getCurrentSummoner<SummonerProfile>()` → 账号；已封装进 `useSummonerStore`（`@renderer/store/summoner`），
  提供 `gameName` / `tagLine` / `nameWithTag` / `level` / `initial` / `solo` / `flex` / `soloLabel` / `soloWinRate`
- `getCurrentRankStats()` → 排位；`useSummonerStore().solo` / `.flex`（`tier`/`division`/`leaguePoints`/`wins`/`losses`）
- `useRecordStore()`（`@renderer/store/record`）→ `recentMatches`（`games.games: Game[]`，分页 `page`/`pageRange`）
- `getGameDetails<Game>(gameId)`、`getCurrentGameTeamDatas(gameId)`
- `useChampionStore().champions`（DDragon 数据，connect 时已填充）+ `getChampionIconUrl(id)`（`@renderer/utils`）
- `getItemIconUrl(id)`、`getSpellIconUrl(id)`、`getPRuneIconUrl(id)`（`@renderer/store`）
- `getQueue(queueId)`、`queues`、`platforms`（`@renderer/constant`）
- 新增辅助：`@renderer/utils/rank`（`tierName` / `rankLabel` / `rankEmblem` / `winRate`）、
  `@renderer/utils/format`（`kdaRatio` / `kdaText` / `formatDuration` / `perMinute` / `timeAgo` / `groupNumber` / `laneName`）

**拿不到的数据**，不要假装有：

- 排行榜：LCU 没有天梯/榜单接口
- 英雄数据：没有胜率 / 登场率 / Ban 率 / 梯队（DDragon 不含战绩统计）
- 对局助手：没有选人阶段（champ-select）会话接口
- 自动化：没有任何自动接受 / 自动 Ban / 符文导入的实现
- 设置：没有持久化层（`store/config.ts` 只是内存 ref）
- LP 变化历史、分均伤害占比、队友聚合：都没有现成接口

处理方式：
1. 能从已有接口**算**出来的（英雄场次/胜率、每日胜负、队友统计）→ 真算，别写死；
2. 算不出来的 → 保留设计稿的视觉与文案，把假数据集中成一个常量并加 `// TODO(数据源): …` 注释，
   方便以后接真实来源。

## 6. 约定

- Vue 3 `<script setup lang="ts">`，样式 `scoped`，只用 `tokens.css` 里的变量，不要写死颜色
- 文案**照抄设计稿**（中文），不要自行改写
- 图标一律用 `AppIcon`（设计稿的图标名就是 Lucide 的 kebab-case 名）
- 不新增依赖
- 自检：`npx vue-tsc --noEmit -p tsconfig.web.json --composite false` 必须无报错；
  `npx prettier --write <改动的文件>`；`npx eslint <改动的文件>` 必须 0 error
