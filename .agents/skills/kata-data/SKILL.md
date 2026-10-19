---
name: kata-data
description: 判断 kata-helper 里某块数据该走 LCU 还是 SGP、字段口径是什么、为什么显示为空或不对。排查数据链路、加成新数据源时用。
---

# kata-data：数据源与字段口径

## 1. 先判断走哪条链路

| 数据 | 来源 | 说明 |
| --- | --- | --- |
| 当前召唤师 / 好友 / 大厅 / 选人会话 | **LCU** | 本地接口，快（已缓存凭据后 ~10ms） |
| 对局列表（含 10 人 stats） | **SGP 优先**，LCU 兜底 | LCU 列表只回我自己 1 个 participant |
| 单局详情（118 字段 × 10 人） | LCU 或 SGP 都行 | LCU ~1.4s，SGP ~0.3s |
| 时间线帧（每分钟） | LCU `game-timelines` 或 SGP | 两者帧率一致（60s/帧） |
| 技能加点 / 出装 / 伤害明细 | **SGP DETAILS** | LCU 没有 |
| 分路（`teamPosition`） | **SGP** | LCU `timeline.lane` 大量 `NONE` |
| 装备 id → 名称 | LCU `lol-game-data/assets/v1/items.json` | 名字随版本走 |

选择逻辑落在 `src/renderer/src/business/record/recordSource.ts`（熔断 30s）。

## 2. 取数（不改代码也能查）

```js
// 页面里直接调
const info = await window.api.gameInfo()
const cred = info.credentials            // { appPort, remotingAuthToken }
const me = (await window.api.lcuSummoner()).summoner
await window.api.lcuGet('/lol-summoner/v1/current-summoner')
await window.api.lcuMatchesCurrent()
await window.api.lcuGameDetail(gameId)
await window.api.lcuGameTimeline(gameId)
await window.api.sgpMatchList(puuid, 0, 20, { appPort: cred.appPort, remotingAuthToken: cred.remotingAuthToken })
await window.api.sgpPositionsBatch(puuid, 20, { ... })
```

业务层直接 import：

```js
const sgp = await import('/src/api/sgp.ts')
const d = await sgp.sgpGetGameDetails(gameId)          // 200 / 503 都可能
const src = await import('/src/business/record/recordSource.ts')
await src.fetchRecordPage(puuid, 0, 19, async () => ({ games: [], gameCount: 0 }))
```

## 3. 字段口径（容易弄错的）

| 指标 | 字段 | 注意 |
| --- | --- | --- |
| 造成伤害 | `totalDamageDealtToChampions` | 三段构成用 `physical/magic/trueDamageDealtToChampions`，之和 ≈ total |
| 承受伤害 | `totalDamageTaken` | **包含**小兵/防御塔，不只是英雄 |
| 金币 | `totalGold`（帧） | 累计赚取；不是余额（余额是 `currentGold`） |
| 补刀 | `totalMinionsKilled + neutralMinionsKilled` | `csPerMin` 用总时长算 |
| 参团率 | `(kills+assists)/队伍总击杀` | 队伍击杀要按 `teamId` 聚合 |
| 分路 | SGP `teamPosition` | LCU `timeline.lane` 不可信 |
| 伤害来源 | SGP `spellName` | `<id>active` = 装备；`summoner*`/`s5_summonersmite` = 召唤师技能；空 = 装备/符文特效（`docs/damage-sources.md`） |
| 队列/模式 | `queueId` + `gameMode` | 用 `common/gameModes.ts`，见 `docs/game-mode-reference.md` |

## 4. 常见“数据不对”的判据

| 现象 | 先查 |
| --- | --- |
| 列表有 0 行 | 进程在不在 → `fetchRecordPage` 的 `source`/`sgpError` → LCU `gameCount` |
| 详情空白 | `lcuGameDetail` 的 `status`，以及 `participants.length` 是否 10 |
| 时间线/事件空 | LCU `game-timelines` 是否有 `frames`；SGP 详情 `status` 是否 503 |
| 分路不对 | 是否用了 LCU `lane`（应改用 SGP `teamPosition`） |
| 伤害占比缺失 | 该局是否只有 1 个 participant（训练模式/重开）→ 队伍总伤害为 0 |
| 队列显示未知模式 | `queues.ts` 是否缺该 id；`gameModes.ts` 是否覆盖该 `gameMode` |

## 5. 已知不可靠（不要试图“修好”）

- 事件流反推金币：`ITEM_DESTROYED` 既表示合成消耗也表示使用消耗，误差 −27%~+10%
- 装备具体是哪一件：SGP 不给 id，只能标「装备伤害」
- SGP 总场次：不提供，用 LCU `gameCount` 近似
- SGP 限流：连续批量拉会 503，需要节流（并发 ≤3 + 退避）

## 6. 结论要贴证据

必须贴：接口 `status`、关键字段值、条数、耗时（ms）。
例：

```
sgpMatchList(puuid, 0, 20) → { games: 20, ms: 553 }
lcuGameTimeline(500918902959) → { status: 200, frames: 31, events: 110 }
```
