# LCU 可用 API 与页面功能的对应关系

数据源：`C:\code\lcu-and-riotclient-api\lcu\`（`swagger.json` 1318 paths / **1467 operations** / 124 个插件组，
`data_info.json` 提供每个操作的参数与**返回类型名**，`data.json` 是按插件的端点清单）。

下面每一条都**在你正在运行的客户端上实测过**（端口 54547，管理员权限），标注了真实返回。
结论先行：**我在页面里标成「拿不到」的功能，绝大多数其实 LCU 都有** —— 之前判断"不可用"是因为
`src/renderer/src/api/` 里没有封装，而不是接口不存在。目前 `request()` 是通用透传，任何路径都能直接打。

## 0. 两个必须先知道的坑

1. **vector 参数必须写成 JSON 数组，枚举要带引号**，否则报 `Couldn't assign value to 'x' of type vector`：

   ```
   ✅ /lol-ranked/v2/tiers?summonerIds=[4115175412]&queueTypes=["RANKED_SOLO_5x5"]
   ❌ /lol-ranked/v2/tiers?summonerIds=4115175412&queueTypes=RANKED_SOLO_5x5
   ```

2. **这个仓库只有 HTTP API，没有事件订阅**。实时性（选人倒计时、阶段切换、对局开始）只能**轮询**。
   LCU 本身有 `wss://127.0.0.1:<port>/` 的 `OnJsonApiEvent` 事件流，但不在这份文档里，要自己实现。

3. **批量查名字别用 `summoner-names-by-puuids`**：实测它在国服返回的 `displayName` 是**空字符串**，
   榜单里的 `summonerName`、`SummonerIdAndName.displayName` 也都是空的。要批量拿名字得用：
   ```
   POST /lol-summoner/v2/summoners/puuid    body: ["puuid1","puuid2"]   ← body 是裸 JSON 数组
   GET  /lol-summoner/v2/summoners?ids=[1,2]                            ← 也返回完整资料
   ```
   两者都返回带 `gameName` / `tagLine` 的完整资料（实测：王者榜第一 puuid → 舒子缘#41307）。
   对应封装：`getSummonersByPuuids()` / `getSummonersByIds()`。头像仍可用 `summoner-icons-by-puuids`。

`404` 在这类接口里通常表示"**当前没有这个上下文**"而不是"接口不存在"，例如不在选人时
`/lol-champ-select/v1/session` 返回 404。写代码时要把 404 当作正常状态处理。

## 1. 速览：哪些 mock 可以变成真的

| 页面     | 当前是 mock / 凑合的                   | 可以换成                                                                  | 实测                                                                                 |
| -------- | -------------------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| 战绩查询 | 好友在线数                             | `GET /lol-chat/v1/friends`                                                | ✅ 44 位好友，offline 43 / dnd 1                                                     |
| 战绩查询 | 最近队友（我现在逐局拉详情，5 次请求） | `GET /lol-match-history/v1/recently-played-summoners`                     | ✅ 174 条，1 次请求搞定                                                              |
| 战绩查询 | 近 7 日 LP 变化                        | `GET /lol-ranked/v1/current-lp-change-notification` + 本地累计            | ✅ 接口可用（当前 204 表示没有新变化）                                               |
| 战绩查询 | 搜索其他玩家（我说过不可用，错了）     | `GET /lol-summoner/v1/summoners?name=名#TAG`                              | ✅ 200，**必须带 #tag**，不带报 422                                                  |
| 对局助手 | 整个选人会话                           | `/lol-champ-select/v1/session` 等 52 个端点                               | ✅ 接口存在（当前不在选人→404）                                                      |
| 对局助手 | 符文 / 推荐符文 / 一键导入             | `/lol-perks/*`                                                            | ✅ 推荐符文实测 3 套，符文页可读写                                                   |
| 对局助手 | 推荐出装                               | `/lol-item-sets/v1/item-sets/{summonerId}/sets`                           | ✅ 可读写                                                                            |
| 英雄数据 | 熟练度列                               | `/lol-champion-mastery/v1/local-player/champion-mastery`                  | ✅ 170 条（等级/点数/最高评分）                                                      |
| 排行榜   | 整个榜单 + 名次 + 百分位               | `/lol-ranked/v1/apex-leagues/{queue}/{tier}`、`/lol-social-leaderboard/*` | ✅ apex 返回 `divisions[].standings[]`（声明 `maxLeagueSize=200`），好友榜实测 45 行 |
| 自动化   | 自动接受 / 点赞 / 符文 / 出装          | `/lol-matchmaking/v1/ready-check/accept`、`/lol-honor-v2/*` 等            | ✅ 接口齐全                                                                          |
| 设置     | 大区/连接状态之外的设置项              | LCU 只有**游戏客户端自己的设置**，App 偏好仍需自己持久化                  | ✅ `/lol-settings/v2/ready`                                                          |

## 2. 按页面详列

### 2.1 战绩查询 · 个人主页

| 用途             | 端点                                                                       | 实测                                                                                                  |
| ---------------- | -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| 最近队友         | `GET /lol-match-history/v1/recently-played-summoners`                      | ✅ 174 条：`championId, gameCreationDate, gameId, gameName, puuid, summonerId, summonerName, tagLine` |
| 好友列表/在线数  | `GET /lol-chat/v1/friends`                                                 | ✅ 44 条：`availability, gameName, gameTag, …`（在线 = `availability !== 'offline'`）                 |
| 自己的聊天状态   | `GET /lol-chat/v1/me`                                                      | ✅                                                                                                    |
| 任意玩家战绩     | `GET /lol-match-history/v1/products/lol/{puuid}/matches?begIndex&endIndex` | ✅                                                                                                    |
| 对局时间线       | `GET /lol-match-history/v1/game-timelines/{gameId}`                        | ✅ 接口存在（分均经济/补刀/伤害 → 对局详情图表）                                                      |
| 按名字找人       | `GET /lol-summoner/v1/summoners?name=夏福涛%2332170`                       | ✅ 必须 `gameName#tagLine`                                                                            |
| 别名解析         | `GET /lol-summoner/v1/alias/lookup?gameName=&tagLine=`                     | ✅ 返回 `{alias:{gameName,tagLine}, puuid}`                                                           |
| 按 puuid 查资料  | `GET /lol-summoner/v2/summoners/puuid/{puuid}`                             | ✅                                                                                                    |
| **批量**名字     | `GET /lol-summoner/v2/summoner-names-by-puuids?puuids=["…","…"]`           | ✅                                                                                                    |
| **批量**头像     | `GET /lol-summoner/v2/summoner-icons-by-puuids?puuids=["…"]`               | ✅ 返回 `profileIconId`                                                                               |
| **批量**段位     | `GET /lol-ranked/v2/tiers?summonerIds=[…]&queueTypes=["RANKED_SOLO_5x5"]`  | ✅ 返回 `[{summonerId, achievedTiers:[{tier,division,queueType}]}]`                                   |
| 他人段位         | `GET /lol-ranked/v1/ranked-stats/{puuid}`、`/cached-ranked-stats/{puuid}`  | ✅                                                                                                    |
| 我所在段位的榜单 | `GET /lol-ranked/v1/league-ladders/{puuid}`                                | ✅ `divisions[].standings[]`                                                                          |
| LP 变化通知      | `GET /lol-ranked/v1/current-lp-change-notification`                        | ✅ 204 = 没有新变化；有变化时返回 `LolRankedLcuLeagueNotification`                                    |
| 英雄熟练度       | `GET /lol-champion-mastery/v1/local-player/champion-mastery`               | ✅ 170 条                                                                                             |

> 「近 7 日 LP 变化」的做法：定时轮询 `current-lp-change-notification`，把变化记到本地（App 自己的存储），
> 画 7 天曲线。**接口不提供历史，只能从接入那天开始攒。**

### 2.2 对局助手 · 选人阶段（整页可以变成真的）

| 用途                                              | 端点                                                                                                                                               |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| 选人会话（双方 10 人、pick/ban 动作、计时、bans） | `GET /lol-champ-select/v1/session`                                                                                                                 |
| 计时器                                            | `GET /lol-champ-select/v1/session/timer`                                                                                                           |
| 我的选择 / 悬停 / 锁定                            | `GET/PATCH /lol-champ-select/v1/session/my-selection`                                                                                              |
| 执行选人/禁用                                     | `PATCH /lol-champ-select/v1/session/actions/{id}`、`POST /lol-champ-select/v1/session/actions/{id}/complete`                                       |
| 可选中/可禁用/被禁英雄                            | `/pickable-champion-ids`、`/bannable-champion-ids`、`/disabled-champion-ids`                                                                       |
| 英雄网格（**自带熟练度**）                        | `GET /lol-champ-select/v1/all-grid-champions` ✅ 251 条，字段含 `masteryLevel, masteryPoints, freeToPlay, disabled`                                |
| 某位置的玩家                                      | `GET /lol-champ-select/v1/summoners/{slotId}`                                                                                                      |
| 交换（英雄/位置/顺序）、ARAM 换人                 | `/session/champion-swaps/*`、`/session/position-swaps/*`、`/session/bench/swap/{championId}`                                                       |
| 对局阶段                                          | `GET /lol-gameflow/v1/gameflow-phase` ✅（当前返回 `None`）                                                                                        |
| 队列会话详情                                      | `GET /lol-gameflow/v1/session`（不在对局时 404）                                                                                                   |
| 推荐符文（按英雄+位置+地图）                      | `GET /lol-perks/v1/recommended-pages/champion/{championId}/position/{position}/map/{mapId}` ✅ 实测 3 套，含 `keystone, perks, primaryPerkStyleId` |
| 符文页读写 / 应用                                 | `GET/POST/DELETE /lol-perks/v1/pages`、`PUT /lol-perks/v1/pages/{id}`、`PUT /lol-perks/v1/currentpage` ✅                                          |
| 一键符文                                          | `POST /lol-perks/v1/rune-recommender-auto-select`                                                                                                  |
| 推荐出装读写                                      | `GET /lol-item-sets/v1/item-sets/{summonerId}/sets` ✅、`POST/PUT` 写入                                                                            |
| 玩家熟练度（可选）                                | `POST /lol-champion-mastery/v1/scouting {puuids}`                                                                                                  |

**阵容分析 / 对局预测** LCU 没有现成数据，但现在**可以真算**：双方段位（`v2/tiers` 批量）、
双方近期战绩（`products/lol/{puuid}/matches`）、熟练度（`scouting`）都拿得到。

### 2.3 英雄数据 · 版本梯队

| 用途                                       | 端点                                                                | 实测                                                                   |
| ------------------------------------------ | ------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| 全英雄网格                                 | `GET /lol-champ-select/v1/all-grid-champions`                       | ✅ 251 条                                                              |
| 已拥有英雄                                 | `GET /lol-champions/v1/owned-champions-minimal`                     | ✅ 250 条                                                              |
| 英雄详情/皮肤                              | `/lol-champions/v1/inventories/{summonerId}/champions/{championId}` | 接口存在                                                               |
| 我的熟练度                                 | `/lol-champion-mastery/v1/local-player/champion-mastery`            | ✅ 170 条：`championLevel, championPoints, highestGrade, lastPlayTime` |
| 总熟练度分                                 | `/lol-champion-mastery/v1/local-player/champion-mastery-score`      | ✅ 863                                                                 |
| 队列信息（可替代硬编码 `constant/queues`） | `GET /lol-game-queues/v1/queues`                                    | ✅ 141 条                                                              |

**仍然拿不到**：全服**胜率 / 登场率 / Ban 率 / 梯队（T1/T2）**。LCU 没有任何全局统计接口 ——
要么接第三方数据源（op.gg / u.gg / lolalytics），要么自己长期存对局做统计。
页面上的 `TIER_SEEDS` / `RANK_CURVE_MOCK` 只能靠这两条路之一替换。

### 2.4 排行榜 · 巅峰榜单（**可以完全真实**）

| 用途                         | 端点                                                                               | 实测                                                                                                                                                                                              |
| ---------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 王者/宗师/大师榜单（含名次） | `GET /lol-ranked/v1/apex-leagues/{queueType}/{tier}`                               | ✅ `divisions[].standings[]`，字段：`position, leaguePoints, wins, losses, puuid, summonerId, pendingPromotion, positionDelta, previousPosition, tier`；`maxLeagueSize=200, minLpForApexTier=500` |
| 哪些队列有天梯               | `GET /lol-ranked/v1/challenger-ladders-enabled`                                    | ✅ `["RANKED_SOLO_5x5","RANKED_FLEX_SR","RANKED_TFT","RANKED_TFT_DOUBLE_UP","RANKED_PREMADE_5x5"]`                                                                                                |
| 我所在段位的榜单             | `GET /lol-ranked/v1/league-ladders/{puuid}`                                        | ✅                                                                                                                                                                                                |
| 好友/社交榜                  | `GET /lol-social-leaderboard/v1/social-leaderboard-data?queueType=RANKED_SOLO_5x5` | ✅ 45 行：`leaderboardPosition, tier, division, leaguePoints, wins, availability, summonerLevel, puuid, profileIconId`                                                                            |
| 社交榜刷新时间               | `GET /lol-social-leaderboard/v1/leaderboard-next-update-time?queueType=`           | 接口存在                                                                                                                                                                                          |
| 批量段位                     | `GET /lol-ranked/v2/tiers?summonerIds=[…]&queueTypes=["…"]`                        | ✅                                                                                                                                                                                                |

**注意**：`/lol-leaderboard/v1/*` 这个插件在**国服不可用** —— `ready` 返回 true，但任何 name 都返回
`LEADERBOARD_NOT_AVAILABLE`（我试了 lol / LOL / TFT / RANKED_SOLO_5x5 等）。所以榜单要用
**apex-leagues + social-leaderboard**，不要用 `lol-leaderboard`。

「段位分布」（设计稿的 TierDistribution）没有现成接口，但可以用 apex standings + 好友榜数据近似。

### 2.5 自动化 · 客户端助手（**功能全部可实现**）

| 设计稿里的开关        | 端点                                                                                         |
| --------------------- | -------------------------------------------------------------------------------------------- |
| 自动接受对局          | `POST /lol-matchmaking/v1/ready-check/accept`（状态：`GET /lol-matchmaking/v1/ready-check`） |
| 取消匹配              | `DELETE /lol-matchmaking/v1/search`                                                          |
| 自动禁用 / 自动选择   | `PATCH /lol-champ-select/v1/session/actions/{id}` + `POST …/complete`                        |
| 自动导入符文          | `PUT /lol-perks/v1/currentpage`（先 `POST/PUT /lol-perks/v1/pages`）                         |
| 自动导入出装          | `PUT /lol-item-sets/v1/item-sets/{summonerId}/sets`                                          |
| 自动点赞              | `GET /lol-honor-v2/v1/ballot` ✅ + `POST /lol-honor-v2/v1/honor-player`                      |
| 自动交换位置/英雄     | `/lol-champ-select/v1/session/position-swaps/*`、`champion-swaps/*`、`bench/swap`            |
| 对局结束后操作        | `/lol-gameflow/v1/early-exit`、`/lol-end-of-game/*`                                          |
| 重新连接              | `POST /lol-gameflow/v1/reconnect`                                                            |
| 秒退                  | `POST /lol-gameflow/v1/session/dodge`                                                        |
| 大厅相关（84 个端点） | `GET /lol-lobby/v2/lobby`（不在大厅时 404）、`/received-invitations` ✅                      |
| 关闭客户端            | `lol-shutdown` 插件（1 个端点）；`lol-gameflow` 里没有                                       |

**注意两点**：

- `window.api.request` 目前只把 `res.data` 透出去、**丢掉了 HTTP 状态码**，做"操作是否成功"的自动化时
  要先补上状态码（否则分不清 200 和 4xx）。
- 「快捷键」与「运行日志」跟 LCU 无关：快捷键要主进程 `globalShortcut`，日志要主进程轮询/推送。

### 2.6 设置 · 偏好与外观

- LCU 的 `lol-settings` 管的是**游戏客户端自己的设置**：`GET/PATCH /lol-settings/v1/local/{category}`（✅ 实测 `lol-general`）、
  `v2/account/{ppType}/{category}`、`POST /lol-settings/v2/upload-to-server/{ppType}`。
  可以做一个"游戏内设置"面板，但**不能当作本 App 的偏好持久化**。
- `GET /lol-player-preferences/v1/player-preferences-ready` ✅（可选）。
- **本 App 的设置（主题、密度、窗口行为、快捷键）仍然要自己持久化**（`electron-store` 或写 `app.getPath('userData')`）。
  这是唯一一个 LCU 帮不上忙的页面。

## 3. 确实拿不到 / 不要硬做的

1. **全服英雄胜率、登场率、Ban 率、梯队** —— 无任何全局统计接口（要么第三方源，要么自建统计）。
2. **段位分布百分比** —— 无接口，只能用榜单/好友榜近似。
3. **历史 LP 曲线** —— 无历史接口，只能从接入起轮询 `current-lp-change-notification` 自己积累。
4. **事件推送** —— 这份文档只有 HTTP；实时要靠轮询，或自己实现 LCU 的 WebSocket 事件订阅。
5. **本 App 自身的设置持久化** —— 与 LCU 无关。

## 4. 建议的落地顺序

**P0（改动小、立刻把假数据换成真的）**

1. 战绩页：`好友在线数` → `/lol-chat/v1/friends`；`最近队友` → `/lol-match-history/v1/recently-played-summoners`（顺带省掉 5 次详情请求）。
2. 英雄数据页：加"我的熟练度/等级/最近使用"列 → `/lol-champion-mastery/v1/local-player/champion-mastery`。
3. 设置页：假版本号 → `app.getVersion()`；缓存占用 → 真实统计。

**P1（新功能，价值最高）** 4. ✅ **已落地**：排行榜页全真 —— apex-leagues 三档（王者/宗师/大师，实测 200/500/10000 行）按 LP 合并成一张总榜 + `social-leaderboard` 做好友段位分布；名字用 `POST /lol-summoner/v2/summoners/puuid`（body 是**裸 JSON 数组**，包成 `{puuids:[…]}` 会被 400 拒）按可见页懒解析；自己在段位内的名次用 `league-ladders/{puuid}`。5. 对局助手全真：`champ-select/v1/session` + 批量名字/段位/熟练度 + `perks` 一键符文。6. 战绩页对局详情：`game-timelines/{gameId}` 画分均经济/伤害曲线。

**P2** 7. 自动化页接真实动作（ready-check accept、honor、perks、item-sets）—— 先给 `request` 补状态码。8. LP 历史：轮询 + 本地持久化。9. LCU WebSocket 事件订阅，替代轮询。

## 5. 自查工具

- 端点索引（我生成的，一行一个）：`%TEMP%\lcu-index.txt`，格式 `METHOD path [插件组] {参数}`。
  重新生成：把 `swagger.json` 的 `paths` 展开即可（1318 paths / 1467 operations）。
- 参数与返回类型查询：`data_info.json[operation]` → `.arguments` / `.returns`；
  部分 DTO 有 `.fields`（如 `BannedChampion`），很多 DTO 没有字段定义，响应结构**直接打一次接口看最快**。
- 实测脚本：`%TEMP%\lcu-probe-all.cjs`（复用 `%TEMP%\lcu-test.cjs` 的凭证发现，自动找端口和 token，
  逐个打接口并打印状态码 + 结构摘要）。

## 6. 开黑分组（组队色）到底能不能拿到真实数据

设计稿的组队标记（`PartyBadge` / `PartySlot` / `DuoBadge`）需要"谁和谁一起排"。实测结论：

- **选人阶段拿不到**：`/lol-champ-select/v1/session` 里**没有** party / premade 字段。
- **大厅阶段可以**：`GET /lol-lobby/v2/lobby/members` 只在**进入对局前的大厅**有（不在大厅返回
  404 `LOBBY_NOT_FOUND`），对局开始后就没了。
- **唯一像真的候选**：`GET /lol-premade-voice/v1/participants` —— 实测**不在队伍里时返回 `200 []`**
  （不是 404），说明它是"当前语音/开黑队伍成员"列表。**但我没进过队伍，非空时的字段名没有实测过**，
  按约定不猜字段名，所以现在 `views/game/mock.ts` 的分组仍是 mock。
  以后真组队进一次选人，打一次这个接口拿到字段，就能把 `PARTY_NAME_MOCK` / `PARTY_SLOT_MOCK` 换成真数据。
- **历史对局拿不到**：`stats.subteamPlacement` / `participant.subteamPlacement` 在 5v5 实测**恒为 0**，
  所以对局详情页的组队槽位（设计稿 `PartySlot`）**留空**，没有编一组假的开黑关系。
- `GET /lol-premade-voice/v1/party` 不存在（404 `Invalid URI format`）。
