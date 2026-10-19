# 前端拆分方案（大文件治理）

> 触发：设置页 / 快照卡 / 战绩页动辄 1000–2500 行，模板、逻辑、样式混在一个文件里；
> 通用能力（按钮、下拉、弹窗、3px 滚动条、空态）在 6–8 个文件里各写一遍。

## 一、现状扫描

`src/renderer/src` + `src/main` + `src/preload` 共 **109 个 `.vue`/`.ts`**，其中 **28 个超过 300 行**：

| 行数 | script | template | style | 弹窗 | 文件 | 主要问题 |
| ---: | ---: | ---: | ---: | ---: | --- | --- |
| 2556 | 1324 | 381 | 848 | 0 | `views/record/index.vue` | 一个文件装下「资料卡 + 战绩列表 + 筛选 + 采集 + 右栏 4 张卡 + 分页 + 滚动浮标」 |
| 1621 | 495 | 437 | 686 | **6** | `views/settings/GameSettingsSnapshotCard.vue` | 卡片 + 6 个弹窗（保存/确认/导出/导入/版本/详情）全在一个文件 |
| 1479 | 1479 | — | — | — | `views/match/useMatchDetail.ts` | 数据加载 + 记分板 + 时间线 + 事件 + 目标物，50 个顶层声明 |
| 1355 | 1355 | — | — | — | `views/game/useChampSelect.ts` | 静态资源 + 大厅 + 队伍 + 禁用 + 计时 + 标签 + 符文，58 个顶层声明 |
| 1262 | 552 | 196 | 511 | 0 | `views/rank/index.vue` | 榜单表 + 行 + 筛选 + 分页 + 右栏 |
| 1244 | 451 | 217 | 573 | 0 | `views/champions/index.vue` | 表格 + 行 + 筛选 + 统计卡 |
| 1239 | 287 | 466 | 483 | 0 | `views/settings/index.vue` | **7 个卡片区块**（外观/快照/常规/悬浮小窗/账号/权限/数据/关于）挤在一个文件 |
| 931 | 283 | 216 | 429 | 0 | `views/automation/index.vue` | 8 张规则卡 + 快捷键卡 + 日志卡 |
| 907 | 304 | 183 | 417 | 0 | `views/overlay/index.vue` | 标题栏 + tabs + 三块 body + footer |
| 827 | — | — | — | — | `src/main/utils/gameSettings.ts` | 目录定位 + ini 解析 + 采集 + 应用 + 导入导出 + 状态 |
| 763 | 140 | 180 | 440 | 0 | `views/record/MatchDetail.vue` | 概览/构建/事件/时间线四个 tab |
| 668 | 125 | 149 | 391 | 0 | `views/game/TeamColumn.vue` | 队伍头 + 5 张卡 + 卡内四段 |
| 662 | — | — | — | — | `src/main/stats/tencent101.ts` | 单一职责但过长（可按接口拆） |
| 649 | — | — | — | — | `src/main/index.ts` | 窗口 + 全部 IPC 注册 |
| 629 | 98 | 381 | 150 | 0 | `views/game/index.vue` | 顶栏 + 空态 + 两队伍 |
| 614 | 330 | 74 | 207 | 0 | `layout/TopBar.vue` | 搜索 + 大区下拉 + 4 个按钮 + 窗口控制 |
| 597 | 71 | 143 | 380 | 0 | `components/ui/MatchRow.vue` | 行内 6 段 + roster 10 人 |
| 436 | — | — | — | — | `src/main/utils/automationEngine.ts` | 引擎 + 8 条规则 |
| 414 | — | — | — | — | `views/match/details-table/groups.ts` | 各组数据表混在一起 |
| 398 | — | — | — | — | `types/lcu.ts` | 全领域类型 |
| 382 | — | — | — | — | `src/main/utils/lcu.ts` | 凭证发现 + 安装目录 + 权限 |
| 374 | — | — | — | — | `views/game/playerSummary.ts` | 指标 + 标签 + 分档 |
| 363 | — | — | — | — | `views/settings/gameSettingsLabels.ts` | 键名表 + 值翻译 + 热键规则 |
| 358 | 79 | 74 | 202 | 0 | `views/match/BuildsTab.vue` | 出装表 |
| 354 | — | — | — | — | `constant/queues.ts` | 队列 + 地图 + 标签 |
| 336 | — | — | — | — | `src/main/utils/sgp.ts` | token + 请求 + 服务器列表 |
| 327 | 96 | 54 | 174 | 0 | `components/ui/StatusCard.vue` | 四态卡 |
| 307 | — | — | — | — | `views/match/types.ts` | 全领域类型 |

**重复度实测**（多个文件各写一遍）：

| 能力 | 出现处 |
| --- | --- |
| 3px 细滚动条 | 12 处（战绩页 3、设置页 3、排行榜 3、快照卡 3） |
| 按钮样式 | 4 套（设置页 `.ghost-btn`、快照卡 `.snap-primary/.snap-ghost/.snap-apply`、排行榜、战绩页） |
| 下拉/菜单 | 2 套（战绩页 `.hd-select`、设置页大区选择） |
| 弹窗壳 | 6 个（快照卡内各自写遮罩 + 卡片 + foot） |
| 空态 | 8 处文案 + 结构各自实现 |

## 二、目标目录规范

```
src/renderer/src/
  common/                     # 全局枚举 / 常量 / 纯函数（无 Vue 依赖）
    lol-settings/
      labels.ts               # 分区 + 键名中文表
      keybinds.ts             # 热键事件名 → 中文（正则规则）
      values.ts               # 值翻译：开关 / 画质 / 百分比 / 小数
    queues.ts                 # 队列 / 地图 / 标签
    platforms.ts              # 大区
    format.ts                 # 数字 / 时长 / 相对时间
    metrics.ts                # 玩家指标口径（从 playerSummary 拆出）

  components/                 # 通用组件（不含业务语义）
    AppIcon.vue
    Button.vue                # variant: primary | ghost | danger；size: sm | md
    IconButton.vue
    Modal.vue                 # Teleport + 遮罩 + 卡片 + 头/身/脚 slot
    Select.vue                # 下拉（含菜单、backdrop、右对齐）
    Tabs.vue / Segmented.vue
    Toggle.vue                # 开关
    Field.vue                 # label + 控件 + 说明
    Tooltip.vue
    EmptyState.vue            # 图标 + 标题 + 说明 + 动作
    StatusCard.vue
    ScrollArea.vue            # 3px 滚动条容器（统一 12 处）
    Avatar.vue / Chip.vue / Tag.vue / Badge.vue

  business/                   # 业务组件（按领域分）
    game-setting/
      SnapshotCard.vue        # 列表 + head
      SnapshotRow.vue
      SnapshotDetailDialog.vue
      SaveSnapshotDialog.vue
      ApplyConfirmDialog.vue
      ImportSnapshotDialog.vue
      ExportMenuDialog.vue
      VersionMismatchDialog.vue
      useSnapshots.ts         # 状态 + IPC（含 toPlain）
    record/  game/  rank/  champions/  automation/  overlay/  match/

  views/<page>/index.vue      # 只做组合，理想 ≤ 150 行
```

> 别名已经够用：`@renderer` → `src/renderer/src`，所以 `@renderer/business/game-setting/*`
> 和 `@renderer/common/*` 可以直接照你给的写法落地。

## 三、逐文件拆分方案

### 3.1 `views/settings/GameSettingsSnapshotCard.vue`（1621 → 8 个文件）

| 新文件 | 职责 | 预估 |
| --- | --- | --- |
| `business/game-setting/SnapshotCard.vue` | Head（导入/保存）+ 表头 + 列表 + Foot | ~170 |
| `business/game-setting/SnapshotRow.vue` | 单行（名称/自动标记/账号/时间/大小 + 三个按钮） | ~80 |
| `business/game-setting/SnapshotDetailDialog.vue` | Panel 3（对比表 + 重要项/其他项折叠） | ~180 |
| `business/game-setting/SaveSnapshotDialog.vue` | Panel 1（名称 + 4 组勾选） | ~110 |
| `business/game-setting/ApplyConfirmDialog.vue` | Panel 2（警示 + 三项摘要 + 立即生效说明） | ~90 |
| `business/game-setting/ImportSnapshotDialog.vue` | Panel 5（拖拽区 + 预览 + 保存为） | ~130 |
| `business/game-setting/ExportMenuDialog.vue` | Panel 6 左（3 个导出项） | ~55 |
| `business/game-setting/VersionMismatchDialog.vue` | Panel 6 右 | ~45 |
| `business/game-setting/useSnapshots.ts` | 列表/保存/应用/预览/导入/导出 + 弹窗开关状态 | ~220 |

顺带产出通用件：`components/Modal.vue`、`components/Button.vue`、`components/EmptyState.vue`、
`components/Select.vue`、`components/Toggle.vue`。

### 3.2 `views/settings/index.vue`（1239 → 9 个文件）

| 新文件 | 职责 | 预估 |
| --- | --- | --- |
| `views/settings/index.vue` | 只组合：未连接态 + 左栏 + 右栏 | ~110 |
| `views/settings/AppearanceCard.vue` | 主题 / 强调色 / 密度 / 窗口效果（4 组） | ~150 |
| `views/settings/GeneralCard.vue` | 开机自启 / 托盘 / 关窗 / 语言 | ~90 |
| `views/settings/OverlayCard.vue` | 悬浮小窗设置 | ~90 |
| `views/settings/AccountCard.vue` | 当前账号 + 大区 + 数据源 | ~80 |
| `views/settings/PermissionCard.vue` | LCU 连接 / 管理员权限 | ~60 |
| `views/settings/DataCacheCard.vue` | 缓存占用 / 更新策略 / 刷新间隔 | ~80 |
| `views/settings/AboutCard.vue` | 版本 / 链接 | ~50 |
| `views/settings/useSettingsPage.ts` | 平台分组、账号、缓存、版本、主题动作 | ~160 |

### 3.3 `views/record/index.vue`（2556 → 12 个文件）

| 新文件 | 职责 | 预估 |
| --- | --- | --- |
| `views/record/index.vue` | 组合：左栏（viewing 提示 + 资料卡 + 战绩区）+ 右栏 | ~140 |
| `business/record/ProfileCard.vue` | 头像 / 名字 / 标签 / 胜率环 / 双段位卡 | ~160 |
| `business/record/MatchSection.vue` | 标题栏 + 列表容器 + 分页 | ~120 |
| `business/record/MatchFilters.vue` | 队列下拉 / 筛选面板 / 每页 / 采集按钮 | ~150 |
| `business/record/RailChampions.vue` / `RailTeammates.vue` / `RailLpChart.vue` / `RailTabs.vue` | 右栏 4 张卡 | 各 60–110 |
| `business/record/useMatchList.ts` | 过滤 / 分页 / 详情缓存 / 重试 | ~260 |
| `business/record/useMatchRows.ts` | 行数据映射（技能/符文/伤害/参团/标签/roster） | ~180 |
| `business/record/useCollect.ts` | SGP 批量采集状态机 | ~130 |
| `business/record/usePlayerProfile.ts` | 资料卡数据 + 双段位 | ~120 |
| `business/record/useDevPreview.ts` | DEV 预览按钮 | ~50 |
| `views/record/MatchDetail.vue`（763）→ `match-detail/OverviewTab.vue` / `PlayersTab.vue` / `EventsTab.vue` / `TimelineTab.vue` + `useMatchDetailTabs.ts` | 四个 tab | 各 90–160 |

### 3.4 `views/rank/index.vue`（1262）与 `views/champions/index.vue`（1244）

| 原文件 | 新文件 |
| --- | --- |
| `rank/index.vue` | `index.vue`（~120）+ `rank/RankBoard.vue`（表头/表体/表脚，~140）+ `rank/RankRow.vue`（~70）+ `rank/RankFilters.vue`（~110）+ `rank/useApexBoard.ts`（数据/分页/合并档位，~220） |
| `champions/index.vue` | `index.vue`（~120）+ `champions/ChampionTable.vue`（~130）+ `champions/ChampionRow.vue`（~60）+ `champions/ChampionFilters.vue`（~120）+ `champions/StatCards.vue`（~80）+ `champions/useChampionTable.ts`（~180） |

两者还可共用新的 `components/Table.vue`（表头/行/脚三层 slot，对应设计稿的 TableHead/TableRow/TableFoot）。

### 3.5 `views/automation/index.vue`（931）与 `views/overlay/index.vue`（907）

| 原文件 | 新文件 |
| --- | --- |
| `automation/index.vue` | `index.vue`（~110）+ `automation/RuleGrid.vue`（~90）+ `automation/RuleCard.vue`（~110）+ `automation/ShortcutCard.vue`（~70）+ `automation/LogCard.vue`（~90）+ `automation/useAutomationPage.ts`（~180） |
| `overlay/index.vue` | `index.vue`（~100）+ `overlay/OverlayHeader.vue`（~90）+ `overlay/OverlayTabs.vue`（~60）+ `overlay/OverlayBody.vue`（~120）+ `overlay/useOverlay.ts`（~180） |

### 3.6 对局助手（`game/`）

| 原文件 | 新文件 |
| --- | --- |
| `game/index.vue`（629） | `index.vue`（~120）+ `game/PhaseBar.vue`（~90）+ `game/usePhaseBar.ts`（~80） |
| `game/TeamColumn.vue`（668） | `game/TeamBlock.vue`（~120）+ `game/TeamHead.vue`（~70）+ `game/PlayerCard.vue`（~110）+ `game/PlayerCardStats.vue`（~60）+ `game/PlayerCardHistory.vue`（~90）+ `game/PlayerCardTags.vue`（~80） |
| `components/ui/MatchRow.vue`（597） | `components/ui/match-row/MatchRowLeft.vue`（~110）+ `MatchRowMain.vue`（L1，~120）+ `MatchRowTags.vue`（~90）+ `MatchRowRoster.vue`（~80） |

### 3.7 组合式函数（逻辑层拆分）

| 原文件 | 新文件 |
| --- | --- |
| `match/useMatchDetail.ts`（1479） | `useMatchDetail.ts`（编排，~180）+ `match/detail/useGameData.ts`（加载/缓存 ~150）+ `useScoreboard.ts`（记分板 ~200）+ `useTimeline.ts`（~180）+ `useEvents.ts`（事件文案 ~180）+ `useObjectives.ts`（~120） |
| `game/useChampSelect.ts`（1355） | `useChampSelect.ts`（编排，~200）+ `champ-select/useStatic.ts`（ddragon ~120）+ `useLobby.ts`（~150）+ `usePlayers.ts`（含队伍摘要 ~220）+ `useBans.ts`（~90）+ `useTimer.ts`（计时/阶段 ~100）+ `useRunes.ts`（~120） |

### 3.8 全局枚举 / 常量 / 纯函数（`common/`）

| 原文件 | 新文件 |
| --- | --- |
| `views/settings/gameSettingsLabels.ts`（363） | `common/lol-settings/labels.ts` + `keybinds.ts` + `values.ts` |
| `constant/queues.ts`（354） | `common/queues.ts` + `common/maps.ts` |
| `views/game/playerSummary.ts`（374） | `common/metrics.ts`（指标口径）+ `business/game/playerTags.ts`（标签生成） |
| `types/lcu.ts`（398） | `types/lcu/{match,summoner,champ-select,gameflow,patch}.ts` |
| `views/match/types.ts`（307） | `views/match/types/{summary,builds,events,timeline}.ts` |
| `views/match/details-table/groups.ts`（414） | `details-table/groups/{team,player,damage,objectives}.ts` |

### 3.9 主进程（`src/main`）

| 原文件 | 新文件 |
| --- | --- |
| `utils/gameSettings.ts`（827） | `gameSettings/paths.ts` + `parse.ts` + `snapshot.ts` + `apply.ts` + `transfer.ts` + `index.ts` |
| `index.ts`（649，IPC 全在这） | `ipc/{window,settings,automation,overlay,gameSettings,dev}.ts`，`index.ts` 只做 `createWindow` + 注册 |
| `utils/lcu.ts`（382） | `lcu/credentials.ts` + `install-dir.ts` + `elevation.ts` |
| `utils/sgp.ts`（336） | `sgp/token.ts` + `request.ts` + `servers.ts` |
| `utils/automationEngine.ts`（436） | `automation/{engine,triggers,rules}.ts` |
| `stats/tencent101.ts`（662） | `stats/tencent/{summoner,rank,matches}.ts` |

## 四、通用组件抽取清单（先做，收益最大）

| 组件 | 替换掉 | 说明 |
| --- | --- | --- |
| `components/ScrollArea.vue`（或 `styles/scroll.css` 的 `.scroll-thin`） | 12 处重复的 `::-webkit-scrollbar` 三段样式 | 3px、槽 `bg-panel`、thumb `text-muted` |
| `components/Button.vue` | 4 套按钮样式 | `variant=primary/ghost/danger`、`size=sm/md`、`disabled`、`icon` slot |
| `components/Modal.vue` | 6 个弹窗自写的遮罩 + 卡片 + foot | props: `open/title/subtitle/width`，slots: `head/body/foot`，`Teleport` 内置 |
| `components/Select.vue` | 战绩页 `.hd-select`、设置页大区选择 | `options/modelValue/align`，含 backdrop 与点击外部关闭 |
| `components/EmptyState.vue` | 8 处空态 | `icon/title/desc` + `actions` slot |
| `components/Table.vue` | 排行榜 / 英雄数据 / 出装 / 事件表 | 对应设计稿 `TableHead/TableRow/TableFoot` |
| `components/Toggle.vue` / `Field.vue` / `Tooltip.vue` | 设置页 / 自动化页的开关行 | 统一 24×13 开关与 label 排版 |

## 五、执行顺序与验收

| 批次 | 内容 | 验收 |
| --- | --- | --- |
| **P0**（通用件） | `ScrollArea` / `Button` / `Modal` / `Select` / `EmptyState` | 先在 1 个页面接入，`typecheck` + `build` + 截图对比 |
| **P1**（快照卡） | 3.1 的 8 个文件 + 通用件接入 | 逐弹窗截图（保存/确认/详情/导入/导出/版本），行数 ≤ 300 |
| **P2**（设置页） | 3.2 的 9 个文件 | 设置页截图对比，卡片外观与现版本一致 |
| **P3**（战绩页） | 3.3 的 12 个文件 + `Table` | 列表滚动/筛选/分页/详情缓存全回归 |
| **P4**（排行榜 / 英雄数据 / 自动化 / 小窗） | 3.4–3.5 | 各页截图 + 分页/滚动 |
| **P5**（对局助手 + MatchRow） | 3.6 | 选人页截图，10 张卡与 roster 不变 |
| **P6**（组合式函数） | 3.7 | 只动逻辑，页面行为不变；`verify-*` 脚本全绿 |
| **P7**（common / main） | 3.8–3.9 | 纯搬迁，`typecheck` + 启动一次确认 IPC 正常 |

**纪律**：一次只拆一个文件 → 跑 `npm run typecheck && npm run lint && npm run build` →
截图对比 → 单独提交（`refactor(xxx): 拆分 …`）。不改变任何 DOM 结构与样式，纯搬运。

## 六、预期收益

| 指标 | 现在 | 拆分后 |
| --- | --- | --- |
| 超过 300 行的 `.vue` | 15 个 | **0 个** |
| 最大 `.vue` | 2556 行 | ~180 行 |
| 按钮/弹窗/滚动条实现 | 4 / 6 / 12 处 | 各 1 处（通用组件） |
| 新增通用组件 | 0 | ~12 个 |
| 逻辑复用 | 组合式函数 2 个巨型 | 12 个单一职责组合式函数 |
