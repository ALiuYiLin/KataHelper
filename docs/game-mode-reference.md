# 对局模式（Game Mode）参考：LeagueAkari 怎么定义的，我们缺什么

> 调研对象：`E:\code3\LeagueAkari`（下文路径都相对该仓库根）。
> 结论一句话：**Akari 不用一张「静态队列表」定义对局模式，而是「LCU 游戏数据资产（运行时）＋ gameMode 字面量（类型层）＋ 一小撮判定谓词＋每条模式的能力开关」四层叠加**；
> 我们现在只有第一层的一个手抄残表（50 条 `queueId → 中文名`），既不全也没有 gameMode 层，凡是「这个模式该怎么显示」的分支全缺失。

---

## 1. Akari 的五层结构

### L0 数据源：队列名不写死，从客户端资产拿

| 用途 | 接口 | 落点 |
| --- | --- | --- |
| 队列名 | `GET /lol-game-data/assets/v1/queues.json` → `Queue[]` | `src/shared/http-api-axios-helper/league-client/game-data.ts:62` |
| 地图名 | `GET /lol-game-data/assets/v1/maps.json` → `GameMap[]` | 同文件 `:52` |
| 地图名覆盖（变体图） | `GET /lol-game-data/assets/v1/game-mode-mutators.json` → `GameModeMutator[]` | 同文件 `:46` |

主进程按初始化分组拉取并广播，渲染层只读：

- 拉取：`src/main/shards/league-client/lc-state/index.ts:1155`（queues）、`:1239`（maps）、`:1255`（mutators），注册在 `:1287` 的 `game-data-queues` 分组
- 存：`src/main/shards/league-client/lc-state/game-data.ts:18`（`queues: Record<number, Queue>`）
- 渲染层命名函数：`src/renderer-shared/shards/league-client/store.ts:52`

```ts
// store.ts:52
queueName: (id) => gameData.queues[id]?.name || id.toString(),
mapName:   (id) => gameData.maps[id]?.name || id.toString(),
```

**要点：中文名不在仓库里，永远跟客户端版本走。** 仓库里手写的只有「哪些队列值得展示」和「哪些 id 属于 PvE」这类**判定**，不是名字。

地图名的变体覆盖（同一张图不同玩法，如斗魂和神木之门）单独一层：

```ts
// src/renderer-shared/providers/akari-resource/akari.ts:159
maps.name(id, context?: { gameModeMutators?: string[] }) {
  const mutators = gameData.gameModeMutators[id]
  if (!mutators) return gameData.maps[id]?.name || id.toString()
  const mutator = mutators.Mutators.find(m =>
    context?.gameModeMutators?.some(g => m.Mutator.ExpandedMutator.toLowerCase() === g.toLowerCase()))
  return mutator?.MapNameOverride || mutators.MapNameBase
}
```

### L1 类型层：`GameMode` 字面量 + 极简 `QueueEnum`

`src/shared/types/league-client/game-data.ts:194`（我们仓库 `packages/lcu/src/types/types/game-data.ts:194` 是同一份拷贝）：

```ts
export type GameMode =
  | 'NEXUSBLITZ' | 'URF' | 'PRACTICETOOL' | 'SNOWURF' | 'TUTORIAL'
  | 'CLASSIC' | 'ARAM' | 'DOOMBOTSTEEMO' | 'ULTBOOK' | 'ONEFORALL'
  | 'ARSR' | 'ASSASSINATE' | 'FIRSTBLOOD' | 'PROJECT' | 'STARGUARDIAN'
  | 'BRAWL'    // 神木之门
  | 'CHERRY'   // 斗魂竞技场 (Arena)
  | 'STRAWBERRY' // 无尽狂潮 (Swarm)
  | 'RUBY'     // 末日人机 (维嘉)
  | 'KIWI'     // 符文大乱斗
```

`QueueEnum`（`game-data.ts:488`）只有 8 个常量，注释还标了「for reference」：

```ts
export const enum QueueEnum {
  BOT_INTRO = 830, BOT_INTERMEDIATE = 840, BOT_BEGINNER = 850,
  ARAM = 450, CUSTOM = 0, RANK_SOLO = 420, RANK_FLEX = 440, ARURF = 900
}
```

→ **Akari 自己也不靠枚举表全量列举队列**，枚举只服务「少数几个判定」。真正的「有哪些队列」在 L2。

### L2 全量队列清单：`BUILTIN_SUPPORTED_QUEUES`（17 条）

`src/main/shards/akari-api/builtin.ts:204`

```ts
export const BUILTIN_SUPPORTED_QUEUES: AkariSupportedQueuesConfig = {
  updatedAt: '2026-07-18T04:00:00.000Z',
  queues: [420, 440, 430, 450, 480, 1700, 1750, 490, 1900, 900,
           2300, 2400, 4210, 4220, 4240, 4250, 4260]
}
```

特点：

1. **只列「值得在筛选器里出现」的队列**，不是所有队列。620/1800 系列、教程 2000-2020、训练 3140 一律不进列表。
2. 走「远端配置」通道：zod schema 校验 + 本地缓存可被远端覆盖（`src/shared/shards/akari-api/schemas.ts:166`、`src/main/shards/akari-api/cached-resources.ts:48`，缓存路径 `config/v1/sgp/supported-queues.json`）。所以**加新队列不用发版**。
3. 动态补位：如果大厅/对局会话里的当前队列不在清单里、但客户端认识它，临时插到最前面（`src/main/shards/sgp/state.ts:49`）：

```ts
get supportedQueues() {
  const configuredQueues = akariApi.state.supportedQueues.queues
  const currentQueueId = [lobby.lobby?.gameConfig.queueId, gameflow.session?.gameData.queue.id]
    .find(id => id !== undefined && id > 0)
  if (currentQueueId === undefined || !gameData.queues[currentQueueId]
      || configuredQueues.includes(currentQueueId)) return configuredQueues
  return [currentQueueId, ...configuredQueues]
}
```

这条很关键：**清单可以不完美，遇到没收录的模式也会自动出现在筛选器最前面**（名字仍然来自 LCU）。

### L3 判定谓词：把「模式」塌缩成几个布尔

| 谓词 | 位置 | 语义 |
| --- | --- | --- |
| `isQueue(id)` / `isGameMode(str)` | `src/shared/data-adapter/predicates/combinators.ts:94,100` | 高级筛选组合器的队列/模式节点 |
| `isPveGame()` / `isMap(id)` / `isMatchedGame()` | 同文件 `:295,301,307` | 人机/PvE、地图、是否匹配局 |
| `isPveQueue(id)` | `src/shared/types/league-client/match-history.ts:246` | **约 60 个 id 的 Set**（人机/教程、末日人机、怪兽入侵、奥德赛、STRAWBERRY 全系列） |
| `isBotQueue(id)` | `game-data.ts:503` | 仅 830/840/850 |
| `isCherryMode`（内联判断） | `src/renderer-shared/components/match-card/utils/details-table/raw-details.ts:53,83` | `gameMode === 'CHERRY'` 时表格换一套行 |
| `gameModeKind: 'cherry' \| 'normal'` | `src/shared/shards/ongoing-game/index.ts:83`、`src/renderer-shared/components/match-card/context.ts:123` | 对局页队伍布局分叉 |
| `isTwoTeam` / `isCherrySubteam` | `src/shared/data-adapter/match-history/match-basic.ts:31-32` | 斗魂是「小队伍名次制」，不是两队胜负 |

`isPveQueue` 的 id 集合长这样（`match-history.ts:228`）：

```ts
// 人机 + 教程
31,32,33,34,35,36,52,800,801,810,820,830,831,832,840,841,842,850,851,852,860,870,880,890,2000,2010,2020,
// 大提莫节 = 新版末日人机
90,91,92,950,951,960,961,
// 怪兽入侵
981,982,990,
// 奥德赛
1030..1071,
// STRAWBERRY（无尽狂潮）
1800..1890
```

### L4 模式能力开关：『这个模式怎么显示』的真正定义

这是「对局模式」最有价值的部分——不是名字，而是**每个模式允许哪些 UI 分支**。

**a) 战绩卡内容**（`src/renderer-shared/components/match-card/MatchCardOverview.vue:558`）：

```ts
const displayParts = computed(() => ({
  spells: true,
  augments: gameMode === 'CHERRY' || gameMode === 'KIWI',   // 斗魂/符文大乱斗：符文位换 augment
  runes:    gameMode !== 'CHERRY' && gameMode !== 'KIWI',
  items: true,
  cs:       gameMode === 'CLASSIC'                          // 只有经典模式显示补刀
}))
```

**b) 技能急速基准**（`src/main/shards/window-manager/cd-timer-window/state.ts:66`，CD 计时器按模式取 AH）：

```ts
{ gameMode: 'CLASSIC', abilityHaste: 0 }, { gameMode: 'ARAM', abilityHaste: 70 },
{ gameMode: 'URF', abilityHaste: 300 },   { gameMode: 'KIWI', abilityHaste: 70 }, ...
```

**c) 自动选人按模式分组**（`builtin.ts:211` `BUILTIN_AUTO_SELECT_GROUPS`）——模式用 `gameMode` + `queueType` 通配表达，且支持 `'*'` 通配与大区列表：

```ts
{ groupId: 'aram', name: { 'zh-CN': '大乱斗类' },
  targetGameModes: [ { gameMode: 'ARAM', queueTypes: ['*'] }, { gameMode: 'KIWI', queueTypes: ['*'] } ] }
```

匹配逻辑在 `src/main/shards/auto-select/computed-state.ts:163`：`gm.gameMode === gameMode && gm.queueTypes.some(qt => qt === '*' || qt === queueType)`。

### L5 命名与 i18n：只兜底「分组」

- 队列名：LCU，不翻译。
- 地图名：LCU + mutators，不翻译。
- i18n 只负责**分组标签和兜底**：`src/shared/i18n/zh-CN/common.yaml` → `sgpMatchHistoryTags.{groupGeneral,groupGameModes,all,ranked,normal,current}`（"所有模式 / 排位积分类模式 / 普通类模式"）。
- 筛选器选项值约定（`src/renderer-shared/composables/useSgpTagOptions.ts:7`）：
  `<akari:all>` / `ranked` / `normal` / `q_<queueId>`；后三者直接作为 SGP 查询的 `tag` 参数（`src/shared/http-api-axios-helper/sgp/match-history-query.ts:19`），**筛选在服务端做，不是客户端 filter**。

---

## 2. 实测队列 → 模式对照（Akari 快照 fixture，腾讯 hn10，2026-05-16）

来源：`src/shared/test-fixtures/api/snapshots/2026-05-16-tencent-hn10/`（15 个真实对局快照，LCU 与 SGP 双份）。这是目前最可信的 queueId ↔ gameMode ↔ mapId 对照：

| queueId | gameMode | gameType | mapId | 中文（推断） |
| --- | --- | --- | --- | --- |
| 420 | `CLASSIC` | MATCHED_GAME | 11 | 单双排 |
| 430 | `CLASSIC` | MATCHED_GAME | 11 | 匹配 |
| 440 | `CLASSIC` | MATCHED_GAME | 11 | 灵活排位 |
| 480 | `SWIFTPLAY` | MATCHED_GAME | 11 | 快速模式 |
| 900 | `URF` | MATCHED_GAME | 11 | 无限火力/无限乱斗 |
| 450 | `ARAM` | MATCHED_GAME | 12 | 极地大乱斗 |
| 2400 | `KIWI` | MATCHED_GAME | 12 | 符文大乱斗 |
| 1700 | `CHERRY` | MATCHED_GAME | 30 | 斗魂竞技场 |
| 1750 | `CHERRY` | MATCHED_GAME | 30 | 斗魂竞技场（另一档，中文名待实测） |
| 2300 | `BRAWL` | MATCHED_GAME | 35 | 神木之门 |
| 4210 | `RUBY` | MATCHED_GAME | 11 | 末日人机（维嘉） |
| 4220 | `RUBY` | MATCHED_GAME | 11 | 末日人机（维嘉，另一档） |
| 4240 | `RUBY_TRIAL_1` | MATCHED_GAME | 11 | 末日人机试炼 1 |
| 4250 | `RUBY_TRIAL_2` | MATCHED_GAME | 11 | 末日人机试炼 2 |
| 4260 | `RUBY_TRIAL_3` | MATCHED_GAME | 11 | 末日人机试炼 3 |

`490`（快速比赛）和 `1900`（自选无限火力）在清单里但**没采到样本**（manifest 的 `missingQueuesSearched`）。

**反向确认：`GameMode` 联合类型本身就不全。** 上面 `SWIFTPLAY`、`RUBY_TRIAL_1/2/3` 这 4 个值真实存在，却不在 L1 的字面量里。我们仓库照抄了这份类型，等于**同一个坑**。

---

## 3. 我们项目的现状与差口

### 现状

| 位置 | 内容 |
| --- | --- |
| `src/renderer/src/common/queues.ts` | 50 条静态 `{ queueId, map(英文), description(中文), notes?, tag? }`，`getQueue(id)` 线性查 |
| 消费者 | `business/record/useMatchRows.ts:234,302,318`（`queue` = tag ∨ description，`map` = `mapLabel(queue.map)`）、`views/game/useChampSelect.ts:249`、`views/match/useMatchDetail.ts:285` |
| 队列表 | `views/record/index.vue:118` 写死 4 项：全部 / 420 / 440 / 450 |
| 训练模式过滤 | `utils/recordFilter.ts` 自造 `PRACTICETOOL`/`TUTORIAL` 判据 + 兜底 id |
| 已有但没人用 | `packages/lcu/src/types/helper/game-data.ts:70` 的 `getQueues()`、`types/game-data.ts` 的 `QueueEnum` / `isBotQueue` / `isPveQueue`（60 id 集合） |
| SGP 适配 | `utils/sgpGameAdapter.ts:162` 把 `gameModeMutators` 硬置为 `[]` |

### 差口

| # | 差口 | 证据 | 影响 |
| --- | --- | --- | --- |
| 1 | 队列表缺 9 个仍在役的队列：**480 / 1750 / 2300 / 2400 / 4210 / 4220 / 4240 / 4250 / 4260** | 对比 `builtin.ts:206` 与 `common/queues.ts` | 神木之门、符文大乱斗、末日人机全系列、快速模式都落到 `'未知模式'` |
| 2 | 完全没有 `gameMode` 层：所有判断只能靠 queueId | `grep gameMode` 在我们仓库只出现在类型定义/透传 | 无法表达「斗魂类」「大乱斗类」「PvE 类」，更无法按模式切 UI |
| 3 | 地图名缺项，战绩行会显示英文 | `useMatchRows.ts:27` `MAP_LABELS` 只有 10 条，**缺 `Rings of Wrath`（1700/1710）、`Swarm`（1810-1840）、`Nexus Blitz`、`Overcharge`、`Convergence`** | 斗魂/无尽狂潮的战绩行地图列直接出英文 |
| 4 | 名字不随版本更新 | 名字是手抄常量 | 新玩法上线、官中改名都要改代码发版；Akari 靠 `queues.json` 免维护 |
| 5 | 无模式能力分支 | 无 augment/名次/两队判定；`sgpGameAdapter.ts:162` 丢 mutators | 斗魂/符文大乱斗的 augment 不显示、名次不显示；同图不同玩法无法区分地图名 |
| 6 | 记录页筛选写死 4 项 | `views/record/index.vue:118` | 用户按神木之门/斗魂筛不了 |
| 7 | 训练局判定是自己造的近似 | `utils/recordFilter.ts` vs `isPveGame`+`isPveQueue` | 人机、末日人机、无尽狂潮这些「不算战绩」的没被覆盖 |
| 8 | 已有工具闲置 | `getQueues()`、`QueueEnum`、`isBotQueue`、`isPveQueue` 零引用 | 抄过来的能力全睡着 |

---

## 4. 建议的落地形态（对齐 Akari，但不照搬它的重资产管线）

分三步，每步都能独立验收：

**Step 1 —— 把「模式」从 queueId 里拆出来（纯前端，零 UI 变更）**

新增 `src/renderer/src/common/gameModes.ts`：

```ts
export type GameModeKind = 'classic' | 'aram' | 'cherry' | 'kiwi' | 'pve' | 'swarm' | 'brawl' | 'other'

export interface GameModeMeta {
  kind: GameModeKind
  twoTeam: boolean          // 斗魂以外都是两队
  usesAugments: boolean     // CHERRY / KIWI
  showsCs: boolean          // 仅 CLASSIC
  countsAsRecord: boolean   // false = 训练/教程/PvE
}

export function resolveGameMode(game: { queueId?: number; gameMode?: string; gameType?: string }): GameModeMeta
```

判据优先级照 Akari：**`gameMode` 主判 + `gameType` 辅判 + `isPveQueue(queueId)` 兜底**，别只信 queueId。

**Step 2 —— 补表 + 补地图名**

- `queues.ts` 补 9 条（中文名先按上表占位，标注「待 LCU 实测」）
- `MAP_LABELS` 补 `Rings of Wrath` / `Swarm` / `Nexus Blitz` / `Overcharge` / `Convergence`
- 更彻底的做法：接上已在仓库里的 `getQueues()`，用 LCU 名字覆盖静态表（连不上客户端时退回静态表）

**Step 3 —— 让 UI 按模式分叉**

- 记录页筛选改为「全部 + 有战绩的队列」，选项名从 `getQueues()` 取（Akari 的 `useSgpTagOptions` 思路）；SGP 通道可直接用 `q_<id>` tag 下推到服务端
- 战绩行：`usesAugments` 时把双招/符文位换成 augment（SGP 已给 `augments`）
- 记录过滤改用 `countsAsRecord`，删掉 `recordFilter.ts` 里的重复判据
- 补 `sgpGameAdapter` 的 `gameModeMutators` 透传，地图名走 mutator 覆盖

---

## 5. 参考文件索引（Akari）

| 主题 | 文件 |
| --- | --- |
| GameMode / QueueEnum / isBotQueue | `src/shared/types/league-client/game-data.ts:194,488,503` |
| PvE 队列集合 | `src/shared/types/league-client/match-history.ts:228-252` |
| 受支持队列清单（可远端更新） | `src/main/shards/akari-api/builtin.ts:204`、`src/shared/shards/akari-api/schemas.ts:166` |
| 当前队列动态补位 | `src/main/shards/sgp/state.ts:49` |
| 队列表落点 | `src/main/shards/league-client/lc-state/index.ts:1155`、`lc-state/game-data.ts:18` |
| 队列/地图命名 | `src/renderer-shared/shards/league-client/store.ts:52`、`providers/akari-resource/akari.ts:153,159` |
| 模式能力（战绩卡） | `src/renderer-shared/components/match-card/MatchCardOverview.vue:558` |
| 模式能力（CD 计时 AH） | `src/main/shards/window-manager/cd-timer-window/state.ts:66` |
| 模式分组（自动选人） | `src/main/shards/akari-api/builtin.ts:211`、`auto-select/computed-state.ts:163` |
| 两队 / 小队伍 | `src/shared/data-adapter/match-history/match-basic.ts:31-32` |
| 筛选器 tag 约定 | `src/renderer-shared/composables/useSgpTagOptions.ts:7`、`src/shared/http-api-axios-helper/sgp/match-history-query.ts:19` |
| **真实队列样本** | `src/shared/test-fixtures/api/snapshots/2026-05-16-tencent-hn10/`（manifest + 15 组 LCU/SGP 快照） |
