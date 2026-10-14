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
| `i7WJ81` | 战绩查询 · 对局展开态 | `/record`（点开某一局，行内展开） |

> `i7WJ81` 是**后加**的帧：战绩页里某一局被点开的状态（该行高亮 + 箭头朝下），
> 下方是 `MatchDetail` 面板 —— 概要 6 项（输出伤害/承受伤害/参团率/视野得分/小龙/大龙）、
> 双方伤害对比条、以及蓝红双方各 5 人的 KDA/补刀/装备。数据全部来自
> `getGameDetails(gameId)`（对局详情，返回全部 10 人）+ `game.teams[].dragonKills / baronKills`。
> 展开态的行需要 `MatchRow` 的 `expanded` prop（已支持）。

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

### 5.1 新增的 LCU 接口层（优先用这些）

端点清单、参数格式与**实测结论**见 [`lcu-api-opportunities.md`](lcu-api-opportunities.md)。代码侧（都从 `@renderer/api` 导出）：

| 模块 | 主要导出 |
| --- | --- |
| `chat.ts` | `getFriends()`、`getChatMe()`、`countOnlineFriends(friends)` |
| `match-history.ts` | `getRecentlyPlayedSummoners()`（最近队友，1 次请求就够）、`getGameDetails(gameId)` |
| `champ-select.ts` | `getChampSelectSession()`、`getChampSelectGridChampions()`、`getPickableChampionIds()`、`getBannableChampionIds()`、`patchChampSelectAction()`、`completeChampSelectAction()`、`setMyChampSelectSelection()` |
| `mastery.ts` | `getLocalChampionMastery()`、`getChampionMasteryScore()`、`getChampionMasteryTop(puuid, count)`、`scoutingChampionMastery(puuids)` |
| `leaderboard.ts` | `getApexLeague(queue, tier)`、`getSocialLeaderboard(queue)`、`getLeagueLadders(puuid)`、`getBulkTiers(ids, queues)`、`getChallengerLaddersEnabled()`、`getLpChangeNotification()` |
| `perks.ts` | `getPerkPages()`、`getRecommendedPerkPages(championId, position, mapId)`、`importRunePage(page)`、`autoSelectRecommendedRunes()` |
| `matchmaking.ts` | `getReadyCheck()`、`acceptReadyCheck()`、`declineReadyCheck()` |
| `summoner.ts` | `getSummonerByName('名字#TAG')`、`getSummonerByPuuid(puuid)`、**`getSummonersByPuuids([...])` / `getSummonersByIds([...])`（批量拿名字，带 gameName）**、`getSummonerIconsByPuuids([...])`、`lookupAlias(gameName, tagLine)` |
| `game-data.ts` | `getLcuChampionSummary()`、`getLcuItems()`、`getLcuChampionDetail(id)` |

### 5.2 三个必须注意的点

1. **`request()` 会把非 2xx 当异常抛掉，但 LCU 里 404 常常是正常状态**（不在选人 / 不在排队时）。
   这类接口用 `lcuGet()` / `requestRaw()`，拿到的是 `{ status, data, ok, error }`；
   注意**非 2xx 时 `data` 是 LCU 的错误体**（含 `message`，例如 `LEADERBOARD_NOT_AVAILABLE`），
   所以判断"有没有上下文"要看 `status` / `ok`，不要用 `data === null`：

   ```ts
   const res = await getChampSelectSession()
   if (res.status === 404) return // 当前不在选人，正常状态
   if (!res.ok) return
   const session = res.data
   ```

2. **vector 参数必须传 JSON 数组**，用 `lcuVector([...])`（已封装在 `getBulkTiers` 等函数里）。
   写成 `1,2` 会报 `input not a collection`。

3. **实时数据只能轮询** —— 这套 API 没有事件订阅。用 `@renderer/utils/polling` 的
   `usePolling(task, intervalMs)`，返回 `{ start, stop, runOnce, active }`，组件卸载自动停。
   选人页建议 1000ms。

### 5.3 仍然只能 mock 的

- 全服英雄**胜率 / 登场率 / Ban 率 / 梯队**（LCU 无任何全局统计）
- 段位分布百分比
- 历史 LP 曲线（可以从现在开始轮询 `getLpChangeNotification()` 自己攒）
- **选人会话的字段本机没实测过**（没进过选人状态）：`types/lcu.ts` 里 `ChampSelect*`
  全部是可选取字段，页面**必须逐字段兜底**，不要假设某个字段一定存在。

## 6. 约定

- Vue 3 `<script setup lang="ts">`，样式 `scoped`，只用 `tokens.css` 里的变量，不要写死颜色
- 文案**照抄设计稿**（中文），不要自行改写
- 图标一律用 `AppIcon`（设计稿的图标名就是 Lucide 的 kebab-case 名）
- 不新增依赖
- 自检：`npx vue-tsc --noEmit -p tsconfig.web.json --composite false` 必须无报错；
  `npx prettier --write <改动的文件>`；`npx eslint <改动的文件>` 必须 0 error

## 7. 主题：深色 / 浅色 / 赤刃

三套主题都写在 `styles/tokens.css` 里，靠 `<html data-theme="dark|light|blade">` 切换；
状态与持久化在 `store/theme.ts`（存在 localStorage 的 `kata.theme`），挂载前由 `main.ts` 的
`initTheme()` 应用一次，避免首帧闪主题。**组件一律不用动** —— 全部走变量。

| 主题 | 设计稿来源 | 底 | 强调色 `$accent` | 面板 |
| --- | --- | --- | --- | --- |
| `dark` 深色 | `theme.mode = dark` 那 6 屏（`LxJCu` 等） | `$bg-app #0A0D13` | `#4C8DFF` 蓝 | 不透明 `$bg-panel #141A25` |
| `light` 浅色 | `theme.mode = light` 那 6 屏（`PFQPi` 等，用 `--light` 看 dump） | `#F1F3F8` | `#2E6FE0` | 不透明 `#FFFFFF` + `#E4E8F0` 描边 |
| `blade` 赤刃 | `xEBSa` / `FdsFG` / `QCDDF` / `VLaxp` / `m7MIwd` / `YTpuS` | 同深色 | `$accent-blade #FF3B2F` 红 | 半透明玻璃 `#0B0E14xx` + 亚克力模糊 |

要点：
- **壁纸只有赤刃有**。深色/浅色那两套是纯色底，根节点直接 `fill=$bg-app`，
  没有 `WallpaperScrim` / `BladeGlow` 节点 —— 所以 `layout/index.vue` 里那三层
  （壁纸 / 压暗层 / 红光）用 `hasWallpaper` 控制显隐。
- 组件里历史遗留的 `--blade*` 现在统一是**当前主题强调色的别名**（`--blade: var(--accent)`），
  所以深色主题下激活导航就是设计稿的蓝色 `$accent`，只有赤刃才是红色。
- `--glass*` 同理：深色/浅色是不透明面板，赤刃才是玻璃（因为只有赤刃有壁纸要透出来）。
  新增的 `--glass-deep` 对应最实的一档（对局展开态 `MatchDetail` 的 `#0B0E14F2`）。
- 实心战绩标签（MVP / 多杀档）在设计稿里标注「深浅主题通用」，所以三套主题同值。
- 设计稿的「主题」控件只有 深色 / 浅色 / 跟随系统；**赤刃是按需求加进来的第四项**。

### 7.1 设计稿没覆盖、因此**没有实现**的部分

- **强调色可选**（设置页那一行）：`.pen` 里每套主题只有**一个** `$accent`，
  没有给出可选颜色的取值与预览，所以只显示不做。
- **界面密度**（紧凑 / 标准 / 宽松）：控件是设计好的，但 26 屏里每屏只有**一种**版式，
  没有三档疏密的具体尺寸，所以只显示不做。
- **窗口效果**（亚克力模糊开关）：有开关，但没有「开/关」的视觉差异说明；
  真正的圆角/材质属于 `BrowserWindow` 参数。
- **启动行为与语言**（开机自启 / 托盘 / 关闭即退出 / 界面语言）：控件在，但分别需要
  main 进程的 `setLoginItemSettings`、`Tray` 与 i18n，都不在本次范围。
- **另外两套皮肤**：设计稿还有 `战绩查询 · 红刃壁纸`（`kFiGc`）与 `战绩查询 · 暗金`（`MhlZM`），
  各只做了 1 屏，**没要求所以没做**。
- **对局详情 · 全场数据 `i2bLtq` / 符文与加点 `BHGgT` / 对局展开态 `i7WJ81` 只有赤刃设计**：
  这三屏没有深色/浅色的稿子；它们现在会跟着主题走（全部走变量），
  但**没有逐屏对照的设计依据**。
