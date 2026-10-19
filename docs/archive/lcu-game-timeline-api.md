# 对局时间轴：`GET /lol-match-history/v1/game-timelines/{gameId}`

对局详情页「时间线」Tab、经济差曲线、目标事件流的**唯一**数据源。本文把这个接口能拿到的东西一次写全。

- 代码位置：渲染层 [`src/renderer/src/views/match/useMatchDetail.ts`](../src/renderer/src/views/match/useMatchDetail.ts)（拉取 + 派生）、[`types.ts`](../src/renderer/src/views/match/types.ts)（本地 DTO）
- 链路：`lcuGet('/lol-match-history/v1/game-timelines/{id}')` → 主进程 `axios` → `https://127.0.0.1:{appPort}`（basic auth `riot:<token>`）
- 界面：`views/match/TimelineTab.vue`（曲线 + 事件流）、`EventFeed.vue`、`GoldCurve.vue`、`RunesTab.vue`（15 分钟对线差）

> **数据来源说明**：字段定义取自 LCU 自己的 swagger（`C:\code\lcu-and-riotclient-api\lcu\swagger.json` 的
> `definitions.LolMatchHistoryMatchHistoryTimelineFrames` / `...TimelineFrame` / `...Event` / `...ParticipantFrame`，
> 共 4 个 DTO）；所有标「实测」的数字来自**本机国服客户端 6 局排位（queueId 420，2026-10-14）**的真实抓包：
> `11374433063 / 11375760699 / 11376020862 / 11376190675 / 11376374435 / 11376590914`，合计 641 个事件、210 帧。

---

## 0. 一页速查

| 项 | 实测值 |
| --- | --- |
| 返回结构 | `{ frames: [ { timestamp, participantFrames, events } ] }` |
| 帧节奏 | 每帧 1 分钟，首帧 `timestamp=0`，**末帧 ≈ 对局时长**；`帧数 = floor(gameDuration / 60) + 2`（6 局全对） |
| 每帧人数 | 恒 10 人（`participantFrames` 是 `"1"`~`"10"` 的字典） |
| 事件类型 | 实测只有 3 种：`CHAMPION_KILL` / `BUILDING_KILL` / `ELITE_MONSTER_KILL` |
| 每局事件数 | 81 ~ 151 |
| 响应体积 / 耗时 | 80 ~ 130 KB（**不压缩**）/ 21 ~ 155 ms |
| 事件对象字段 | **恒为 15 个**，不适用的字段是 `""` / `0` / `[]`，不是缺字段 |
| 需要游戏在跑吗 | **不需要**，只要客户端开着能查到这局即可 |
| 拿不到 | 技能加点、装备购买时间、逐次控制、伤害数字、视野事件、存活/血量、逐秒走位 |

---

## 1. 接口

| 项 | 值 |
| --- | --- |
| 方法 / 路径 | `GET /lol-match-history/v1/game-timelines/{gameId}` |
| 参数 | `gameId`（`uint64`，路径参数，实测 11 位数字，JS `number` 安全） |
| 授权 | LCU basic auth：用户名 `riot`，密码 = 客户端 `--remoting-auth-token`，`https://127.0.0.1:{appPort}` 自签证书 |
| 返回 DTO | `LolMatchHistoryMatchHistoryTimelineFrames` |
| 404 / 空 | 客户端不知道这局（太旧、别的账号、非本人可见）时拿不到；本项目实测 21 局全部有数据 |

### 真实耗时与体积

| gameId | 耗时 | 响应 |
| --- | --- | --- |
| 11376190675 | 155 ms | 80 KB |
| 11376374435 | 29 ms | 130 KB |
| 11376590914 | 21 ms | 85 KB |

`Content-Length` 与解压后大小相同 → **LCU 不做 gzip**，100 KB 级别的响应属于正常开销，别在渲染层对同一局反复拉。

---

## 2. 顶层结构

```json
{
  "frames": [
    {
      "timestamp": 0,
      "participantFrames": { "1": { /* 见第 4 节 */ }, "2": {}, "…": {}, "10": {} },
      "events": []
    }
  ]
}
```

`LolMatchHistoryMatchHistoryTimelineFrames` 只有一个属性 `frames`（`array<TimelineFrame>`）。

### 帧时间戳（真实样例：`11376590914`，对局 1705 s）

```
0, 60.02, 120.04, 180.12, 240.14, 300.17, 360.20, 420.21, 480.24, 540.25,
600.28, 660.29, 720.30, 780.32, 840.36, 900.36, 960.36, 1020.39, 1080.41,
1140.42, 1200.42, 1260.44, 1320.47, 1380.50, 1440.50, 1500.53, 1560.55,
1620.58, 1680.58, 1705.52            ← 最后这一帧是「对局结束」的收尾帧
```

（单位：秒。时间戳不是整 60000 的倍数，有 ±0.6 s 漂移。）

**帧数公式**（6 局验证）：

| gameId | gameDuration | 帧数 | `floor(d/60)+2` | 末帧 (ms) |
| --- | --- | --- | --- | --- |
| 11376590914 | 1705 s | 30 | 30 | 1705525 |
| 11376190675 | 1741 s | 31 | 31 | 1741868 |
| 11374433063 | 1868 s | 33 | 33 | 1868371 |
| 11376020862 | 1934 s | 34 | 34 | 1934925 |
| 11375760699 | 2006 s | 35 | 35 | 2006802 |
| 11376374435 | 2718 s | 47 | 47 | 2718002 |

⚠️ **不要假设"第 N 帧 = 第 N 分钟"**：因为末帧是收尾帧，`frames[i].timestamp` 才是真时间。做"第 15 分钟对线差"（本项目 `RunesTab`）要按 `timestamp` 找最接近 `900000` 的帧，不能按索引取 `frames[15]`。

---

## 3. `events`：15 个字段（含实测取值语义）

DTO `LolMatchHistoryMatchHistoryEvent` 的**完整**字段表：

| 字段 | 类型 | 含义 / 实测语义 |
| --- | --- | --- |
| `type` | string | 事件类型，见下节。**LCU 的 DTO 里没有枚举**，就是个 string |
| `timestamp` | int64 | 事件发生的游戏内毫秒（**比帧时间戳精确**，排序用这个） |
| `participantId` | int | 实测在 3 类事件里**恒为 0**（只有 `ITEM_*` / `SKILL_LEVEL_UP` / `WARD_PLACED` 这类才用它） |
| `killerId` | int | 击杀者 / 最后一击者的 participantId（1~10）；`0` = 不是英雄（小兵、塔、野怪、处决） |
| `victimId` | int | 被击杀的 participantId（仅 `CHAMPION_KILL` 有值，其余为 `0`） |
| `assistingParticipantIds` | int[] | 助攻者。实测 0~4 人：`0人×107 / 1人×202 / 2人×128 / 3人×50 / 4人×13` |
| `teamId` | int | ⚠️ **语义按事件类型不同**：`BUILDING_KILL` 是**被推方**阵营（实测 79/79 与 `killerId` 阵营相反，同方 0 次）；`CHAMPION_KILL` / `ELITE_MONSTER_KILL` **恒为 0** |
| `position` | `{x, y}` | 事件发生地的地图坐标。实测 3 类事件**全部非空** |
| `monsterType` | string | `ELITE_MONSTER_KILL` 用：`DRAGON` / `BARON_NASHOR` / `RIFTHERALD` / `HORDE` |
| `monsterSubType` | string | 龙的元素：`AIR_DRAGON` / `FIRE_DRAGON` / `EARTH_DRAGON` / `WATER_DRAGON` / `HEXTECH_DRAGON` / `CHEMTECH_DRAGON`（`ELDER_DRAGON` 本项目已映射但本次样本未出现）；非龙为 `""` |
| `buildingType` | string | `BUILDING_KILL` 用：`TOWER_BUILDING` / `INHIBITOR_BUILDING` |
| `towerType` | string | `OUTER_TURRET` / `INNER_TURRET` / `BASE_TURRET` / `NEXUS_TURRET`（水晶被推时是 `""`） |
| `laneType` | string | `TOP_LANE` / `MID_LANE` / `BOT_LANE` |
| `itemId` | int32 | 装备事件用；实测 3 类事件恒为 `0` |
| `skillSlot` | int | 技能加点用；实测 3 类事件恒为 `0` |

### 关键坑：事件对象字段恒为 15 个

6 局 641 个事件，**每个事件对象的字段数都正好是 15**——不适用的字段是**默认值**而不是缺失：

```
CHAMPION_KILL      buildingType=""  itemId=0  laneType=""  monsterType=""  monsterSubType=""
                   participantId=0  skillSlot=0  teamId=0  towerType=""  victimId=有值
ELITE_MONSTER_KILL teamId=0  victimId=0  participantId=0  itemId=0  skillSlot=0  buildingType="" …
BUILDING_KILL      monsterType=""  monsterSubType=""  victimId=0  participantId=0  itemId=0  skillSlot=0
```

所以「这个字段适不适用」**不能靠 `'x' in event` 判断**，只能靠 `type` + 空串/0 判断。
[`types.ts`](../src/renderer/src/views/match/types.ts) 里把字段声明成可选、注释写「不同类型只填各自的字段」是与实际不符的——不影响运行（读出来就是 `""`/`0`），但写新逻辑时别依赖「字段不存在」。

### 事件类型全集

LCU 的 DTO 没枚举 `type`；下面是 Riot Match-V5 时间线（同一套格式）的已知取值，✅ = 本项目 6 局实测出现过：

| 事件类型 | 实测 | 关键字段 |
| --- | --- | --- |
| `CHAMPION_KILL` | ✅ 500 次 | `killerId` / `victimId` / `assistingParticipantIds` / `position` |
| `BUILDING_KILL` | ✅ 83 次 | `buildingType` / `towerType` / `laneType` / `teamId`(=被推方) / `killerId` |
| `ELITE_MONSTER_KILL` | ✅ 58 次 | `monsterType` / `monsterSubType` / `killerId` / `position` |
| `CHAMPION_SPECIAL_KILL` | — | 一血/多杀/团灭（Match-V5 另有 `killType`，**LCU 的 DTO 里没有**） |
| `SKILL_LEVEL_UP` / `LEVEL_UP` | — | `participantId` / `skillSlot`（**没出现 = 技能加点顺序拿不到**） |
| `ITEM_PURCHASED` / `ITEM_SOLD` / `ITEM_DESTROYED` / `ITEM_UNDO` | — | `participantId` / `itemId`（**没出现 = 出装时间拿不到**） |
| `WARD_PLACED` / `WARD_KILL` | — | `participantId` / `killerId` |
| `TURRET_PLATE_DESTROYED` | — | `laneType` / `killerId` |
| `GAME_END` / `PAUSE_START` / `PAUSE_END` | — | — |
| `ASCENDED_EVENT` / `CAPTURE_POINT` / `CHAMPION_TRANSFORM` / `DRAGON_SOUL_GIVEN` | — | 轮换/特殊模式 |

**兜底写法**：`type` 白名单匹配，未知类型原样展示，别 `switch` 里 `throw`。

### 真实事件样例（原样抓包）

```json
{"assistingParticipantIds":[],"buildingType":"","itemId":0,"killerId":1,"laneType":"","monsterSubType":"","monsterType":"","participantId":0,"position":{"x":2431,"y":11980},"skillSlot":0,"teamId":0,"timestamp":166340,"towerType":"","type":"CHAMPION_KILL","victimId":6}
{"assistingParticipantIds":[],"buildingType":"","itemId":0,"killerId":2,"laneType":"","monsterSubType":"AIR_DRAGON","monsterType":"DRAGON","participantId":0,"position":{"x":9837,"y":4397},"skillSlot":0,"teamId":0,"timestamp":455317,"towerType":"","type":"ELITE_MONSTER_KILL","victimId":0}
{"assistingParticipantIds":[4],"buildingType":"TOWER_BUILDING","itemId":0,"killerId":5,"laneType":"BOT_LANE","monsterSubType":"","monsterType":"","participantId":0,"position":{"x":13866,"y":4505},"skillSlot":0,"teamId":200,"timestamp":864623,"towerType":"OUTER_TURRET","type":"BUILDING_KILL","victimId":0}
```

### `killerId = 0` 的情况（实测，别当成脏数据）

| 事件 | 出现次数 | 含义 |
| --- | --- | --- |
| `CHAMPION_KILL` | 2 / 500 | 非英雄击杀：处决、防御塔、野怪/小兵打死 |
| `BUILDING_KILL` | 4 / 83 | **小兵推的塔**（此时只能靠 `teamId` = 被推方来判阵营） |

---

## 4. `participantFrames`：每分钟 10 人快照

DTO `LolMatchHistoryMatchHistoryParticipantFrame`，字典 key 是 participantId 的**字符串**（`"1"`~`"10"`）：

| 字段 | 实测 | 说明 |
| --- | --- | --- |
| `participantId` | 1~10 | 与 `games/{gameId}` 里的 `participantId` 同一套编号 |
| `totalGold` | 非 0 | 这一分钟的总经济（曲线用它） |
| `currentGold` | 非 0 | 身上的钱（首帧 500 = 出门装前） |
| `level` | **1~20** | 实测最高 19/20（本次样本里出现过），**别按 18 硬编码上限** |
| `xp` | 0 起 | 经验 |
| `minionsKilled` | | 补刀（不含野怪） |
| `jungleMinionsKilled` | | 野怪击杀 |
| `position` | `{x, y}` | 该分钟瞬间的位置；x 实测 130~14589、y 135~14673（峡谷坐标约 0~15000） |
| `dominionScore` | **恒 0** | 2100 个采样点全 0，峡谷模式无意义 |
| `teamScore` | **恒 0** | 同上 |

真实首帧骨架：

```json
{
  "timestamp": 0,
  "participantFrames": {
    "1": { "currentGold": 500, "dominionScore": 0, "jungleMinionsKilled": 0, "level": 1,
           "minionsKilled": 0, "participantId": 1, "position": { "x": 603, "y": 611 },
           "teamScore": 0, "totalGold": 500, "xp": 0 }
  },
  "events": []
}
```

⚠️ 位置是**整分钟的一个瞬间**，不是轨迹。想判断"某人当时在不在龙坑"要留容差（见第 6 节）。

---

## 5. 配套接口（必须一起用）

时间轴里只有 `participantId` 这种数字，**必须**配 `games/{gameId}` 才能变成人。

| 用途 | 路径 | 关键字段（实测） |
| --- | --- | --- |
| 对局列表 | `GET /lol-match-history/v1/products/lol/current-summoner/matches?begIndex=0&endIndex=N` | `{ accountId, platformId, games: { gameBeginDate, gameCount, gameEndDate, gameIndexBegin, gameIndexEnd, games: [Game] } }`。⚠️ 实测 `endIndex=40` 只回 6 局（`gameCount=6`）——**LCU 只给最近一小段窗口**，不是分页无限翻 |
| 对局详情 | `GET /lol-match-history/v1/games/{gameId}` | **16 个顶层字段**（实测）：`endOfGameResult / gameCreation / gameCreationDate / gameDuration / gameId / gameMode / gameModeMutators / gameType / gameVersion / mapId / platformId / queueId / seasonId / participantIdentities / participants / teams` |
| participantId → 人 | 同上 `.participantIdentities[]` | `{ participantId, player: { puuid, gameName, tagLine, summonerName, profileIcon, platformId, accountId(=0), currentAccountId(=0), matchHistoryUri } }`。名字要拼 `gameName#tagLine`，`summonerName` 实测是空串 |
| 英雄/技能/位置 | 同上 `.participants[]` | `{ participantId, championId, spell1Id, spell2Id, teamId, stats, timeline }`；`timeline.lane/role` 有值（如 `JUNGLE`/`NONE`），但 **`goldPerMinDeltas` 等 5 个分均差值对象实测全是 `{}`** —— 分均数据只能自己用 frames 算 |
| 阵营级统计 | 同上 `.teams[]` | `{ teamId, win, firstBlood, firstDargon(拼写如此), firstTower, firstInhibitor, dragonKills, baronKills, riftHeraldKills, hordeKills, towerKills, inhibitorKills, bans[] }`。⚠️ **`win` 是字符串 `"Win"` / `"Fail"`**，不是布尔 |

### 交叉验证（6 局全部一致）

用 `teamId` 把时间轴里的 `ELITE_MONSTER_KILL` 按击杀方阵营分组，和 `teams[].dragonKills / baronKills / riftHeraldKills` 完全对得上：

| gameId | 时间轴 dragon(100/200) | `teams[]` dragonKills | baron | herald |
| --- | --- | --- | --- | --- |
| 11374433063 | 3 / 2 | 3 / 2 | 1 / 0 | 1 / 0 |
| 11375760699 | 1 / 3 | 1 / 3 | 1 / 1 | 0 / 1 |
| 11376590914 | 0 / 3 | 0 / 3 | 0 / 0 | 0 / 1 |

顺带确认：`participants[].stats` 共 **118 个字段**，`totalTimeCrowdControlDealt`（全场控制总秒数，如 67）、`timeCCingOthers`（4）、`visionScore`（12）都有值，但 **`objectivesStolen` / `objectivesStolenAssists` 字段根本不存在**，`totalPlayerScore` / `totalScoreRank` 恒为 0。

---

## 6. 这接口能做什么分析（都已验证可行）

| 分析 | 做法 | 状态 |
| --- | --- | --- |
| 经济差曲线 | 每帧 `participantFrames` 按 `teamId` 求和 `totalGold` | ✅ 已落地（`GoldCurve.vue`） |
| 15 分钟对线差 | 找 `timestamp` 最接近 900000 的帧，比对位两人的 `totalGold` / `minionsKilled+jungleMinionsKilled` | ✅ 已落地（`RunesTab.vue`） |
| 目标事件流 | 过滤 `ELITE_MONSTER_KILL` + `BUILDING_KILL` + 首杀 | ✅ 已落地（`EventFeed.vue`） |
| 小龙计数 | 按 `timestamp` 顺序数 `monsterType === 'DRAGON'` | ✅ |
| 中立资源参与率 | `killerId` + `assistingParticipantIds` 按人聚合，分母用本队资源数 | ✅ 直接可算（见下） |
| 关键团战 | 用 `CHAMPION_KILL` 的 `timestamp` 做时间聚类（±15~20 s），结合 `assistingParticipantIds` 算参团人数 | ✅ 事件里有全部信息 |
| 一血 / 团灭 | 第一个 `CHAMPION_KILL` = 一血；`victimId` 覆盖整队 = 团灭 | ✅ |
| 抢龙（粗筛） | 见下 | ⚠️ 只能粗筛，误报高 |
| 逐次关键控制 | — | ❌ 做不到（见第 7 节） |

### 抢龙：用事件自带的坐标当圆心

`ELITE_MONSTER_KILL` 的 `position` 就是龙坑/大龙坑的位置（实测小龙 `{9837, 4397}`），所以**不需要硬编码地图坐标**：取时间戳最接近的帧，数两队在 2000 单位内的人数即可。

实测 6 局 34 条大小龙事件，用「对方在附近的人更多」判「疑似抢龙」→ 命中 **8 条**，但里面明显有噪声（例如 `11376020862 16:49` 双方 0 人、`11374433063 07:35` 双方 0 人，根本判不出来）。原因：时间轴**没有血量/存活状态**，位置又只是整分钟快照。

结论：这个判据只能当**粗筛**，别当结论用。要准确的"抢龙"标记，只有两条路：

1. 回放中轮询游戏内 API `https://127.0.0.1:2999/liveclientdata/eventdata`，`DragonKill` 事件直接带 `stolen: bool`；
2. Riot 官方 Match-V5 的 participant `objectivesStolen`（LCU 这边没有，见第 5 节）。

### 中立资源参与率（小龙 / 大龙 / 峡谷先锋 / 三虫）

**能算，而且不用推算**：`ELITE_MONSTER_KILL` 自带 `killerId` + `assistingParticipantIds`，这就是游戏自己判定
的「参与了这次中立资源击杀」，和英雄击杀用同一套口径 —— 不需要坐标、不需要血量。

```
资源参与率 = 我在「我方拿到的资源事件」里被记名（击杀或助攻）的次数
           ÷ 我方拿到的资源事件总数                       ← 建议口径：反映「我积不积极」

争夺参与率 = 我在「任意阵营的资源事件」里被记名的次数
           ÷ 全场资源事件总数                             ← 含被抢，分母更大
```

两种口径差别不小：实测 `11376020862` 那局蓝方只拿到 2 个资源，队里 4 个人的第一种口径参与率是
**0%** —— 不是他们不参团，而是队伍整体一个资源都没拿到。

**数据支持（6 局实测）**：

| 要算的东西 | 字段 | 实测 |
| --- | --- | --- |
| 四类资源齐不齐 | `monsterType` | ✅ `DRAGON` 26 / `HORDE` 18 / `BARON_NASHOR` 8 / `RIFTHERALD` 6（共 58 个） |
| 谁最后一击 | `killerId` | ✅ 58/58 有值；**从不出现在 assist 列表里**（重叠 0 次），语义干净 |
| 谁参与了 | `assistingParticipantIds` | ✅ 44/58 非空（75.9%），其余 14 个是真·单刷 |
| 归哪一方 | `killerId` → `games/{gameId}` 的 `teamId` | ✅（事件自己的 `teamId` 恒 0） |
| 分母交叉验证 | `teams[].dragonKills / baronKills / riftHeraldKills / hordeKills` | ✅ 与事件计数逐局一致 |

**算出来的样子**（按「召唤师技能带不带惩戒」分组，原因见第 8 节第 12 条）：

| 分组 | 人数 | 资源参与率 | 人均单局参与 | 零参与人数 |
| --- | --- | --- | --- | --- |
| 打野（带惩戒） | 12 | **96.6%** | 4.67 次 | 0 |
| 非打野 | 48 | **29.3%** | 1.42 次 | 16 |

| 资源 | 6 局个数 | 被记名人次 | 平均每条几个人 |
| --- | --- | --- | --- |
| 大龙 | 8 | 26 | **3.2 人**（最像团战） |
| 小龙 | 26 | 71 | 2.7 人 |
| 峡谷先锋 | 6 | 13 | 2.2 人 |
| 三虫 | 18 | 30 | **1.7 人**（最容易单刷） |

**五个必须知道的坑**：

1. **单局样本太粗，不能单局展示百分比。** 分母只有 1~7 个，实测 60 人里 **16 个 0%、11 个 100%**，两极化。
   而且峡谷先锋**每局固定只有 1 个** → 单局非 0 即 100，纯噪声。要做得有意义至少聚合 **20~50 局**，而
   LCU 只给最近一小段（本次只有 6 局）→ 必须自己落库累积。
2. **别用坐标去"补"参与率。** 位置只有每分钟一个快照，事件时刻最近的帧最多差 ±30 s。实测
   **79 人次被记名但不在事发帧 2000 单位内**，**35 人次在附近却没被记名** —— 位置法在这里是负资产。
3. **assist ≠ 拿到资源的一方。** 实测 **11 个事件里有 16 人次是"输的一方"被记名**（例：`11374433063` 12:53
   的小龙被蓝方拿走，红方仍拿到 2 个助攻）。所以 assist 的口径更接近「最近对这只野怪造成过伤害/在附近的
   人」，不是「赢的那队」。这条对抢龙分析同样是新信息。
4. **别拿它评判玩家水平**：打野 96.6% 是结构性的，非打野 29.3% 更多取决于队伍打法。适合做「我这局的资源
   参与度对比队友」或打野复盘，不适合当评分。
5. 展示上用「本局参与了 X/Y 个资源」这种原始人次，百分比只在**跨局聚合**里给，并且按资源类型分开
   （四类口径差别很大：3.2 人/条 vs 1.7 人/条）。

---

## 7. 拿不到的东西（别浪费时间找）

| 拿不到 | 原因 |
| --- | --- |
| **技能加点顺序** | 6 局 641 个事件里没有 `SKILL_LEVEL_UP`；`games/{gameId}` 里也没有逐级加点字段 |
| **出装顺序 / 购买时间** | 没有 `ITEM_PURCHASED`；只有最终 `item0..item5` + 饰品 `item6` |
| **逐次控制（关键控制链）** | 官方接口全都没有。`stats.totalTimeCrowdControlDealt` / `timeCCingOthers` 只是**全场累计秒数** |
| **伤害数字** | 事件里没有伤害；只有 `games/{gameId}` 的全场 `totalDamageDealtToChampions` 之类的聚合 |
| **视野事件** | 没有 `WARD_PLACED` / `WARD_KILL`（只有全场 `wardsPlaced` / `visionScore`） |
| **血量 / 存活 / 蓝量** | `participantFrames` 里没有 hp 字段 |
| **逐秒走位** | 位置只有每分钟一个快照 |
| **评分 / MVP** | `totalPlayerScore` / `totalScoreRank` 恒 0 |

---

## 8. 坑清单

1. **事件字段恒为 15 个**，不适用的是 `""`/`0`/`[]` —— 别用 `in` 判断字段是否存在。
2. **`teamId` 语义不一致**：`BUILDING_KILL` 是**被推方**（要反一下），`CHAMPION_KILL` / `ELITE_MONSTER_KILL` **恒 0**（要靠 `killerId` 反查阵营）。本项目 [`useMatchDetail.ts`](../src/renderer/src/views/match/useMatchDetail.ts) 的 `eventTeam()` 就是这么写的。
3. **`killerId` 可能是 0**（小兵推塔、处决）。
4. **末尾有一帧收尾帧**，`frames[i]` ≠ 第 i 分钟；一切按 `timestamp` 算。
5. **事件时间精度高于帧**：排序/展示用 `event.timestamp`，找不到就回落到 `frame.timestamp`。
6. **`games/{gameId}.teams[].win` 是字符串 `"Win"`/`"Fail"`**，不是 boolean。
7. **`participants[].timeline` 的分均差值对象全是 `{}`**，别用。
8. **LCU 不做 gzip**，单局 80~130 KB；渲染层对同一 `gameId` 只拉一次（本项目用 `Map` 缓存 + `detailRequested` 去重）。
9. **窗口有限**：`products/lol/{puuid}/matches` 只给最近一小段（本次 `endIndex=40` 只回 6 局）。
10. **只要客户端开着就能查，不需要游戏在跑**——这点和 `lol-replays/*`（必须先 `watch` 起游戏进程）完全不同。
11. `level` 实测到过 19/20，别按 18 截断。
12. **`participants[].timeline.lane` 不可靠，别用它判位置**：实测 60 人里 **22 个被标成 `JUNGLE`**（每局只该有
    2 个 = 12），其中 **10 个根本没带惩戒**；`TOP` 只标出 3 个（应该有 12 个）。判位置的可靠办法是看召唤师
    技能里有没有**惩戒**（`spell1Id`/`spell2Id` = `11`）。
    ⚠️ 项目里 [`useMatchDetail.ts`](../src/renderer/src/views/match/useMatchDetail.ts) 的 `positionOf()` 和
    `RunesTab` 的 15 分钟对线差都依赖 `lane`/`role`，lane 误标的局会把对位排错。

---

## 9. 冒烟验证脚本

国服客户端不写 `lockfile`（0 字节），进程命令行也读不到（ACE 提权）。可用的是 `LeagueClientUx` 的启动日志：

```powershell
# 1) 找安装目录：%ProgramData%\Riot Games\RiotClientInstalls.json 里有路径
#    本机 = E:\WeGameApps\英雄联盟
$install = 'E:\WeGameApps\英雄联盟'
$log = Get-ChildItem "$install\LeagueClient" -Filter '*_LeagueClientUx.log' |
  Sort-Object LastWriteTime -Descending | Select-Object -First 1
$text = Get-Content $log.FullName -Raw
$port = [regex]::Match($text, '--app-port=["'']?(\d+)').Groups[1].Value
$tok  = [regex]::Match($text, '--remoting-auth-token=["'']?([^\s"'']+)').Groups[1].Value
$auth = 'Basic ' + [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes("riot:$tok"))
$base = "https://127.0.0.1:$port"

# 2) 最近一局
$list = Invoke-RestMethod "$base/lol-match-history/v1/products/lol/current-summoner/matches?begIndex=0&endIndex=1" -Headers @{Authorization=$auth} -SkipCertificateCheck
$id = $list.games.games[0].gameId

# 3) 时间轴
$tl = Invoke-RestMethod "$base/lol-match-history/v1/game-timelines/$id" -Headers @{Authorization=$auth} -SkipCertificateCheck
"帧数=$($tl.frames.Count)  事件数=$(($tl.frames | ForEach-Object { $_.events } | Measure-Object).Count)"
$tl.frames | ForEach-Object { $_.events } | Group-Object type | Select-Object Name, Count
```

> `-SkipCertificateCheck` 需要 PowerShell 7（`pwsh`）。项目主进程走 `axios` + `https.Agent({ rejectUnauthorized: false })`。
> 注意 `127.0.0.1` 在 `no_proxy` 里，所以 LCU 调用**不经过环境代理**；而 DDragon 那类外网请求会被 `https_proxy` 接管
> （代理挂掉时表现为 `ECONNRESET`，见 `src/main/index.ts` 顶部那段全局关证书校验的历史遗留）。

---

## 10. 相关文档

- 对局详情页的实现与"拿不到的数据"清单：[`src/renderer/src/views/match/mock.ts`](../src/renderer/src/views/match/mock.ts)
- 接口机会盘点：[`docs/lcu-api-opportunities.md`](lcu-api-opportunities.md)
- LCU 通用调用方式与鉴权：[`docs/api.md`](api.md)
