# 设计稿 vs 实现：逐屏状态与已知差异

对照对象：`DESIGN/kata-helper.pen`（**33 个顶层节点 / 32 屏**，2026-10-16 工作区版本）
与本项目 `src/renderer/src/views/**` 的当前实现。

**当前状态：设计稿 32 屏里，30 屏已实现并逐屏验证过；2 屏是「示意/开发参照」不单独实现。**
剩下能做的只有「需要真实对局上下文」的 4 项（见第 12 节）。
（`ScWKM` 小窗悬浮示意 = 用真实小窗覆盖客户端的效果图；`Hx1Fl` 详尽全部展开长页 = 把 5 个 tab 摊平放一页的开发参照）。
下面第 7 节是切片记录，第 9 节是已知差异与欠账。

- 设计稿结构自查工具：[`DESIGN/pen-survey.cjs`](../DESIGN/pen-survey.cjs)
  （`node DESIGN/pen-survey.cjs` 列所有屏；`--content N` 看模块骨架；`--node 名字 N` 看某个组件的结构+文案）
- 真实渲染回归：`scripts/verify-panel.mjs`（对局 5 tab）、`verify-overlay.mjs`（悬浮小窗）、
  `verify-collect.mjs`（采集模式）、`verify-themes.mjs`（5 套主题）、`verify-pages.mjs`（6 个主页面截图）
- 可借的实现：`E:\code3\LeagueAkari`（下面第 5 节列了具体文件）

---

## 0. 结论：四块新工作 + 一堆屏的细化

| # | 变化 | 现状 | 影响 |
| --- | --- | --- | --- |
| **A** | **对局详情从独立页 → 战绩列表里的内联展开面板**，tab 从 3 个 → **5 个**（概览 / 构建 / 事件 / 时间线 / 详尽） | 内联面板=`views/record/MatchDetail.vue`（无 tab）；独立页 `/match/:gameId` 有 3 个 tab | 一次结构性重构，现有组件大半能复用 |
| **B** | **「详尽」tab：230 项 / 17 组统计表 + Akari Score** | 完全没有 | 就是 LeagueAkari 的 details-table，可直接移植 |
| **C** | **440 宽的悬浮小窗**（标题栏带置顶/最小化/关闭，两 tab：符文推荐 / 推荐出装），覆盖在客户端上 | 完全没有 | 新增一个 Electron 窗口 + 复用「对局助手」两个卡片 |
| **D** | **数据层要接 SGP**：构建（加点/出装顺序）、详尽（156 字段）、时间线的伤害曲线 | 只有 LCU | 见 [docs/sgp-data-source.md](sgp-data-source.md) |

另外：**状态/采集模式板**（`zRdg0`：采集横幅 + 禁用工具栏 + 加载中 + 暂无战绩）、**详尽长页**（`Hx1Fl`，1440×5916，把 5 个 tab 全展开）、主题多一档（设计里 战绩查询 有 **5 套**：默认 / 浅色 / 红刃壁纸 / 暗金 / 赤刃；项目现在只有 dark/light/blade）。

---

## 1. 屏对照表

| 设计屏 | id | 尺寸 | 实现 | 状态 |
| --- | --- | --- | --- | --- |
| Components（组件库） | `pyCjm` | 1200×340 | — | 参考用 |
| 战绩查询 · 个人主页（+浅色/红刃/暗金/赤刃） | `LxJCu` `PFQPi` `kFiGc` `MhlZM` `xEBSa` | 1440×900 | `views/record/index.vue` | ⚠️ 内联详情无 tab；缺红刃/暗金主题 |
| 对局助手 · 选人阶段（+浅色/赤刃） | `t2SWjR` `srfor` `FdsFG` | 1440×900 | `views/game/*` | ✅ 基本齐 |
| 英雄数据 · 版本梯队 | `xe5FS` `w84sxp` `QCDDF` | 1440×900 | `views/champions/index.vue` | ✅ |
| 排行榜 · 巅峰榜单 | `BeeuC` `Gy2Mu` `VLaxp` | 1440×900 | `views/rank/index.vue` | ✅ |
| 自动化 · 客户端助手 | `W5BT9` `VDFRj` `m7MIwd` | 1440×900 | `views/automation/*` | ✅ |
| 设置 · 偏好与外观 | `GcLkK` `cFF9a` `YTpuS` | 1440×900 | `views/settings/index.vue` | ✅ |
| 战绩查询 · 对局展开 · **概览** | `i7WJ81` | 1440×900 | 内联 `MatchDetail.vue` | ⚠️ 布局要按新设计重排 |
| 战绩查询 · 对局展开 · **构建** | `d0Ve37` | 1440×900 | — | ❌ 新 |
| 战绩查询 · 对局展开 · **事件** | `z56QY8` | 1440×900 | 独立页 `EventFeed.vue` | ⚠️ 要迁进内联 tab 并改样式 |
| 战绩查询 · 对局展开 · **时间线** | `gSxRz` | 1440×900 | 独立页 `TimelineTab.vue`+`GoldCurve.vue` | ⚠️ 同上 + 多数据类型 |
| 战绩查询 · 对局展开 · **详尽** | `ILtsw` | 1440×900 | — | ❌ 新 |
| 详尽 · 全部展开（长页） | `Hx1Fl` | 1440×**5916** | — | ❌ 新（开发参照，可不单独路由） |
| 状态设计 · 加载/空/错误/未连接 | `D6h8C` | 1460×654 | `components/ui/StatusCard.vue` | ⚠️ 设计板示例，未接进各页 |
| 小窗 · 符文与出装 | `cffUE` | 440×? | — | ❌ 新 |
| 小窗 · 推荐出装 | `Nnhun` | 440×? | — | ❌ 新 |
| 小窗悬浮示意 · 覆盖在客户端上 | `ScWKM` | 440×? | — | 示意，不用实现 |
| 战绩列表 · 状态与采集模式 | `zRdg0` | 1000×? | — | ❌ 新 |

---

## 2. A：内联 5-tab 详情

设计稿里 `MatchDetail` 的结构（`i7WJ81`/`d0Ve37`/`z56QY8`/`gSxRz`/`ILtsw` 五屏只在 `TabBar` 下面不同）：

```
MatchSection
├── MatchHeader（TitleCol / QueueSel / FilterBtn / PageSize / Pager）
├── MatchRow 1（展开态）
│   └── MatchDetail
│       ├── TabBar（5 个 tab，高 32）
│       └── 概览 Body | TabBuilds | TabEvents | TabTimeline | TabDetail
├── MatchRow 2/3…（折叠态）
```

| tab | 内容（来自设计稿结构） | 数据 |
| --- | --- | --- |
| **概览** | 蓝/红双方各一组：`TeamHead`（胜负 / 团队 31-24-58 / 总经济 62.4K / 禁用 + More）→ `Objectives`（战略点 6 个数字 + "先拿：防御塔·巨龙"）→ 5×`PlayerRow`（头像 + 配置 + 名字 / KDA 104px + "参团 45%" / 伤害双条 188px / 补刀 64px / 经济 74px …） | LCU ✅ |
| **构建** | `PlayerPicker`（"本人" + 选中玩家 "Hide on bush · 劫 · 中路"）→ `SkillSection`（"技能构建" + "R › Q › E › W · 15 级满" + 1..N 级 `Sq` 方块）→ 出装（同屏下半） | **SGP**（加点/购买顺序） |
| **事件** | 时间轴：`Anchor`("00:00:000" 开始游戏) + `Event`（时间 / Rail / KillChip / 助攻头像 / 名字 / Tags） | LCU ✅（Tags 需推算） |
| **时间线** | `Chart`（金币曲线，团队总金币 + 蓝红图例 + "+4,320" + 0~30 分轴）+ `Side` 200px 数据类型（金币/补刀/经验/**已造成英雄伤害**） | 前 3 种 LCU ✅；伤害需 **SGP** |
| **详尽** | `TableHead`（"统计项（共 230 项 · 17 组）"+ 10 列玩家）+ `GroupHead`/`R` 行 | **SGP + LCU 合并** + Akari Score |

---

## 3. B：「详尽」= LeagueAkari 的 details-table（可直接移植）

设计稿的分组名和 Akari 的分组**完全一致**，17 组（`ignored` 不计）：

```
combat-stats(18) · akari(1) · damage(19) · cc(8) · vision · buildings · economy
healing · pings · combat-advanced · objectives · statistics · abilities
survival-skills · teamfight · game-state · misc
```

要移植的东西（第 5 节有路径与体积）：

1. `groups.ts`（19.5 KB）—— 17 组的字段定义（key、i18n、render 类型）
2. `renderers.tsx`（8.4 KB）—— 数值/百分比/时长/图标等渲染器（我们是 Vue，要改写）
3. `raw-details.ts`（3.3 KB）—— 把「LCU 或 SGP 的对局对象」摊平成表格行
4. Akari Score：`analysis/akari.ts`（2~3 KB）+ 9 个分项权重（kda/winRate/damage/damageTaken/healing/cs/gold/participation/vision）

> 注意：设计稿里 Akari Score 一行显示 10 个玩家的分数（7.87 / 15.04 / 10.94 …），
> 说明它是**单局内跨玩家标准化**后的分数，不是固定上限。移植时要按 Akari 的口径算，别自己发明。

---

## 4. C：悬浮小窗（新窗口）

```
TitleBar 42px（英雄 chip + PinBtn 置顶 / MinBtn / CloseBtn）
Body
├── Tabs 34px（符文推荐 / 推荐出装）
├── RunePanel（Preview: Head/Tree/Rates + RuneList: 6×RuneOption(48)）
└──（推荐出装 tab 同构，对应 `Nnhun`）
```

实现要点：
- 新 `BrowserWindow`（440 宽、无边框、`alwaysOnTop` 可切、无任务栏图标、`skipTaskbar`），路由 `/overlay`
- 内容复用 `views/game/ChampionPanel.vue` 的「推荐符文 / 推荐出装」两块（数据源已经是 101 官方站）
- 数据：LCU `champ-select/v1/session`（当前英雄）→ 101 站推荐（`tencent101.ts` 已有）
- 触发：选人阶段自动弹 / 手动开（设置页给开关）

---

## 5. 可以借的 LeagueAkari 实现

| 用途 | 文件 | 体积 |
| --- | --- | --- |
| 详尽表：分组定义（17 组 230 项） | `src/renderer-shared/components/match-card/utils/details-table/groups.ts` | 19.5 KB |
| 详尽表：渲染器（数值/百分比/时长…） | `…/details-table/renderers.tsx` | 8.4 KB |
| 详尽表：把对局摊平成行 | `…/details-table/raw-details.ts` | 3.3 KB |
| Akari Score 算法 | `src/shared/data-adapter/analysis/akari.ts` | 2~3 KB |
| Akari Score 分项与上限 | `src/renderer-shared/components/akari-score/score-breakdown.ts` | 2.5 KB |
| SGP 客户端（token→host、Bearer、重试） | `src/main/shards/sgp/http-client-controller.ts` | 4.0 KB |
| SGP 端点定义（9 个） | `src/shared/http-api-axios-helper/sgp/*.ts` | ~8 KB |
| SGP 服务器表（国服 8 + 国际服） | `src/main/shards/akari-api/builtin.ts` | — |
| SGP 响应类型（match-history 880 行） | `src/shared/types/sgp/*.ts` | 大，按需抄子集 |
| 小窗/悬浮面板参考 | `src/renderer/src-ongoing-game-window/**`、`renderer-shared/components/ongoing-game-panel/**` | — |

---

## 6. 数据缺口

| 功能 | 需要的数据 | LCU | SGP |
| --- | --- | --- | --- |
| 概览 tab | 双方统计 / 禁用 / 战略点 / 每人 KDA·伤害·补刀·经济 | ✅ `games/{gameId}`（118 字段） | ✅（156 字段，更全） |
| 构建 tab · 技能加点顺序 | `SKILL_LEVEL_UP` 事件 | ❌ 没有 | ✅ 154 条/局 |
| 构建 tab · 出装顺序与时间 | `ITEM_PURCHASED` 事件 | ❌ 没有 | ✅ 219 条/局（含 ITEM_SOLD/UNDO） |
| 事件 tab | `CHAMPION_KILL`/`BUILDING_KILL`/`ELITE_MONSTER_KILL` | ✅ 3 种 | ✅ 17 种（多了镀层/视野/龙魂） |
| 时间线 tab · 金币/补刀/经验 | 每分钟帧 | ✅ | ✅ |
| 时间线 tab · 已造成英雄伤害 | 每分钟 `damageStats` | ❌ | ✅ |
| 详尽 tab · 230 项 | LCU `stats`(118) + SGP participant(156) 合并 + Akari Score | 部分 | ✅ |
| 详尽 tab · Akari Score | 算法移植（单局内跨玩家标准化） | 需要 stats | 需要 stats |

结论：**A/C 可以先做（不依赖 SGP），B 和 构建 tab 必须先把 SGP 数据层接上。**

---

## 7. 实施切片（已全部落地）

| 切片 | 内容 | 验收 | 状态 |
| --- | --- | --- | --- |
| **S1** | SGP 数据层：主进程 client（token→host / Bearer / `net.fetch` / 重试）+ region 判定 + IPC + 渲染层 api | 能拉到任意玩家 SUMMARY 与一局 DETAILS 并打印关键字段 | ✅ 已落地（提交 `35bae1d`，本机实测 200） |
| **S2** | 内联 MatchDetail 改 **5-tab 骨架** + 概览 tab 按新设计重排 | 战绩页点开一局能看到 5 个 tab，概览排版与设计一致 | ✅ 已落地（`7021323`，CDP 验证 5 tab/2 队/10 行/6 战略点） |
| **S3** | 构建 tab（加点顺序 + 出装顺序 + PlayerPicker） | 10 个玩家可切换，加点 1–18 级方块与设计一致 | ✅ 已落地（`SKILL_LEVEL_UP`/`ITEM_PURCHASED` 真实数据，切换玩家正常） |
| **S4** | 事件 tab + 时间线 tab 迁移与增强（4 种数据类型） | 与设计一致，伤害曲线有数据 | ✅ 已落地（`e0861e6` 时间线 5 种数据类型真折线；`445a3fe` 事件标签） |
| **S5** | 详尽 tab（17 组 230 项 + Akari Score） | 表格能滚动、分组正确、分数与 Akari 口径一致 | ✅ 已落地（`396c06b`，实测 234 项 / 17 组，无数据行仅 3/234） |
| **S6** | 悬浮小窗（新窗口 + 两 tab + 置顶/最小化/关闭 + 选人自动弹） | 选人时弹出 440 宽小窗，能切两 tab | ✅ 已落地（`8ce8264` 窗口与两 tab；`7ae79ad` 选人自动开关 + 设置页开关，8/8 判定用例） |
| **S7a** | 主题补齐（红刃壁纸 / 暗金） | 5 套配色都能切、计算值正确 | ✅ 已落地（`83fb910`，getComputedStyle 逐套实测 + 截图） |
| **S7b** | 状态板 `D6h8C` + 采集模式 `zRdg0` | 4 种状态与采集横幅真实出现 | ✅ 状态四态早已在 `StatusCard`；采集模式 `1f07d8b`（SGP 扫 705 场 + 客户端分页） |
| **S8** | 收尾：下线独立详情页 + 逐屏回归 + 本文档 | 6 页正常、无死路由 | ✅ `d02f53b`（删 1845 行；6 页截图回归） |

> 回归方式：`npm run dev -- --remoteDebuggingPort 9333`，然后按需跑
> `scripts/verify-panel.mjs` / `verify-overlay.mjs` / `verify-collect.mjs` / `verify-themes.mjs` / `verify-pages.mjs`。

每个切片完成后：`npm run typecheck` + `npm run build` 必过；涉及数据的上机验证（客户端开着）。

---

## 8. 相关文档

- SGP 能不能用、怎么接：[`docs/sgp-data-source.md`](sgp-data-source.md)
- LCU 时间轴（事件 tab / 时间线 tab 的数据源）：[`docs/lcu-game-timeline-api.md`](lcu-game-timeline-api.md)
- 图片资源与技能图标：[`docs/image-resources.md`](image-resources.md)
- 设计变更历史（设计师视角）：[`DESIGN/todo.md`](../DESIGN/todo.md)

---

## 9. 已知差异与欠账

### 9.1 有意不实现（设计稿里是示意 / 参照）

| 项 | 原因 |
| --- | --- |
| `ScWKM` 小窗悬浮示意 | 它是「小窗盖在客户端上」的效果图，真实小窗已经实现，不需要再做一个静态屏 |
| `Hx1Fl` 详尽·全部展开（1440×5916 长页） | 把 5 个 tab 摊平放一页的开发参照；真实交互是内联 5 tab |
| `Components`（`pyCjm` 组件库） | 设计系统的组件总览，不是应用页面 |
| ~~设置页的系统开关~~ | 已在 `9b7baf1` 真正实现（托盘 / 关闭行为 / 登录项 / 窗口材质 / 界面密度），不再是欠账 |

### 9.2 已知功能欠账

| 项 | 现状 | 影响 |
| --- | --- | --- |
| 设置页「界面语言」 | 项目只有中文，明确标注「多语言尚未接入」，选项收成一项 | 只有中文；不做假切换 |
| 自动化 3 条规则未接入 | 换位（**实测这些路径不存在**）/ 发文案（端点存在，需会话发现，未做）/ 关客户端（要杀进程，不做） | 5/8 条真实可用（含点赞），其余明确标注 |
| 对局助手玩家卡的视觉 | 五段式结构已实现（`1d6e32f`），数据层用真实 20 局验证过；但**卡片本身还没在真实选人里看过** | 需要排一局才能确认最终观感 |
| 采集模式的「采集 300/页」 | 实际按 **100 场/页** 客户端分页 | SGP 单次上限 100，300 需要三次请求；页码语义一致，只是每页条数不同 |
| 「选人自动弹窗」实机验证 | 判定逻辑 8/8 用例通过，但**没在真实选人阶段跑过**（要排队） | 逻辑正确性有保障，端到端仍未验证 |
| 小窗的「应用符文」 | 已实现（LCU `/lol-perks/v1/pages`），但**没实际写入过客户端** | 可能踩到「自定义符文页已满」等边界 |
| SGP 的 `timeEnemySpentControlled` | 语义未验证（值和游戏时长对不上），**没有用于任何计算** | 无 |

### 9.3 代码层的欠账（不影响界面）

| 项 | 说明 |
| --- | --- |
| `views/match/useMatchDetail.ts` 里还有一批旧独立详情页专用的 computed | `laneRows` / `runeRows` / `myPerformance` / `teamCompare` / `damageSummary` / `buildRows` / `goldCurve` 等，独立页下线（`d02f53b`）后**没有 UI 再用**，但仍在文件里。**清理尝试过两次都因区间定位出错而回滚**（1478 行的文件、删 200+ 行、没有可靠的自动手段），建议下次做时先把它拆成几个小文件再删 |
| `views/match/mock.ts` 的 `RATING_MOCK` / `PERCENTILE_NOTE_MOCK` / `SKILL_ORDER_MOCK` / `SKILL_TONES` | 同上，都是给旧页用的假数据；现在不会渲染出来 |
| ~~`NODE_TLS_REJECT_UNAUTHORIZED = '0'`~~ | 已改为只对指向本机的请求挂 `rejectUnauthorized: false` 的 agent（`lcuHttpsAgent`），外网请求恢复校验 |

> 这三项都属于「删掉更干净、但不影响任何界面」的清理，需要时再动（`useMatchDetail.ts` 有 56 KB，动它得连带回归 5 个 tab）。

---

## 10. 逐屏一致度（可复算）

`node scripts/audit-design-parity.mjs` 会把设计稿每屏的 **UI 文案**（剔除假数据/数字/时间）抽出来，
和实际渲染文本逐条对照。最近一次结果：

| 屏 | 设计 UI 文案 | 命中 | 覆盖率 | 备注 |
| --- | --- | --- | --- | --- |
| 设置 | 50 | 45 | **90%** | |
| 自动化 | 38 | 31 | **82%** | 已补「运行中」状态与「导出/导入配置」 |
| 战绩查询 | 27 | 18 | **67%** | 已补筛选/每页条数/翻页；更新提示文案口径不同 |
| 对局展开·概览 | 49 | 30 | **61%** | 设计稿含大量假数据行 |
| 排行榜 | 41 | 24 | **59%** | 设计稿写「每小时更新」，我们按事实写「客户端实时」（审计是整串匹配，故不计命中）；其余是假名字 |
| 英雄数据 | 40 | 23 | **57%** | 已补「搜索英雄名称」；数据源/更新提示文案不同 |
| 对局助手 | 60 | 6 | **10%** | **当前不在选人，整页是空状态** —— 这条只有选人时才有意义 |
| 小窗 | 12 | — | 另测 | 独立窗口，用 `scripts/verify-overlay.mjs` |

合计 305 条命中 178 条（58%）；剩下的差异多数是「实现用真实数据/不同文案」，不是缺功能。
想要看具体缺哪些，加 `--verbose`。
---

## 11. 验证套件（`scripts/`，都能复跑）

先起 dev：`npm run dev -- --remoteDebuggingPort 9333`，然后按需跑：

| 脚本 | 验的是什么 | 最近一次结果 |
| --- | --- | --- |
| `verify-pages.mjs` | 6 个主页面能否正常渲染 | 6/6 ok（战绩 21 行、其余页面结构正常） |
| `verify-panel.mjs` | 内联对局面板 5 个 tab | 5 tab；事件 86 行 + 标签（一血/双杀×7/团灭）；时间线 5 种数据类型 |
| `verify-collect.mjs` | 采集模式（SGP 扫历史） | 705 场、1/8 → 2/8 页、回常规页 21 行 |
| `verify-overlay.mjs` | 悬浮小窗 | 440×600；远古巫灵 · 巫术；12 套符文；置顶/关闭 OK |
| `verify-overlay-logic.mjs` | 选人自动开关的判定逻辑 | 8/8 用例 |
| `verify-player-summary.mjs` | 玩家卡数据层（真实 20 局） | ok；35% / KDA 2.01 / Akari 5.07 / 近 5 局 W L L L W |
| `verify-settings.mjs` | 设置页系统开关 | 托盘 on/off；密度 8px→4px 且真实生效；落盘 |
| `verify-themes.mjs` | 5 套主题计算值 | dark/light/blade/ember/gold 强调色与壁纸标记全部正确 |
| `verify-automation.mjs` | 自动化引擎 | running=true；implemented 6 条；automation.json 落盘 |
| `verify-automation-page.mjs` | 自动化页与主进程联动 | 点开关 → 主进程状态变化；未接入的 4 条 disabled |
| `verify-back-to-top.mjs` | 滚动到顶部浮标 | 顶部隐藏 → 滚 1200px 出现 → 点击归零 |
| `verify-champion-search.mjs` | 英雄搜索 | 21→1 行（安妮）→ 清空恢复 |
| `audit-design-parity.mjs` | 逐屏文案一致度 | 见第 10 节 |
| `probe-lcu-endpoints.cjs` | LCU 端点是否存在（实证） | honor 系 200/405、champ-select swap 系 Invalid URI format |

> 自动化引擎、托盘、主题、采集、翻页这些**都会改本机状态**，脚本跑完会尽量还原
> （开关回默认、清掉临时收藏夹文件、`git status` 保持干净）。

## 12. 还剩什么（需要「真实游戏上下文」才能动的）

下面这些**代码已经写完、端点也已实证**，但只在没有对局的环境里验证过：

1. 选人阶段的**玩家卡真实观感**（双段位/KDA/Akari/英雄池/近 5 局）—— 需要排一局
2. **自动禁用 / 自动选择 / 自动导入符文 / 自动发文案** 四条规则的真实触发 —— 需要进选人
3. **对局结束自动点赞** —— 需要打完一局到结算界面
4. **小窗「应用这套符文」** —— 会真的写客户端的符文页，需你授权

只要排一局（甚至自定义/人机），上面 1~3 就能一次验完；4 只需要你在小窗里点一次。
---

## 13. 「假设排一局」验证：符文链路（2026-10-17）

设计稿的对局助手/小窗部分需要选人上下文，但**符文应用不需要**。按「拿一局真实对局当样本」的
思路把这条链路端到端验了一遍（`scripts/verify-rune-apply.mjs`，含备份与还原），抓到两个真 bug：

| bug | 现象 | 根因 | 修法 |
| --- | --- | --- | --- |
| IPC 克隆 | 点「应用这套符文」→ `导入失败：An object could not be cloned.` | 把 `ref` 包出来的 `perkIds`（Proxy）直接丢给 `ipcRenderer.invoke`，结构化克隆不收 Proxy | `utils/request.ts` 的 `lcuConfig` 统一 JSON 往返摊平 |
| 分路别名 | 小窗「国服策略接口返回空数据」 | 101 站点只认 `MIDDLE/BOTTOM/SUPPORT`，而 LCU 传的是 `middle/bottom/utility` | `LANE_ALIASES` 归一 + 5 分路逐个兜底 |

实测结果（9/9 项通过）：小窗拿到 12 套方案 → 点应用 → LCU 读回
「卡特助手 · 远古巫灵」主 8200/副 8000/基石 奥术彗星/9 符文 → 还原后与原页逐字段一致。

> 结论：**符文这条链路现在是真的通的**（此前从未成功过）。剩下真正需要排一局的只有
> 选人阶段的玩家卡观感，以及自动禁用/选择/发文案/点赞四条规则的实时触发。
---

## 14. 临时预览：用真实对局核对玩家卡（2026-10-17）

选人会话拿不到，但**对局记录里有 10 个真实玩家**。做法：临时把 `App.vue` 指向一个预览组件，
用它把一局真实排位（gameId `11381206798`，队列 420）的 10 人喂给**真实的 `TeamColumn`**，
截图核对后立刻还原（预览文件不入库）。

数据来源：`/lol-match-history/v1/games/{gameId}`（10 人 + 分路）、
`getBulkTiers`（单双排 + 灵活组排两个队列）、每人 SGP 近 20 局 → `summarizePlayer`。

**结果：10/10 张卡五段齐全**（真实数据）：

| 玩家 | 双段位 | 胜率 | KDA | 位置 | Akari | 近 5 局 |
| --- | --- | --- | --- | --- | --- | --- |
| 沪上柳叶刀 | 铂金 II / 铂金 III | 30% | 2.37 | 打野 | 4.69 | LLLLW |
| 凛冬戚戚 | 铂金 II / 翡翠 I | 40% | 3.25 | 打野 | 5.72 | WWWLL |
| 武状元 | 铂金 III / 黑铁 I | 60% | 2.41 | 中路 | 6.00 | LWWWL |
| 暴龙战士 | 铂金 II / 青铜 II | 55% | 2.98 | 下路 | 5.97 | LWWWL |
| 逍遥墨然 | 铂金 II / 青铜 I | 60% | 2.28 | 下路 | 5.63 | LWLWL |
| 霞影缭乱舞潜龙 | 铂金 II / 翡翠 I | 60% | 3.69 | 打野 | 6.57 | WLWWW |
| 瑜然夏慕尧 | 铂金 I / 铂金 II | 45% | 2.45 | 打野 | 6.74 | LWLWW |
| 晴天i丶 | 铂金 III / 未定级 | 40% | 2.57 | 中路 | 5.46 | WWLLW |
| 每天饮水小助手 | 铂金 II / 未定级 | 65% | 2.23 | 打野 | 6.55 | WLWWL |
| 夏福涛（本人） | 铂金 III / 未定级 | 35% | 2.01 | 下路 | 5.07 | WLLLW |

英雄池每张卡 3 个真实英雄图标、近 5 局 5 个胜负点都在位。
本人那行与 `verify-player-summary.mjs` 独立算出的 35% / 2.01 / 5.07 **完全一致**（交叉校验通过）。

**踩到的坑（记下来免得再踩）**：图标版本号不能用 LCU 的 `/lol-patch/v1/game-version`
（国服给 `16.20.1`，ddragon 上没有这个版本 → 全部 champion 图标 403/404），
必须用 ddragon 自己的 `/api/versions.json[0]`。预览里一开始就是被这个坑住，图标全空。
---

## 15. 对局助手（赤刃 FdsFG）重排 + DEV 预览通道

### 设计稿几何（`DESIGN/kata-helper.pen` 直接量出来的）

```
Content = MatchStatus(QueueCol + Steps×4 + Timer)
        + TeamsRow(蓝色方 + 红色方，各 Head + Wall)
        + BottomRow(CompositionCard 120 + PredictionCard 400×120)
TopBar  = PhaseChip + Spacer + AutoToggle
```

**关键结论：这一屏没有中间「我的选择」列** —— 赤刃把符文/出装搬到了悬浮小窗（`cffUE`）。
我们之前做成了三列（蓝 | 我的选择 | 红），这就是「完全不一致」的根源。

### 改成两列后

- `.teams` 用 `grid-template-columns: 1fr 1fr`，一列 5 张卡放不下 → 两列各自滚动
- 卡片变宽，五段（CHeader/CStats/CTags/CChamps/CMatchHistory）才放得开
- `views/game/ChampionPanel.vue` 删除（页面不再用，等价内容在小窗里）

### 顺带修掉的真 bug

`1d6e32f` 加玩家卡时，`PlayerView` 的 `summary` / `flexRank` **没有真正写进映射**
（当时的批量替换静默失败，只验证了类型没报错）。后果是真实页面上卡片永远
「胜率 — / KDA — / Akari —」、只有一行段位、没有英雄池和近 5 局 ——
**只有临时预览能显示**，因为预览自己拼了 PlayerView。这轮补上并加断言。

### DEV 预览通道（不需要真排队）

| 项 | 做法 |
| --- | --- |
| 开关 | 主进程读 `KATA_DEV_PREVIEW=1`，IPC `dev:flags` 暴露 |
| 入口 | 战绩页每条对局右侧出现「看对局助手」→ `/game?preview=<gameId>` |
| 会话 | `views/game/devSession.ts` 用对局记录造选人会话（真实 puuid/召唤师 id/分路/禁用），注入 `useSessionPreview()` |
| 真实度 | 页面其余逻辑全走真实路径：批量段位 + 每人 SGP 近 20 局 + 阵容/预测计算 |
| 生产影响 | 没设环境变量时按钮不渲染、预览分支直接 return |

启动方式：`KATA_DEV_PREVIEW=1 npm run dev -- --remoteDebuggingPort 9333`

实测（gameId `11381206798`）：四步条停在「选用英雄」、计时 18 秒、双方禁用 5/10、
10 张卡五段齐全（首卡 铂金 II/翡翠 I · 60% · KDA 3.69 · 打野 · Akari 6.57 · 1 连胜 · 20 场 12W）·
底部阵容分析 + 段位对比正常。
---

## 16. 对局助手（赤刃）重排 v2：队伍横排 5 卡

第 15 节我读错了排列方向（`TeamsRow.layout = "vertical"`，`Wall` 才是横向），做成了「左右两列竖堆」。
这轮按 .pen 的实测几何重做：

| 层 | 设计稿 | 实现 |
| --- | --- | --- |
| Content | vertical gap16 pad24，内容 1060 > 可视 788 | ✓ 整页滚动 |
| TeamsRow | **vertical**：蓝队一块、红队一块 | ✓ |
| 队伍块 | 玻璃卡 radius18 pad18 blur | ✓ `#0b0e149e` + `backdrop-filter: blur(18px)` |
| Head(34) | Bar + 队名 + 胜率 + 竖线 + 队均KDA + 标签 + 弹簧 + 已禁用N/10 | ✓（队均胜率/KDA 由 `teamSummary()` 算） |
| Wall | **horizontal gap10**，5 张卡 | ✓ `grid-template-columns: repeat(5, 1fr)` |
| Card | 220×**289**，五段 48/40/22/44/88 | ✓ 高度写死 289 |
| CHeader | 头像40 + 角标 + 名字 + ⋯ + 两行段位 | ✓（角标暂用选人顺序，见差异 4） |
| CStats | 胜率 / KDA / 位置 / **Akari 0~100** | ✓ `akariPercent = total/17*100` |
| CTags | 自己 / 小队 / 连胜 / Akari | ✓ |
| CChamps | 3 × 22×22 | ✓ |
| CMatchHistory | **最近 3 局明细**（英雄+队列+胜负+KDA） | ✓ `recentMatches` 新增到 `playerSummary` |
| 卡片描边 | 开黑分组色（A青/B蓝/C绿/无组默认） | ✓ `PlayerView.strokeColor` |

### 仍存在差异（有意或待定）

1. 阵容卡：设计稿「物理/魔法/真实 三列 + 控制能力/团战能力」，实现是物理/魔法两列 + 定位人数
   （真实伤害缺逐英雄数据源）
2. 预测卡：设计稿「对局预测 54%:46%」，实现是「段位对比」（拒绝编造胜率）
3. 顶栏多「悬浮小窗」按钮（设计稿靠全局热键，我们还没注册热键，需要入口）
4. 头像角标 = 选人顺序；设计稿 = 英雄等级（缺别人的熟练度）
5. ⋯ 按钮 = 复制召唤师名字（设计稿未定义行为）

### 顺带修的真 bug

`devSessionFromGame` 换位时没重编号 cellId（选人语义：我方 0..4 / 对方 5..9，
`isMe` 判定就是 `cellId === localPlayerCellId`），导致「自己」高亮落到对面第 5 人。
已改为统一重编号，实测正确落在本人卡上。

### 侧栏

设计稿那行是「符文中 · 自动导入已开启」→ 改成读自动化状态（总开关 + 自动导入符文开着才显示），
否则退回 LCU 端口。
### 第 16 节补充（按反馈调整）

1. **删除**阵容分析卡、段位对比卡（`BottomRow` 整块）。
   `composition` / `prediction` 仍在 composable 里计算但页面不渲染，属于可清理的死数据。
2. **CStats 改成设计稿样式**：`bg-panel` 面板 + `radius 9` + 无描边；数值 13px/700；
   着色 = 胜率/KDA 用 win 绿、位置用主文本、Akari 用赤刃强调色（胜率 <50% 仍标红）。
3. **常用英雄 / KDA 用最近 20 局**（本来就是这 20 局）；对局明细不再只留 3 条。
4. **卡内对局列表可滚动看满 20 局**：设计稿这块只有 88 高，所以做成 88 高的内滚动区
   （细滚动条），和 Akari 的对局列表一致。
   实测每卡 20 行、`clientHeight 87 / scrollHeight 598`。
### 第 17 节：设计稿再次更新后的同步（2026-10-17 16:10）

`DESIGN/kata-helper.pen` 的 FdsFG 从 821 → 1771 个节点，卡片结构变了：

| 项 | 旧 | 新（已同步） |
| --- | --- | --- |
| Card 段 | CHeader / CStats / CTags / **CChamps 44** / CMatchHistory 88 | CHeader / CStats / CTags / CMatchHistory **fill** |
| 常用英雄 | 3 个 22×22 图标行 | **删除**（`playerSummary.championPool` 仍计算，暂无 UI 使用） |
| 对局记录 | 88 高 3 行 | 占满剩余高度：`HistList` 20 行 clip+滚动 + 3px `ScrollTrack` |
| 对局行 | `bg-panel`、无描边 | 胜负底色（`$win-soft`/`$loss-soft`）+ **左侧 2px 描边**（`$win`/`$loss`）+ radius 6；KDA 主文本色 semibold |

实测：每卡 20 行，`hist-list` `135 / 598` 可滚到底；行样式 `rgba(53,192,138,.08)` + 左边框 2px 绿（负则红）。
### 第 18 节：队伍 Head 对齐（2026-10-17）

| 元素 | 设计稿 | 实现 |
| --- | --- | --- |
| Bar 4×18 | 蓝方 `$win` / 红方 `$loss` | ✓ `--win` / `--loss` |
| 队名 | 13 bold | ✓ |
| 胜率 | 标签 9.5 muted；数值 **13 bold**，按档位配色（62% 绿 / 56% 琥珀 `#E8A93C`） | ✓ ≥60 绿 / 45~59 琥珀 / <45 红 |
| 队均 KDA | **13 bold** `$text-primary` | ✓ |
| 徽标 ×2 | **实底色块** + 深色字 `#0A0D13`，radius 6，pad 3/8，10 semibold | ✓ `TeamView.tags` 改成 `{ text, color, soft? }` |
| 已禁用 | 10 muted | ✓ |

徽标颜色由数据决定：开黑人数用分组实底色、胜率队 `#3fa76e`、败率队 `#e05568`、均势队弱化（无实底）。
---

## 19. 标签系统 · TAGS（`g1RSF`）落地

### 规范

| 项 | 设计稿 | 实现 |
| --- | --- | --- |
| 软标签 | 高 20 · 圆角 6 · pad 3/7 · 9.5 semibold · 间距 4 · 底色 14% · 描边 30% · 文字提亮 | ✓ `softTagStyle()`（`color-mix`） |
| 硬标签 | 实色底 + `#0A0D13` 文字，只给队伍 Head | ✓ |
| 排序 | 自己 → 小队 → 已标记 → 遇到过 → 生涯隐藏 → 连胜/连败 → 极高胜率 → 优异 → 单杀 → 好抓 → 闪现异位 → K 头 | ✓ `ORDER` |
| 溢出 | 一行最多 4 个，其余折叠「+n」，hover 展开；余量不足整块换行 | ✓ 4 个 + `title` 完整列表 + 允许换行到两行 |

标签实现在 `src/renderer/src/views/game/playerTags.ts`（纯函数 `buildPlayerTags()` / `splitTags()`）。

### 数据口径（每人最近 20 局）

单杀（`challenges.soloKills` 兜底）、击杀/伤害比（>1.35 K 头 / <0.65 打工）、视野分、
问号、补兵/分、队伍伤害/承伤/经济占比、伤转率、D/F 闪现位、Akari 分档
（≥6.5 且 ≥5 场 = 优异、≥8 且 ≥8 场 = 通天代）、连胜连败用**全部 20 局**。
字段缺失 → `null` → 标签不渲染。

### 队伍级阈值（照 Akari / 设计稿 Section 三）

`{n} 黑` = 预组队 ≥2；胜率队 = 预组队 ≥3 且每人 ≥13 场、胜率 ≥90%；
败率队 = 预组队 ≥2、胜率 ≤25%；都不满足不出徽标。

### 暂缺（需要额外数据源）

`easy-gank`（要 SGP DETAILS 的 15 分钟前被敌方打野参与击杀）、`met`（本地遭遇记录）、
`tagged`（本地标记库）、`privacy`（批量 `/lol-summoner` 没取 privacy 字段）。

### 验证

`node scripts/verify-player-tags.mjs` —— 用真实 20 局跑纯函数，打印每个指标与最终标签。
---

## 20. 战绩列表按设计稿重做（`xEBSa` 的 `MatchRow` / 组件 `L08CcY`）

### 行：三段式（98 高）

| 段 | 内容 |
| --- | --- |
| L1 44 | 头像 44（2px 胜/负描边 + 开黑角标）· Config 40（双招 17×17 ×2 + 基石 17 / 副系 14）· ChampCol 104（名字 14 + 位置 11）· KdaCol 104（KDA 13 + 比值 11）· DmgCol 84（占比 12 + 数值 9.5）· CsCol 70（补刀 13 + 每分钟 11） |
| L2 26 | 胜负 12 · 6 装备 20×20 · 徽标（实底 + 9 图标 + 9 字，≤4 个） |
| L3 18 | 队列 12 · 时长 12 · 相对时间 11 · 地图 9.5（中文） |
| Roster 190×88 | 10 人名单：蓝 5 + 分隔线 + 红 5（16 行，头像 16 + 名字 9） |

### Header

队列改下拉「全部队列」、每页条数改下拉「20 / 页」、副标题「已加载 N 条 · 共 M 场」（都按设计稿）。

### 数据来源

双招/符文来自列表接口本身（`spell1Id/spell2Id`、`stats.perk0/perkPrimaryStyle/perkSubStyle`）；
伤害占比与 10 人名单来自详情缓存（`gameDetailCache`）；地图名走 `queue.map` → 中文映射。
---

## 21. 同步设计稿变更说明（`DESIGN/todo.md`）

| 变更 | 设计稿 | 实现 |
| --- | --- | --- |
| 画布 | 1600×1000（16:10） | 主窗口默认/最小 1600×1000；工作区更小时退让 |
| 悬浮小窗 | 489 宽 | 489×667 |
| 字号 | 6 档 `$fs-xs..xl`（13/14/16/17/18/20），最小 13，行高 1.45/1.3 | `tokens.css` 加同名 6 档 + `--lh-body/--lh-title`；**304 处** `font-size` 全量换成变量，半像素字号清零 |
| 玩家卡 | 244×321（头部 54 / 四格 40 / 标签 22 / 列表视口） | 卡高 321、头部 54；**第 4 格改「场均单杀」**（Akari 仍在详尽 tab）；英雄池行已删 |
| 卡内列表 | clip + 3px 滚动条（槽 bg-panel / thumb text-muted，按比例） | 原生滚动条 3px + 同色，去掉静态竖条 |
| 对局助手 | 删底部两卡后 Content pad 24→16、TeamsRow gap 16→12 | ✓ |
| 战绩列表 | ListScroll 视口 + 3px 滚动条 | `.matches__list` 自滚动（实测 570/2218） |
| 排行榜 / 英雄数据 | 表格行区加 clip + 滚动条（已知问题 1） | `.board__rows` 包裹 + 3px；`.table__body` 补 3px |
| 标签系统 TAGS | 17 个标签、软/硬样式、4 个上限 + `+n` | 已在第 19 节落地（并删掉了我此前多加的 7 个场均标签） |

### 仍与设计稿不同（需再排）

1. **顶栏**：设计稿的对局助手 TopBar 只有 `PhaseChip + AutoToggle`（没有全局搜索框），
   我们把它们放在内容区顶部，所以多出一行 —— 内容仍能收进 1000，但结构不同。
2. 排行榜 / 英雄数据的「卡片高度 vs 表格高度」在 1600×1000 下已不溢出，但**列宽**未按 1.11 倍重排。
3. 小窗 489 宽后内部两列布局未重新分配（仍按 440 设计）。
---

## 22. 同步 `todo.md` 新版变更（对局行标签 / 排版 / 设置页快照卡）

设计稿这次更新了 16 条重构进度。**落到代码**的是下面四块（其余是设计稿内部的
组件库/变量/token 重构，不影响实现）。

### 22.1 对局行底色：实色混色

`win-soft` / `loss-soft` 只有 8% alpha，整行发飘、胜负看不出来。改为
`--row-win` / `--row-loss` = **win/loss 18% 压面板色**（`color-mix`），
小 chip（Tag / Cnt 等）继续用 soft 版。

### 22.2 对局行排版参数

| 项 | 之前 | 现在 |
| --- | --- | --- |
| `Roster` | 190 | **320**（两列各 151，名字列可用 127） |
| 名字 | 会挤压换行 | `textGrowth: auto` 不换行 + 截断省略号 |
| `KdaCol` | 104（只有 `KDA x.x`） | **136**（`KDA 4.3 · 参团 68%`） |
| `CsCol` | 70 | **64** |
| `DmgCol` | 84 | 84（不变） |

参团率 = `(击杀 + 助攻) ÷ 队伍击杀`，队伍击杀取自详情缓存。

### 22.3 对局行标签：改用「战绩列表项标签」

新增 `src/renderer/src/components/ui/matchTags.ts`（纯函数）：

| 组 | 标签 | 样式 | 优先级 |
| --- | --- | --- | --- |
| 多杀 | 五杀×n / 四杀×n / 三杀×n / 双杀×n | **实心硬标签**（rose 底 + `#0A0D13` 字） | 20000 / 1300 / 300+n·15 / 100+n·10 |
| 全场第一 | `★ 伤害 32.4K`、`★ 参团 68%`…（11 家族） | 软标签（14% 底 / 30% 描边 / 提亮文字） | 600–1850 |
| 队内第一 | 同上去掉 ★ | 软标签 | 600–1800 |
| 单值 | 单杀×n（前端自算 `kills − 多杀`） | 软标签 | 1700 |
| MVP | MVP | 硬标签（金色） | 21000 |

- 一行最多 **3 枚** + 「+n」折叠 chip（**44×23**，`bg-panel` + `text-muted`）
- 标签几何：高 **23** · 圆角 8 · 内边距 2/9 · 字号 `fs-xs`
- **越塔 / 塔之子 暂不渲染**：需要 `killsNearEnemyTurret` / `killsUnderOwnTurret`，
  实测 LCU 对局详情（118 个字段）与 SGP SUMMARY 都没有这两个字段 → 已在代码里留注释

旧的 `badgesOf()`（13 种旧徽标）已删除，L2 只渲染新标签。

### 22.4 设置页「游戏设置快照」卡

按第六节落地：

- 位置：左栏 Appearance 之后、General 之前
- 左栏改**滚动容器**（3px 滚动条）—— 实测视口 888 / 内容 1399
- Head / 表头（名称 / 账号 190 / 时间 130 / 大小 80）/ 行（两行式，第二行右对齐按钮）/
  「自动」标记 / Foot 说明，全部按设计稿
- 后端 `src/main/utils/gameSettings.ts`（520 行，实现方案见第 21 节文档）：
  从 `game.cfg` / `input.ini` 采集全量 → **PATCH + save** 应用（不碰文件）→ 自动还原点 →
  回读逐项校验 → 被拒键单独报告
- IPC 7 个通道 + `window.api.gameSettings.*`

实测：保存 → 详情（236 项差异）→ 应用（修改 236 项 / 2882 ms / 3 项被拒 = push-to-talk 家族）。

### 22.5 仍未做（下一步）

| 项 | 说明 |
| --- | --- |
| **标签行 hover 浮层**（设计第七节） | `+n` 悬停 200ms 展开、避开指针、贴底上翻、纯 chip 列表 + 三角箭头。当前只有 `title` |
| 「保存当前」命名弹窗 | 设计稿列为「待补」：名称 + 是否包含按键映射 |
| 应用确认弹窗 | 设计稿列为「待补」 |
| 玩家卡 `TagStrip` 槽位色 | 设计稿自述仍是占位色，需要按标签类型逐卡覆盖 |
| 越塔 / 塔之子 | 缺数据源（见 22.3） |
---

## 23. 快照四态 + 导入导出（`todo.md` 第 18–25 条）

### 23.1 四个状态（`fAd8B` Panel 1–4）

| 状态 | 内容 |
| --- | --- |
| **Panel 1 保存命名** | 名称输入 + 四组「包含范围」勾选（**按键映射默认勾选、排第一**，附「键位 / 快捷施法 / 鼠标灵敏度 —— 同一台电脑换号，键位保持一致」说明）+ [取消][保存快照] |
| **Panel 2 应用确认** | 警示条「将覆盖 XXX 当前的游戏内设置」+ **三项摘要**（视频 2560×1440 · 高 · 上限档 2 / 按键映射 N 项键位 / HUD 音频 缩放 47% · 主音量 39）+「应用后立即生效，无需重启；应用前会自动生成还原点」+ [取消][应用] |
| **Panel 3 快照详情** | 头部（名称 + 账号 · 时间 · 大小 · 项数）+ 动作栏 [应用][导出][删除]；表格三列「项目 / 当前（账号）/ 快照」，**按 视频→按键映射→HUD→音频→聊天 分组、只列差异**，快照值高亮绿色 |
| **Panel 4 空态** | 「还没有快照」+ 价值说明 + [保存当前][了解快照存哪]（后者 title 提示「快照只存本机，不上传、不同步」） |

### 23.2 导入 / 导出（第 20–23 条）

| 入口 | 实现 |
| --- | --- |
| 卡片头 `[导入]` | Panel 5：拖拽区（点击选文件）+ 文件预览（名称 / 来源账号 / 项数 / 大小 / 版本 / 保存为）+ [取消][导入] |
| 详情动作栏 `[导出]` | Panel 6 左：导出为文件（`.kata-snapshot`，走系统保存框）/ 复制分享码（base64）/ 复制为 JSON（写剪贴板） |
| 版本不兼容 | Panel 6 右：「这个快照暂时打不开」+ 版本对比 + [查看更新][仍要尝试] |

**约定**：导入只入库、不自动应用（导入后提示「需要手动点应用才生效」）。

### 23.3 格式 v2

`meta.format = 2`、`meta.scope`（四组勾选状态）、`meta.bytes`（真实字节数）、
导出文件为 `{ kind: 'kata-snapshot', format, meta, payload, exportedAt, clientVersion }`。

### 23.4 视觉修正（第 25 条）

快照按钮 `min-width: 49px` + `padding: 0 15px`（原来 27px 太窄）。

### 23.5 后端新增

`snapshotSummary()`（三项摘要，帧率取 `Performance.FPS` → `Highlights.VideoFrameRate` → `FrameCapType 档位`）、
`exportSnapshot(mode)`、`inspectSnapshotSource()`、`importSnapshot()`、`selectSnapshotFile()`、`copyText()`；
IPC 通道从 7 个扩到 13 个。