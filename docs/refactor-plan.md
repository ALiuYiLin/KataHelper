# kata-helper 重构蓝图（v1，基于 Akari 架构研究）

> 结论先行：**蓝本选 [LeagueAkari/LeagueAkari](https://github.com/LeagueAkari/LeagueAkari)（MIT，4.5k★，同栈同域，仍在活跃开发）。**
> 但只抽它的**骨架三件套**：三层 shard 分层、`akari://` 协议代理、`data-adapter` 纯函数层。
> 它的装饰器 DI、MobX+Pinia 双状态、多窗口/i18n/自更新**不要搬**。
> 比"抄哪个项目"更要紧的是：当前项目有 6 个审计出来的硬伤，重构必须逐条消掉。

---

## 0. 为什么是 Akari，而不是别的

| 项目 | ★ | License | 栈 | 判定 |
| --- | --- | --- | --- | --- |
| **LeagueAkari** | 4.5k | MIT | Electron + Vue3 + TS + electron-vite | ✅ **唯一同时满足**同域/同栈/可商用/活跃/有 99 个测试 |
| Zzaphkiel/Seraphine | 3.1k | **无 license** | C# WPF | ⚠️ 只能抄思路，代码默认版权保留 |
| lzskyline/LeeSin | 40 | 无 license | Electron + React + zustand | ❌ 无测试、无分层，参考价值低于自己现状 |
| tarnishablec/LeagueJax | 88 | **GPL-3.0** | Electron + React | ❌ 传染性协议，禁止抄代码 |
| PenguLoader | 743 | MIT | 客户端插件加载器 | ➖ 只解决"注入客户端"一件事 |

**关键判断**：kata-helper 已经把 Akari 的 `shared/lcu`、`shared/sgp` 类型和端点类移植进来了（6.8k 行），
真正缺的不是"端点"，而是**端点之上的三层**：契约层、域层、渲染层收口。这三层 Akari 都有现成范式。

---

## 1. Akari 架构解剖

规模：**1512 个文件**（src 1407），**34 个主进程 shard + 33 个渲染 shard**，**99 个 `*.test.ts`**，
5 个独立窗口（main / aux / cd-timer / opgg / ongoing-game），`vitest` + `storybook`。

### 1.1 骨架：同一份业务，三处落地

```
src/shared/shards/<name>/        # 契约：类型 + 常量 + 设置 schema（不含实现）
src/main/shards/<name>/          # 实现：index(装配) / state / context / *-controller / *-loader / *-executor / ipc-handlers
src/renderer-shared/shards/<name>/ # 渲染侧：store(Pinia) / state-sync / 薄 IPC 包装
src/renderer/src-<window>/        # 窗口：只放视图与组件
```

例：`src/main/shards/ongoing-game/` 有 19 个文件，`index.ts` 只做 DI、注册设置、`propSync`、
构造 `MatchHistoryLoader` / `AnalysisController` / `ChampSelectHandoffController`，
对外只剩薄方法；真逻辑全在被注入的模块里。

### 1.2 机制一：DI 容器 `AkariManager`（`src/shared/akari-shard/`）

- `@Shard(id, priority)` + `@Dep(Ctor)` + `@Config()`，`reflect-metadata` 记录构造参数；
- `setup()` 做**拓扑排序 + 循环依赖检测**，按序 `onInit` → 全部完成后 `onFinish` → `dispose` 逆序；
- 产出 `InitializationReport`（每个 shard 耗时、最慢的、失败的），启动性能可视化。
- 优点：依赖显式、生命周期有归属、shard 可单独测（`manager.test.ts`）。
- 代价：需要 legacy decorators + `emitDecoratorMetadata`，构建里得关掉 Vite 8 的 Oxc 换成 SWC
  （`electron.vite.config.ts` 里 `oxc: false` 就是为此）。**这是 kata-helper 不该照抄的部分。**

### 1.3 机制二：一条通用 IPC，而不是 60 条通道

`src/main/shards/ipc/invocation-router.ts`：

```ts
ipcMain.handle('akariCall', (e, namespace, fnName, ...args) => ...)   // 主：按 namespace:fn 查表
ipcMain.handle('akariRendererRegister', ...)                          // 窗口登记，用于广播
webContents.send('akari-event', namespace, eventName, ...args)        // 主 → 渲染 广播
```

渲染侧 `AkariIpcRenderer.call(namespace, fnName, ...)` / `onEvent` / `onEventVue()`（`onScopeDispose` 自动退订）。
返回统一 `{ success, data } | { success: false, error }`（`shared/types/ipc/index.ts`）。
→ 新增能力**不需要动 preload**，也不需要维护 `.d.ts`。

### 1.4 机制三：`akari://` 协议代理（这条最值得抄）

`src/main/shards/akari-protocol/protocol-router.ts` 用 `session.protocol.handle()` 注册三个域：

```
akari://league-client/*   → 主进程转发到 https://127.0.0.1:<port>（带上 Basic / token）
akari://riot-client/*     → 同上
akari://local/*           → 本地文件（图片资源）
```

于是渲染侧（`src/renderer-shared/shards/league-client/index.ts`）：

```ts
public readonly httpClient = axios.create({ baseURL: 'akari://league-client', adapter: 'fetch' })
public readonly api = new LeagueClientHttpApiAxiosHelper(this.httpClient)
```

**主进程和渲染进程用的是同一份 `LeagueClientHttpApiAxiosHelper` 端点类**，渲染层写
`api.matchHistory.getGames(...)` 就行——token 永远不出主进程，渲染层也拿不到端口。
kata-helper 现在恰好相反：token 塞在 `store/config.ts:5`，每次请求把 `baseURL + Basic auth` 从渲染层送进主进程。

### 1.5 机制四：`data-adapter` 纯函数层（第二值得抄）

`src/shared/data-adapter/`（59 文件，含 12 个 `*.test.ts`）：

```
analysis/player/single/{summary,details,jungle,objectives,early-deaths}.ts   # 单局推演
analysis/player/aggregate/{akari,champions,jungle,positions,win-loss}.ts    # 多局聚合
match-history/{participants,teams,frames,win-result,cherry}.ts              # LCU/SGP → 统一 DTO
champion-data/{opgg,qq101,qq101-protocol,capabilities}.ts                   # 外部数据源适配
```

全部是纯函数：无 axios、无 electron、无 Vue。配套 `src/shared/test-fixtures/`（52 文件）喂真实报文。
**这就是 kata-helper 最缺的一层**：现在这些推演散在 `useMatchDetail.ts`(534)、
`detailTimeline.ts`(280)、`details-table/groups.ts`(409) 里，想测必须开客户端。

### 1.6 机制五：把架构规则写成 agent 可执行的 skill

`.agents/skills/league-akari-shard-development/SKILL.md` 把"新的 shard 长什么样、
`index.ts` 只允许放什么、什么时候才允许拆 `*-controller.ts`、什么不许拆"写成硬规则，
连"500 行以下别拆"都写死了。`league-akari-sgp-data-source/SKILL.md` 则把
SGP 的 token 双流、跨区、remote config 脆弱性写成心智模型。

kata-helper 已有 `.agents/rules/*`，可以按同样粒度补一份 `shard.md`（见 §7）。

### 1.7 其余可参考但不必抄

| 能力 | Akari 做法 | kata-helper 是否需要 |
| --- | --- | --- |
| 持久化 | typeorm + better-sqlite3，`storage` shard + `upgrades/version-*.ts` 迁移 | 中期需要（现在 localStorage + JSON 文件） |
| 设置 | `setting-factory` + zod schema + `config-migrate` 版本迁移 | 需要（现在两套设置系统各写各的） |
| 自动更新 | `self-update` shard（13 文件） | 暂不需要 |
| 国际化 | i18next + 33 文件 | 不需要 |
| 组件库 | Naive UI + Tailwind + storybook | 不需要（已有设计稿体系） |

---

## 2. kata-helper 现状（审计结论）

规模：renderer **28.4k**、shared **6.8k**、main **4.7k**、scripts **2.9k**；314 commits；
**0 个单元测试**；**60 条 IPC 通道**；设计对差器 42 条规格。

### 2.1 模块账本

| 模块 | 入口 | 渲染侧逻辑 | 主进程 | 通道 | 数据源 | ~LOC |
| --- | --- | --- | --- | --- | --- | --- |
| 战绩 | `views/record/` | `business/record/*` 12 文件（useRecordData 419 / useMatchRows 336） | `lcu/matchHistory` 44 | 5 | LCU+SGP+DDragon | 5.1k |
| 对局详情 | `views/match/` 26 文件 | useMatchDetail 534 + 6 个 builder | 同上 | 5 | LCU+SGP | 6.1k |
| 选人助手 | `views/game/` 16 文件 | useChampSelect 504 + 6 helper | champSelect 60 | 5 | LCU+SGP+101 | 3.4k |
| 自动化 | `views/automation` | 4 卡片 | automation 173 + rules 290 | 9 | LCU+101 | 1.6k |
| 游戏设置 | 设置页 | useSnapshots 344 + 10 弹窗 | game-settings 788 | 13 | LCU 配置文件 | 2.5k |
| 段位 | `views/rank` | useLadder 321 | emblems 146 | 2 | LCU+CDragon | 1.9k |
| 英雄数据 | `views/champions` | useChampionTable 373 | tencent101 309 + strategy 308 | 2 | 101+LCU | 1.8k |
| 小窗 | `views/overlay` | **无 composable，单文件 395** | overlay ipc 53 | 6 | LCU+101 | 1.0k |
| 设置 | `views/settings` | useSettingsPage 345 + 8 卡片 | appSettings 98 | 5 | localStorage | 1.7k |
| 调试 | `views/debug` | debug/* 489 | ipc/debug 291 + devBridge 144 | 6 | LCU WS | 1.2k |

### 2.2 六个硬伤（按代价排序）

1. **IPC 契约 4 份手抄**：主进程 handler、`preload/index.ts`、`preload/index.d.ts`、`api/*.ts`。
   `.d.ts` 被 `skipLibCheck` 豁免，已经引用了不存在的类型 `GameSettingsSnapshotMeta`（`index.d.ts:60`）却仍 typecheck 通过。
2. **LCU token 下发渲染层**（违反 AGENTS.md 红线 3）：`system.ts:63` → `connection.ts:132` →
   `store/config.ts:5` → `utils/request.ts:36`、`views/game/index.vue:61`、`api/sgp.ts:37`。
   加上通用逃逸口 `window.api.request(config)`（`preload:120`），渲染层任何 bug 都能发任意认证请求。
3. **没有域层**：SGP/LCU 选择、熔断、分页、行构建全在 400–500 行 composable 里（§2.1），
   离开真实客户端无法测试。
4. **7 个 LCU 客户端 / 3 套凭据缓存**：`new https.Agent({rejectUnauthorized:false})` 出现在
   `main/index.ts:32`、`lcu/client.ts:23`、`credentials.ts:19`、`sgp/token.ts:11`、`automation/lcuClient.ts:11`、
   `game-settings/base.ts:83`、`ipc/debug.ts:66`；TTL 分别是 10s / 60s / 10min。
5. **数据源知识漏进 UI**：`recordSource.ts:52-60`（全局熔断）、`useMatchRows.ts:159-181`（批量补分路）、
   `useCollect.ts:100-107`（拼 `TENCENT_<platform>`）、`useChampSelectRecommend.ts:67-71`（UTILITY→SUPPORT）。
6. **两套类型宇宙**：`renderer/types/match.ts` 重写了一遍 `Game/Participant/Stat`，与
   `shared/lcu/types/match-history.ts` 并存；`renderer/types/lcu/summoner.ts:18` vs `shared/lcu/types/summoner.ts:1`。

附带：分页无请求令牌（`store/record.ts:16-48`，快速翻页 last-write-wins）、
4 套"是否已连接"判定、2 个自动接受者（`automationEngine.ts:36-55` 与 `useAutoAccept.ts:21-48`）、
对差器对缺失节点不报错（`design-parity.mjs:401-409`，只 `diff>0` 才失败）。

### 2.3 必须保住的东西

SGP 优先/LCU 兜底 + 30s 熔断且把失败原因带给 UI；凭据发现的三来源 + 校验后使用 + 10s TTL + 失败不缓存；
SGP 并发闸门 3 + 429/5xx 退避 + 401 强刷重试；`{status,data,error}` 且 `status:0`=传输失败、404=正常缺失；
探针 + `.pen` 单一真相 + `❓` 不吞；"不编造字段"的标注纪律；已经抽出来的纯 builder。

---

## 3. 目标架构

### 3.1 目录

```
src/
├── shared/                        # 禁止 import electron / vue / axios
│   ├── contract/                  # 【新增】契约层，一个功能一个文件
│   │   ├── index.ts               # 汇总 ContractMap
│   │   ├── record.ts              # RecordContract
│   │   ├── matchDetail.ts
│   │   ├── champSelect.ts
│   │   └── ...
│   ├── domain/                    # 【新增】纯数据 + 纯函数（可 vitest，0 依赖）
│   │   ├── match/                 # Game/Participant/Stat 唯一归一类型
│   │   ├── record/                # 行构建、标签、KDA、胜负
│   │   ├── detail/                # summary/scoreboard/timeline/builds 计算
│   │   └── champSelect/           # 推荐、标签、分路
│   ├── lcu/ · sgp/                # 已有，保留（唯一类型 + 端点类来源）
│   └── test-fixtures/             # 【新增】真实报文样本（SGP 一页 / LCU 一局 / timeline）
├── main/
│   ├── core/                      # 【新增】ipc router、logger、settings、cache、net agent
│   ├── lcu/ · sgp/                # 收敛为唯一客户端（1 个 agent、1 个凭据缓存）
│   └── features/                  # 【新增】每个功能一个目录
│       ├── record/{index,source,loader,controller,ipc}.ts
│       ├── matchDetail/ · champSelect/ · automation/ · gameSettings/ · rank/ · champions/ · overlay/
├── preload/index.ts               # 只剩 invoke(ns, fn, ...args) + on(ns, ev, cb)（≈30 行）
└── renderer/src/
    ├── core/ipc.ts                # 【新增】由 ContractMap 生成 typed client
    ├── features/<feature>/        # store.ts + components/ + use*.ts（只做编排，≤150 行）
    ├── ui/                        # 设计稿组件
    └── debug/                     # 探针（保留）
```

**依赖方向（唯一合法方向）**：

```
renderer/features → renderer/core/ipc → shared/contract
                                          ↑
main/features ────────────────────────────┘
        ↓
   shared/domain（纯） · shared/lcu|sgp（端点） · main/core（基础设施）
```

### 3.2 改造后一条请求的全链路

```
现在：view → composable(419行, 含 SGP/LCU 决策) → api/sgp.ts(拼 token+port) → preload(60通道之一) → main/ipc/system.ts → sgp/request.ts
改造后：view → feature store → ipc.record.page({puuid, from, to})
              → preload.invoke('record','page')            ← 1 条通道
              → main/features/record/index.ts → source.ts（SGP 优先/熔断/回退）
              → lcu|sgp client → shared/domain/match 归一 → 返回 RecordPageDto
```

渲染层**看不到** token、端口、SGP/LCU、熔断状态（只拿到 `source` 元数据用于展示）。

### 3.3 契约层写法

```ts
// shared/contract/record.ts
export interface RecordContract {
  page(req: { puuid: string; from: number; to: number }): Promise<RecordPageDto>
  detail(req: { gameId: number }): Promise<MatchDetailDto>
}
// shared/contract/index.ts
export interface ContractMap { record: RecordContract; champSelect: ChampSelectContract; /* ... */ }
```

```ts
// renderer/core/ipc.ts
export const ipc = createIpcClient<ContractMap>()   // createIpcClient 约 40 行，无代码生成
// 调用点
const page = await ipc.record.page({ puuid, from: 0, to: 19 })   // 参数/返回值全链路类型
```

主进程注册侧：`router.register<ContractMap>()` 时用 `satisfies` 保证实现与契约同形，
缺方法/多方法**编译期就报错**。→ 新增通道只改 2 个文件（contract + feature），`.d.ts` 删除。

---

## 4. 模块映射：kata-helper → Akari 对应物

| kata-helper 模块 | Akari 对应 shard（去读这些） | 重构后归属 |
| --- | --- | --- |
| 战绩列表 + 分页 + 收集 | `main/shards/ongoing-game/`（19 文件：match-history-loader / player-data-loader / member-merge） | `main/features/record/` + `domain/record/` |
| 对局详情 5 tab | `renderer/src-main-window/views/player-tabs/`(84) + `data-adapter/analysis/player/single/*` | `main/features/matchDetail/` + `domain/detail/` |
| 选人助手 + 推荐 | `main/shards/auto-select/`(13) + `ongoing-game/champ-select-handoff` | `main/features/champSelect/` + `domain/champSelect/` |
| 自动化规则 | `auto-gameflow/`(10) + `auto-misc/`(6) + `auto-select/action-executor` | `main/features/automation/`（引擎只留主进程，删 `useAutoAccept`） |
| 游戏设置快照 | `game-client/settings-file-controller.ts` + `auto-champ-config/` | `main/features/gameSettings/` |
| 段位/榜单 | `data-adapter/analysis/relationship` + `player-tabs` | `main/features/rank/` |
| 英雄数据 101/opgg | `champion-data/`(10) + `data-adapter/champion-data/qq101*.ts` | `main/features/champions/` + `domain/champion` |
| 小窗 overlay | `window-manager/aux-window` + `cd-timer-window` | `main/features/overlay/` |
| 调试探针 | `renderer-debug/`(5) + `.agents/skills/league-akari-mcp-debug` | 保留，挂到新路由上 |
| 凭据/客户端 | `league-client/`(18) + `sgp/`(8) + `network/`(6) | `main/lcu`、`main/sgp`、`main/core/net` |

---

## 5. 分阶段迁移（strangler，可随时停）

### Phase 0 · 保护网（0.5–1 天）——**先做，否则后面全是盲改**
- 修 `design-parity.mjs:401-409`：`missing-actual` 计入失败（`missing-design` 仍可 ❓ 但至少统计）；
- 引入 `vitest`，先给已存在的纯 builder 加测试：`detailTimeline` / `detailSummary` / `detailScoreboard` / `details-table/score.ts` / `sgpGameAdapter`；
- 落 3 份 fixture：SGP 一页 20 局、LCU 一局、一局 timeline；
- 存档基线：typecheck / lint / build / parity 42 条结果。

**出口**：`npm test` 可跑且 ≥ 5 个测试文件；parity 对缺失节点会失败。

### Phase 1 · 收口 LCU 出口（1–2 天）
- 删除 `window.api.request` / `requestRaw` 通用逃逸口；`utils/request.ts` 只保留 `lcuGet/lcuWrite`；
- `discoverLcuCredentials` 不再返回给渲染层；`store/config.ts` 只留 `platformId/platformName/connected`；
- 7 个 `https.Agent` 合并为 `main/core/net.ts` 一个；3 套凭据缓存合并为 1 套（10s TTL + 失败不缓存）；
- 修 `views/game/index.vue:59-64` 的直连（改走 `lcuGet`）。

**出口**：全仓 `grep remotingAuthToken` 只剩 `src/main/**`；parity 全绿；战绩页首行 ≤ 1.5s 不变。

### Phase 2 · 契约 + 通用 IPC（2–3 天）
- 建 `shared/contract/`，把 60 条通道归并成 ~8 个 namespace、~45 个方法；
- `preload/index.ts` 压到 ~30 行，删 `index.d.ts`；
- 主进程 `main/core/ipc.ts` 统一 `{ok,data,error}` 与错误码（保留 `status:0`/404 语义）。

**出口**：新增一个方法只改 2 个文件；`index.d.ts` 不存在；typecheck 0 错误。

### Phase 3 · 域层下沉（3–5 天，先 record + matchDetail）
- `recordSource.ts` 迁入 `main/features/record/source.ts`（决策 + 熔断 + 回退）；
- 分页加请求令牌（修 `store/record.ts` 竞态），分页状态只留一份；
- 把 `useMatchDetail` / `useRecordData` / `useMatchRows` 里的推演搬进 `shared/domain/**`，配测试；
- composable 只剩 `ref` + 调用：`useRecordData` ≤ 120 行、`useMatchDetail` ≤ 200 行。

**出口**：`use*` 行数达标；source 决策/分页竞态有测试；探针结果与重构前逐字段一致。

### Phase 4 · 其余模块 + UI 瘦身（按需）
- champSelect / champions / rank 同样下沉；
- `EventFeed.vue`(932) 拆成 per-event 组件 + 事件类型注册表；
- `views/overlay/index.vue`(395) 补 composable。

**出口**：单文件 > 500 行只剩纯数据表；每模块至少 1 个纯函数测试文件。

---

## 6. 不照抄清单（照抄会变慢）

| Akari 的做法 | 为什么不抄 | kata-helper 用什么替代 |
| --- | --- | --- |
| `@Shard` + `reflect-metadata` + 装饰器 DI | 要 `oxc:false` + SWC 才能跑 `emitDecoratorMetadata`，构建链变脆；调试栈多一层 | 显式工厂 `createRecordFeature(deps)` + 一个 `main/features/index.ts` 汇总注册（≈40 行） |
| 主进程 MobX + 渲染 Pinia | 两套响应式心智 | 主进程plain class + 渲染 Pinia |
| `pinia-mobx-utils` 桥 | 同上 | 事件推送 + store 写入 |
| 5 个窗口 / i18n / self-update | 用不上，纯增负担 | 1 主窗 + 1 小窗 |
| `namespace:fn` 字符串路由 | 无编译期校验 | 同一个 router，但参数化 `<ContractMap>`（§3.3） |
| 1512 文件 / 34 shard | 颗粒度过细，导航成本高 | 按**功能**切 8–10 个 feature，内部再分层 |

---

## 7. 重构后要补的项目规范

1. `.agents/rules/arch.md` 增加"依赖方向"一节，并把 `token 只在主进程` 改成**可机器校验**的
   `grep -r remotingAuthToken src/renderer` 必须为空（写进 CI / 提交前脚本）。
2. 新增 `.agents/rules/feature.md`：新功能目录形状、`index.ts` 允许放什么、何时才拆 `*-loader/executor`
   （直接改写 Akari 的 `league-akari-shard-development/SKILL.md`，去掉装饰器部分）。
3. 新增 `.agents/rules/domain.md`：`shared/domain/**` 禁止 import electron/vue/axios；纯函数必须配
   `test-fixtures` 里的真实报文测试。
4. `AGENTS.md` 的"已知坑 Top 12"逐条标注：哪些已被架构消掉（如 #1 凭据缓存、#3 CSP），
   哪些仍需人工注意。

---

## 8. 风险

| 风险 | 缓解 |
| --- | --- |
| 大爆炸重写丢掉 12 个已知坑 | 严格按 Phase 走，每期都能独立发布；每期跑 parity + probe 对比 |
| Phase 1 改 token 边界导致 SGP 全挂 | SGP 的 bearer 本来就在主进程，只有 `appPort/token` 参数传递要改；先做 LCU 只读路径，再动 SGP 调用签名 |
| 域层搬移改变数值口径 | 迁移前后用同一批 fixture 跑断言，数值必须逐位相等；探针 `overview` 六个 tab 快照对比 |
| 契约层设计过度，8 个 namespace 变 20 个 | 以**现有通道**为输入反向归并，不预设架构；Phase 2 出口看"新增方法改几个文件" |
| 重构期想顺手换 UI | 禁止。设计对差是唯一视觉基准，重构期 parity 必须保持 0 diff |

---

## 9. 参考

- [LeagueAkari/LeagueAkari](https://github.com/LeagueAkari/LeagueAkari) — MIT，架构蓝本
- [Zzaphkiel/Seraphine](https://github.com/Zzaphkiel/Seraphine) — 仅思路（无 license）
- [PenguLoader](https://github.com/PenguLoader/PenguLoader) — 客户端注入参考
- [KebsCS/lcu-and-riotclient-api](https://github.com/KebsCS/lcu-and-riotclient-api) — LCU 文档
