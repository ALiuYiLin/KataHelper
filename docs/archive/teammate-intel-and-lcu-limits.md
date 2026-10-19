# 对局前情报：能拿到哪些数据 + LCU 的请求约束 + Riot 政策

选人（ban/pick）阶段关于**队友与对手**的情报能力调研。三部分：**能拿到什么**、**请求有什么约束**、**政策允许什么**。

调研时间：2026-10-14，在你本机客户端上实测（末尾附复现方法）。

---

## 0. 结论先行

| 问题               | 结论                                                                                                                               |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| 能拿到队友什么？   | 会话直接给身份/分路/补位/预选/技能/皮肤；补 2 次批量请求可拿到**名字+等级、段位+LP+胜场、常用英雄 top5**；战绩（胜负/KDA）需按人拉 |
| LCU 有请求限额吗？ | **没有文档化限额**（Riot 官方声明 LCU 不受支持），而且**响应里没有任何限流头** —— 实测无 `x-rate-limit*`、无 `retry-after`         |
| 会被封吗？         | 我无法复现：连续 12 次、并发 10 次全部 200，之后客户端 1ms 正常。真实代价是**未缓存请求会串行排队**（约 650ms/人）                 |
| 真正的硬约束       | ① 串行延迟（10 人 ≈ 6~7s）② 服务不受支持、随时可能变 ③ **Riot 政策：不得识别/分析被游戏隐藏的玩家**                                |
| 因此的设计         | 批量铺底（2 次拿 10 人）+ 战绩点谁拉谁 + 持久缓存 + 单飞串行 + **隐藏玩家/电脑直接跳过**                                           |

---

## 1. 会话直接给的（0 额外请求）

`GET /lol-champ-select/v1/session` → `myTeam[]` / `theirTeam[]`，每项是 `TeamBuilderDirect-ChampSelectPlayerSelection`（官方 schema 逐字段核对过）。

| 字段                                                              | 含义                                       | 验证                                      |
| ----------------------------------------------------------------- | ------------------------------------------ | ----------------------------------------- |
| `puuid` / `summonerId`                                            | 身份                                       | ✅ 实测；**电脑是 `summonerId: 0`**       |
| `gameName` / `tagLine`                                            | 名字#后缀                                  | ✅ 实测真人直接带（国服可用），电脑为空串 |
| `assignedPosition`                                                | 分路（`top/jungle/middle/bottom/utility`） | ✅                                        |
| `isAutofilled`                                                    | **是否补位**                               | ✅                                        |
| `championPickIntent`                                              | **正在预选的英雄**（hover，未锁定）        | ✅                                        |
| `championId`                                                      | 已锁定的英雄                               | ✅                                        |
| `spell1Id` / `spell2Id`                                           | 召唤师技能                                 | ✅                                        |
| `selectedSkinId` / `wardSkinId`                                   | 皮肤 / 守卫皮肤                            | ✅                                        |
| `cellId` / `pickTurn` / `pickMode`                                | 格子号 / 选人顺序 / 选人模式               | ✅（`pickTurn` 在自定义局实测为 0）       |
| `isHumanoid` / `playerType`                                       | 电脑判定辅助                               | ✅ 电脑 `isHumanoid: true`                |
| `nameVisibilityType` / `obfuscatedPuuid` / `obfuscatedSummonerId` | **名字被隐藏时的替代 id**                  | ⚠️ 见 §8：隐藏玩家**不许分析**            |

会话级还有：`bans{myTeamBans,theirTeamBans,numBans}`、`actions[][]`（谁在 ban/选、`isInProgress`、`completed`、`pickTurn`）、`localPlayerCellId`、`timer{phase,adjustedTimeLeftInPhase,totalTimeInPhase}`、`queueId`、`benchChampions`/`benchEnabled`（大乱斗替补席）、`trades`/`pickOrderSwaps`/`positionSwaps`。

> 不在选人阶段时该接口返回 **404 + `No active delegate`**，这是正常状态不是错误。

### 注意：`bans` 可能一直是空的

实测（自定义对局）：禁选动作在 `actions` 里是 `{type:'ban', completed:true, championId:67}`，但同一时刻 `session.bans` 仍是 `{myTeamBans:[], numBans:0, theirTeamBans:[]}`。
→ 只依赖 `bans` 会什么都显示不出来，要用「已完成的 ban 动作」兜底（本项目已这么做）。

---

## 2. 按 slot 能多拿的（会话对象之外）

`GET /lol-champ-select/v1/summoners/{slotId}` → `TeamBuilderDirect-ChampSelectSummoner`（仅 schema，未实测）：

| 字段                                                                                                    | 价值                                                |
| ------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| `banIntentChampionId`                                                                                   | **对方正在 ban 什么** —— 会话的玩家对象里没有       |
| `isActingNow` / `isDonePicking` / `isPickIntenting` / `activeActionType` / `areSummonerActionsComplete` | 「现在轮到谁」的精确状态                            |
| `showTrades` / `showSwaps` / `showPositionSwaps` / `positionSwapId`                                     | 能不能换 / 正在换                                   |
| `spell1IconPath` / `spell2IconPath` / `skinSplashPath`                                                  | 图标与原画路径（本项目 CSP 只放行 DDragon，用不上） |
| `pickSnipedClass`、`currentChampionVotePercentInteger`                                                  | 英雄被抢/被 ban 的类别、大乱斗投票百分比            |
| `isOnPlayersTeam` / `isSelf` / `isPlaceholder`                                                          | 阵营/自己/占位                                      |

---

## 3. 批量补全：10 个人只要 3 次请求

| 想要的信息                                 | 接口                                                                                                       | 返回                                                                          | 验证                      |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ------------------------- |
| 名字 / 头像 / 等级                         | `POST /lol-summoner/v2/summoners/puuid`<br>（body 是**裸 JSON 数组**，不是 `{puuids:[…]}`）                | `gameName`/`tagLine`/`profileIconId`/`summonerLevel`                          | ✅ 实测                   |
| **段位 + LP + 胜场 + 是否定级**            | `GET /lol-ranked/v1/social-leaderboard-ranked-queue-stats-for-puuids?queueType=RANKED_SOLO_5x5&puuids=[…]` | 以 **puuid 为 key 的 map**                                                    | ✅ 实测                   |
| **常用英雄 top5 + 等级 + 点数 + 总熟练度** | `POST /lol-champion-mastery/v1/scouting`（body = puuid 数组）                                              | `[{playerId, puuid, topMasteries[5], topSeasonChampions, totalMasteryScore}]` | ✅ 实测                   |
| 单人某英雄熟练度                           | `GET /lol-champion-mastery/v1/{puuid}/champion-mastery`                                                    | `championId/championLevel/championPoints/highestGrade…`                       | 仅 schema                 |
| 自己的熟练度                               | `GET /lol-champion-mastery/v1/local-player/champion-mastery`                                               | 同上（列表）                                                                  | ✅ 本项目已用             |
| **近期战绩（胜负/KDA/英雄）**              | `GET /lol-match-history/v1/products/lol/{puuid}/matches?begIndex=0&endIndex=N`                             | `LolMatchHistoryMatchHistoryList`                                             | ✅ 实测；**每人一次请求** |

### 3.1 段位那个接口的真实返回（实测）

```json
{
  "aea6fc9d-b2e2-5458-89df-c6f6e349c8d8": {
    "division": "III",
    "isProvisional": false,
    "leaguePoints": 13,
    "losses": 0,
    "miniSeriesProgress": "",
    "provisionalGameThreshold": 5,
    "provisionalGamesRemaining": 0,
    "queueType": "RANKED_SOLO_5x5",
    "ratedRating": 0,
    "ratedTier": "NONE",
    "tier": "PLATINUM",
    "wins": 14
  }
}
```

**比 `/lol-ranked/v2/tiers` 强**：后者只返回 `LolRankedAchievedTier {division, queueType, tier}` —— **没有 LP、没有胜场**。

> ⚠️ **`losses` 不可信**：我的真实战绩是 14 胜 17 负，这个接口给我 `wins:14, losses:0`（`league-ladders` 同样是 0）。
> **只用 `wins`；负场/胜率要么另找来源，要么只用「自己的」`/lol-ranked/v1/current-ranked-stats`。**

### 3.2 scouting 的真实返回（实测，节选）

```json
[
  {
    "playerId": 2968608269,
    "puuid": "0a642940-…",
    "topMasteries": [
      { "championId": 236, "championLevel": 12, "championPoints": 118561 },
      { "championId": 90, "championLevel": 10, "championPoints": 87243 }
    ],
    "topSeasonChampions": [],
    "totalMasteryScore": 299
  }
]
```

`topSeasonChampions` 实测为空数组（本赛季数据未填充），别指望它。

---

## 4. 换人 / 换位 / 屏蔽状态

| 用途                           | 路由                                                                                                                   |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| 当前换位/换英雄/换选人顺序请求 | `GET /lol-champ-select/v1/session/position-swaps`、`session/champion-swaps`、`session/pick-order-swaps`（各带 `{id}`） |
| 待处理（ongoing）              | `GET /lol-champ-select/v1/ongoing-position-swap`、`ongoing-champion-swap`、`ongoing-pick-order-swap`                   |
| 接受/拒绝/取消/发起            | 上述路由的 `POST …/{id}/accept                                                                                         | decline | cancel`与`…/request` |
| 我屏蔽了谁                     | `GET /lol-champ-select/v1/muted-players`、`POST /lol-champ-select/v1/toggle-player-muted`                              |

---

## 5. 开黑分组：会话里**没有**

官方 schema `TeamBuilderDirect-ChampSelectPlayerSelection` 里**没有任何 party 字段**（逐字段核对过；3605 个 DTO 里带 `party` 的只有聊天/大厅/hovercard 那几类）。

能做的三条真实路径：

1. **排队前**的大厅 `GET /lol-lobby/v2/lobby` 的 `members` —— 只能在进选人**之前**抓（本项目已用，且只在成员数 2~4 时采信，5 人无法区分「五排」和「五个路人」）
2. 队友**是你好友**时：`GET /lol-hovercard/v1/friend-info/{puuid}` 的 `partySummoners` → 能看出他和谁在一队（**仅好友**）
3. `GET /lol-chat/v1/friends` 的在线状态（`availability`）作为辅助

---

## 6. 明确拿不到的

- **隐藏分 / MMR**：没有任何接口暴露，而且政策禁止做 MMR/ELO 替代品（§8）
- **真实负场数**：上述段位接口的 `losses` 实测为 0，不可信
- **被游戏隐藏的玩家的任何信息**：`nameVisibilityType` + `obfuscatedPuuid` —— 技术上是拿不到，政策上是**不许去拿**（§8）
- **非好友的开黑分组**
- **别人的信誉/违规数据**：`lol-player-behavior/*`、`lol-honor-v2/*` 全是**查自己**的（举报反馈、reform card、荣誉等级），没有查别人的
- **批量战绩**：`/lol-match-history` 只有按人（`products/lol/{puuid}/matches`）、自己（`current-summoner`）、按局（`games/{gameId}`、`game-timelines/{gameId}`）、TFT 版 —— **没有合并多人的接口**

---

## 7. LCU 的请求约束（研究结论）

### 7.1 官方立场：LCU 不受支持，没有限额文档

[Riot 开发者文档 · League Client API](https://developer.riotgames.com/docs/lol#league-client) 原文：

> This service is **not officially supported** for use with third party applications.
> **NOTE: We provide no guarantees of full documentation, service uptime, or change communication for unsupported services.**

→ LCU **没有文档化的 rate limit**，也不保证可用性与变更通知。

### 7.2 Web API 的限流机制**不适用于** LCU

[Riot API 社区文档 · LCU](https://riot-api-libraries.readthedocs.io/en/latest/lcu.html) 指出 LCU 是本地 CEF ↔ C++ 库通信；而[Riot Web API 的限流](https://wardbox.github.io/whisper/docs/rate-limiting)是靠响应头做主动限流：

> 读取 `X-App-Rate-Limit` / `X-App-Rate-Limit-Count` / `X-Method-Rate-Limit` / `X-Method-Rate-Limit-Count`；三层限流：App 级、Method 级、Service 级 429（用 `Retry-After` 重试）

**LCU 不返回这些头** —— 实测三个接口的完整响应头只有：

```
access-control-allow-origin / access-control-expose-headers
cache-control: no-store
content-length / content-type / vary
```

**没有 `x-rate-limit*`、没有 `retry-after`** → 既没有限额可遵守，也没有信号可反应，Web API 那种「主动限流器」在 LCU 上是空转。

### 7.3 实测行为（本机 LCU）

| 场景                           | 结果                                                                    |
| ------------------------------ | ----------------------------------------------------------------------- |
| 首次拉**自己**战绩（5 局）     | 248ms                                                                   |
| 再次拉自己                     | **3~5ms**                                                               |
| 首次拉**别人**战绩             | **620ms / 676ms**                                                       |
| 再次拉同一人                   | **3~4ms**（客户端内部有缓存）                                           |
| **并发 5 个未缓存**（不同人）  | 全部 200，但**串行排队**：5 / 15 / 720 / 1311 / 1908ms，总计 **1911ms** |
| 连续 12 次不间隔（已缓存）     | 全 200，平均 **4ms**，**无 429**                                        |
| 并发 10 个（已缓存）           | 全 200，总计 **34ms**，单个 24~31ms                                     |
| 请求后立刻查 gameflow / 召唤师 | **1ms 正常**（客户端未被压垮）                                          |
| 不存在的 puuid                 | **400**（不是 429/封禁），276ms                                         |
| `endIndex=0 / 4 / 9 / 19`      | 返回体**都是 20007 字节**（按 puuid 缓存整页，缩小范围省不了流量）      |

### 7.4 结论

- **「请求过多会被封」没有证据支持**：无文档限额、无响应头、实测无 429、客户端无异常。
- **真实代价是串行延迟**：未缓存请求约 650ms/人，并发只是排队 → **10 人 ≈ 6~7 秒**，且期间自己的轮询也在同一个 LCU 后面排队。
- **不确定性在于服务本身**：LCU 不受支持，字段/参数随时可能变（本项目就遇到过：101 的 `version_id` 必须传版本名、`lane` 必须大写）。

---

## 8. Riot 政策（对本功能有直接影响）

以下引自 [Riot 开发者政策](https://developer.riotgames.com/docs/lol#developer-api-policy)：

> **Products cannot identify or analyze players who are deliberately hidden by the game.**
>
> Products may not provide any game-session-specific information that would be previously unknown to the player.
>
> Products cannot create alternatives for official skill ranking systems such as the ranked ladder. Prohibited alternatives include **MMR or ELO calculators**.
>
> Products must not use or incorporate information not present in the game client that would give players a competitive edge…
>
> If your product serves players, **you must register it with us** regardless of whether or not your product uses official documented APIs.

对应到「选人阶段看队友/对手」这个功能：

| 政策                               | 含义                                                                                                                             |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| 不得识别/分析被隐藏的玩家          | `obfuscatedPuuid` / `nameVisibilityType` 的玩家 **必须跳过**；任何"还原身份"的做法（拿别的接口反查）都越线。这不是优化，是硬规则 |
| 不得提供玩家原本不知道的对局内信息 | 展示「他自己的段位 / 常用英雄 / 战绩」属于帮玩家做判断，相对安全；「敌方打野现在在哪、大招还有几秒」这类明确不行                 |
| 不得做段位体系的替代品             | 用官方段位（tier/LP）没问题；**自己算隐藏分/MMR 不行**                                                                           |
| 面向玩家需登记                     | 严格说，面向玩家的产品（哪怕只用 LCU）需要向 Riot 登记                                                                           |

---

## 9. 由此得到的设计规则

| 措施                                                         | 真实理由                                                  |
| ------------------------------------------------------------ | --------------------------------------------------------- |
| 3 个批量接口铺底（名字段位/人、常用英雄/人，2 次覆盖 10 人） | 省掉 10 次首拉（每次 ~650ms）                             |
| 战绩**点谁拉谁**，不预取全场                                 | 避免 6~7s 串行等待                                        |
| 持久缓存（按 puuid，TTL 30~60 分钟）                         | 唯一能控制延迟的杠杆；命中后 3~5ms                        |
| 单飞队列 + 相邻请求间隔                                      | 实测并发会被 LCU 串行化，索性自己排队，避免阻塞自己的轮询 |
| 失败即退避 + 标记该 puuid 暂时不可用                         | 服务不受支持，失败要能降级，不要在轮询里重试              |
| **跳过隐藏玩家、跳过电脑（`summonerId===0`）**               | **政策要求**，顺带省请求                                  |
| 1s 轮询只碰会话，不碰战绩/熟练度                             | 轮询必须保持毫秒级                                        |
| **不实现** Web API 式主动限流器、不为"防封"加复杂退避        | LCU 没有限流头与 429 可退避，做了是空转                   |

---

## 10. 复现方法（接口变了或想重测时）

```bash
# 1) 看 LCU 到底有没有限流头（应只有 cors / cache-control / content-*）
node -e "…fetch('https://127.0.0.1:<port>/lol-match-history/v1/products/lol/<puuid>/matches?begIndex=0&endIndex=4')…
         for (const [k,v] of res.headers) console.log(k, v)"

# 2) 首拉 vs 缓存（别人的战绩）
#    第 1 次应 ~600ms，第 2 次应 3~5ms

# 3) 并发是否串行（5 个不同 puuid 一起发，看总耗时是否 ≈ 各次之和）

# 4) 有没有 429（连续 12 次 / 并发 10 次，看状态码集合是否只有 200）
```

凭据发现：进程命令行 → `lockfile` → `*_LeagueClientUx.log`；本机 LCU 端口会变（实测 54022 / 54547），每次都要重新发现。
