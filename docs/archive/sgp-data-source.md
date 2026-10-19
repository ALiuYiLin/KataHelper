# SGP 数据源：直连客户端后端（迁移评估）

LCU 之外的第二条路。**本文是评估，项目里目前还没有任何 SGP 代码。**

- 参考实现：League Akari（`E:\code3\LeagueAkari`，本文对源码的判断基于提交 `56cdfde0`）
- 本文所有标「实测」的数字，来自**本机国服客户端**（`TENCENT_HN1`，`夏福涛#32170`）的真实请求，2026-10-16
- 探测样本留在 `%TEMP%\lcu-probe\`：`sgp-summary-sample.json`、`sgp-details-11376590914.json`、`replay-11376590914.rofl`

---

## 0. 一页速查

| 项 | 结论 |
| --- | --- |
| 能不能直连 | ✅ 能。`https://hn1-k8s-sgp.lol.qq.com:21019/...` 实测 200 |
| 鉴权 | `Authorization: Bearer <LCU token>`，**不需要** `X-Riot-Entitlements-JWT` |
| token 从哪来 | LCU：`GET /entitlements/v1/token`（`accessToken`）+ `GET /lol-league-session/v1/league-session-token` |
| 区域从哪来 | `GET /riotclient/region-locale` → `region="TENCENT"`；平台从 ClientUx 日志 `--rso_platform_id=HN1`（`fromUxLog()` 已经在读这个文件） |
| host 表 | **必须内置 + 手动维护**（Akari 有远程配置后端，我们没有，见第 7 节风险 1） |
| 最大收益 | 战绩**任意翻页**（LCU 只给 6~21 局）+ 完整时间轴（技能加点/出装顺序/视野/镀层）+ **回放直下** |
| 最大风险 | 端点是抓包配置不是协议；host 漂移要发版；token 没有推送刷新 |
| 工作量 | P0（只接战绩列表）≈ 1 天；完整接完 ≈ 3~4 天 |

---

## 1. 它是什么，和 LCU 什么关系

| | LCU | SGP |
| --- | --- | --- |
| 全称 | League Client Update API | **Service Gateway Proxy** |
| 链路 | `我们的 app → LeagueClient.exe`（本机回环） | `LeagueClient.exe → Riot/腾讯后端`（我们直接打） |
| 文档 | 有 swagger（本项目 `docs/` 里记了不少） | **无**。端点是抓包 + 远程配置攒出来的 |
| 鉴权 | Basic `riot:<token>`，我们已有 | 复用 LCU 里的 token，`Bearer` |
| 稳定性 | 本地、稳定 | 配置敏感，URL/参数/服务器 ID 都可能变 |

关键点：**SGP 用的凭证 LCU 会白白交出来**，所以第三方工具能绕过客户端直连后端。
实测 SGP 的中立资源事件与 LCU 的时间轴**逐条一致**（同一局 7 条，时间戳/击杀者/助攻/亚龙类型全对），
所以 SGP 不是"另一套数据"，而是 **LCU 时间轴的超集**。

---

## 2. 接入前置：三样东西

### 2.1 region / platform → 决定用哪台 host

```powershell
# LCU（实测返回 {"locale":"zh_CN","region":"TENCENT","webLanguage":"zh","webRegion":"staging.na"}）
GET /riotclient/region-locale
```

国服还需要 platform（艾欧尼亚 = `HN1`）。两个可靠来源：

1. **ClientUx 启动日志**：`--region=TENCENT --rso_platform_id=HN1 --locale=zh_CN`（实测存在）。
   本项目的 [`fromUxLog()`](../src/main/utils/lcu.ts) **已经在读这个文件**取端口和 token，加两个正则即可。
2. 对局返回里的 `platformId`（如 `matches` 顶层的 `platformId: "HN1"`），但那是"拉过一次数据之后"才知道。

> Akari 是从 Ux 命令行直接拿 `region` + `rsoPlatformId`（`league-client/state.ts` 的 `auth`）。
> 我们用日志等价实现 —— 而且我们**读不到**进程命令行（国服 ACE 提权），只能用日志。

### 2.2 entitlements token（match-history-query 用）

```powershell
GET /entitlements/v1/token     # LCU
# 实测字段: accessToken, entitlements, issuer, subject, token
#   accessToken  1028 字符  ← 用作 Bearer
#   token         634 字符  ← SGP 用不到（Akari 也没用）
#   subject = puuid
```

### 2.3 league-session token（其它端点用）

```powershell
GET /lol-league-session/v1/league-session-token    # LCU，实测返回一个 1137 字符的字符串
```

⚠️ **本项目没有 LCU WebSocket**（`utils/polling.ts` 里明确记了"只有 HTTP API，没有 `wss://` 事件订阅"），
所以拿不到 Akari 那种"token 变了立刻换"的推送（Akari 监听 `/entitlements/v1/token` 与
`/lol-league-session/v1/league-session-token` 两个事件）。我们只能：**懒取 + 缓存 + 401 时重取 + 退避**。

---

## 3. 服务器表（SGP host）

规则：**`entitlements` token → `matchHistory` 主机；其它 token → `common` 主机**（Akari `http-client-controller.ts:51`）。

### 国服（腾讯，已实测 HN1 可用）

| server id | host（common 与 matchHistory 相同） |
| --- | --- |
| `TENCENT_HN1`（艾欧尼亚） / `TENCENT_HN10`（黑色玫瑰） | `https://hn1-k8s-sgp.lol.qq.com:21019` / `https://hn10-k8s-sgp.lol.qq.com:21019` |
| `TENCENT_TJ100` / `TENCENT_TJ101` | `https://tj100-sgp.lol.qq.com:21019` / `https://tj101-sgp.lol.qq.com:21019` |
| `TENCENT_NJ100` / `TENCENT_GZ100` / `TENCENT_CQ100` | `https://nj100-sgp.lol.qq.com:21019` / `…gz100…` / `…cq100…` |
| `TENCENT_BGP2`（峡谷之巅） | `https://bgp2-k8s-sgp.lol.qq.com:21019` |
| `TENCENT_PBE` / `TENCENT_PREPBE` | `https://pbe-sgp.lol.qq.com:21019` / `https://prepbe-sgp.lol.qq.com:21019` |

**本项目已经有一半的表**：[`constant/platform.ts`](../src/renderer/src/constant/platform.ts) 里的
`HN1 / HN10 / NJ100 / GZ100 / CQ100 / TJ100 / TJ101` 和上面一一对应（只差"峡谷之巅 → `BGP2`"，
那里 platformId 是空串）。加 host 就是补一张 `platformId → host` 的映射。

### 国际服（来自 Akari 内置配置，未实测）

- `common`：`https://{na,br,euw,ru,tr,oce,lan,las,kr,jp,tw2,sg2,ph2,vn2,th2,pbe}-red.lol.sgp.pvp.net`
- `matchHistory`：按大区归到 `https://{usw2,euc1,apne1,apse1}-red.pp.sgp.pvp.net`
- 少数区需要显式 `regionPathParam`（PBE→`PBE1`、EUW→`EUW1`、JP→`JP1`）

### server id 组装规则

```
国服：  TENCENT_<rsoPlatformId 大写>          # HN1 → TENCENT_HN1
其它：  别名映射后的大写 region
        NA→NA1  BR→BR1  TR→TR1  LAN→LA1  LAS→LA2  OCE→OC1  EUW1→EUW  JP1→JP
```

路径里的 `{subId}`：腾讯服 = `rsoPlatformId`（`HN1`）；其它服 = server id 本身，除非配了 `regionPathParam`。

---

## 4. 端点清单（含实测状态）

| 端点 | token | 用途 | 实测 |
| --- | --- | --- | --- |
| `GET /match-history-query/v1/products/lol/player/{puuid}/SUMMARY?startIndex&count&tag&tagsQueryType` | entitlements | **战绩列表**（可服务端按标签筛） | ✅ 200 |
| `GET /match-history-query/v1/products/lol/{subId}_{gameId}/SUMMARY` | entitlements | 单局摘要 | ✅ 200（110 KB） |
| `GET /match-history-query/v1/products/lol/{subId}_{gameId}/DETAILS` | entitlements | **单局详情（含完整时间轴）** | ✅ 200（829 KB~1.16 MB） |
| `GET /match-history-query/v3/product/lol/matchId/{subId}_{gameId}/infoType/replay` | entitlements | **回放 .rofl** | ✅ 200（13.55 MB） |
| `POST /summoner-ledge/v1/regions/{subId}/summoners/puuids` | league-session | 批量召唤师资料 | ✅ 200 |
| `GET /leagues-ledge/v2/rankedStats/puuid/{puuid}` | league-session | 排位数据（`queues/seasons/highestPreviousSeasonEnd*`） | ✅ 200（3.1 KB） |
| `GET /gsm/v1/ledge/region/{subId}/gameId/{gameId}` | league-session | 对局中信息 | ❌ 403（大概要"正在对局中"） |
| `GET /gsm/v1/ledge/region/{subId}/puuid/{puuid}` | league-session | 同上 | ❌ 404 |
| `GET /stats/endOfGame/region/{subId}/gameId/{gameId}/puuid/{puuid}` | league-session | EOG 结算数据 | ❌ 503 |
| `POST /challenges-client/v2/all-player-data/?puuid={puuid}` | league-session | 挑战/成就数据 | ❌ 400（我发的 body 不对） |

> 后三个 Akari 在用，说明**在正确参数/时机下可用**，我这次的裸调没通 —— 迁移时按需再单独试。

### 4.1 战绩列表：深度与筛选（重点）

| 请求 | 结果 |
| --- | --- |
| `count=10 / 50 / 100` | 10 / 50 / 100 局，1125 KB / 5.3 MB / 9.6 MB |
| `startIndex=0 / 50 / 100 / 200` | 都返回 20 局（**可以一直往后翻**） |
| LCU 对比（`endIndex=20`） | 21 局封顶 |

**tag 过滤**（服务端）：`tag=ranked` ✅、`tag=normal` ✅（返回 430/890/2400）、`tag=q_420` ✅、`tag=q_2400` ✅。
⚠️ **裸 `tag=420` 返回 0 局**（静默失败）—— 队列标签必须是 `q_<queueId>` 形式，这个格式能从
`metadata.tags` 里看到：`["ranked","q_420","_prefix"]`。

`metadata` 结构（实测）：`product / tags / participants(10 个 puuid) / timestamp / private / data_version / info_type / match_id`，
其中 `match_id = "HN1_11376590914"` —— **正好就是 DETAILS 路径里要的 `{subId}_{gameId}`**。

**跨玩家**：实测拿 3 个陌生人的 puuid 查战绩全部 200，别人的单局 DETAILS 也 200。

---

## 5. 数据能力对比（同一局 `11376590914`，SR 排位 1705 s）

### 5.1 事件：LCU 3 种 vs SGP 17 种

| 事件 | LCU | SGP | 多出来的字段 |
| --- | --- | --- | --- |
| `CHAMPION_KILL` | 85 | 85 | `bounty` / `killStreakLength` / `shutdownBounty` / **`victimDamageDealt/Received`（带 `spellName`）** / `victimTeamfightDamage*` |
| `BUILDING_KILL` | 15 | 15 | `bounty` |
| `ELITE_MONSTER_KILL` | 7 | 7 | **`killerTeamId`**（LCU 的 `teamId` 恒 0）/ `bounty` |
| `ITEM_PURCHASED` | — | **219** | → **出装顺序/购买时间** |
| `ITEM_DESTROYED` / `ITEM_SOLD` / `ITEM_UNDO` | — | 184 / 6 / 2 | `ITEM_UNDO` 带 `afterId`/`beforeId`/`goldGain` |
| `WARD_PLACED` / `WARD_KILL` | — | **163 / 39** | `creatorId` / `killerId` + `wardType`（`YELLOW_TRINKET`…） |
| `SKILL_LEVEL_UP` | — | **154** | `skillSlot` + `levelUpType` → **技能加点顺序** |
| `LEVEL_UP` | — | 145 | `level` |
| `TURRET_PLATE_DESTROYED` | — | **55** | `laneType` / `teamId` |
| `CHAMPION_SPECIAL_KILL` | — | 7 | `killType: KILL_FIRST_BLOOD` / `multiKillLength` |
| `DRAGON_SOUL_GIVEN` | — | 1 | `name: "Mountain"` |
| `OBJECTIVE_BOUNTY_PRESTART` | — | 1 | `actualStartTime` / `teamId` |
| `GAME_END` | — | 1 | `winningTeam` / `realTimestamp` |

这基本就是 [`docs/lcu-game-timeline-api.md`](lcu-game-timeline-api.md) 第 7 节列的那张「拿不到」的清单 ——
**换成 SGP 之后大部分都能拿到**。

### 5.2 每分钟帧：LCU 10 个字段 vs SGP 12 个字段

| | 字段 |
| --- | --- |
| LCU | `currentGold, dominionScore(恒0), jungleMinionsKilled, level, minionsKilled, participantId, position, teamScore(恒0), totalGold, xp` |
| SGP | `currentGold, jungleMinionsKilled, level, minionsKilled, participantId, position, totalGold, xp` + **`championStats`**（`health/healthMax/armor/attackDamage/abilityPower/movementSpeed/ccReduction/…`）+ **`damageStats`**（每分钟物/魔/真伤害、对英雄伤害、承伤）+ `goldPerSecond` + `timeEnemySpentControlled` |

帧节奏相同（`frameInterval: 60000`，末帧≈对局时长，同一局 30 帧 / 末帧 1705525，与 LCU 完全一致）。

⚠️ **`timeEnemySpentControlled` 口径存疑，别直接当"控制时长"用**：该局全场累加得到
`338,543 ~ 6,743,137`，而这一局只有 `1,705,525 ms` —— 数值远超对局时长，说明它不是"对局内控制毫秒数"
的简单累加（可能对每个敌人分别累计，或单位不同）。**想做"关键控制"必须先验证口径。**

### 5.3 回放：可以绕过客户端直接下

```
GET /match-history-query/v3/product/lol/matchId/HN1_11376590914/infoType/replay
Authorization: Bearer <entitlements accessToken>
```

实测：**13.55 MB / 2.6 s**，且与客户端本地
`%USERPROFILE%\Documents\League of Legends\Replays\HN1-11376590914.rofl` **SHA256 完全相同**
（`8BF08FED…B214A`）→ 拿到的是**原封不动的 .rofl**，不是转码产物。

细节：
- `HEAD` 返回 **405**（不支持），只能 GET
- `Range: bytes=0-63` **被忽略**，仍然返回整包 → 不能分段拉
- `.rofl` 是二进制容器（头 4 字节 `RIOT`），**前 64 KB 与尾部 8 KB 都扫不到明文的元数据 JSON**（按块存储），
  想解析里面的内容还是要靠回放客户端或社区 parser

这条路的意义：**LCU 的 `/lol-replays/v1/rofls/{gameId}/download` 只能下客户端"看得见"的对局**，
SGP 这条路对**别人的对局**同样有效（实测跨玩家 DETAILS 能读）。

---

## 6. 迁移要做的操作

按依赖顺序，**P0 只做 1~5 就能用**：

**① 主进程新增 SGP 模块**（建议 `src/main/utils/sgp.ts`，与 [`utils/emblems.ts`](../src/main/utils/emblems.ts) 同级）

- 内置 host 表（第 3 节）
- 请求路由：`tokenType === 'entitlements'` → matchHistory host，否则 common host；设 `Authorization: Bearer <token>`
- **用 Electron 的 `net.fetch`，不要用 axios**：axios 会自动吃 `HTTP_PROXY`/`HTTPS_PROXY` 环境变量
  （本项目外网请求踩过的坑，emblems 那次已实测 `net.fetch` 不受影响），并且 `net.fetch` 和渲染层图片走同一套系统代理
- 重试 2 次（Akari 用 `axios-retry: { retries: 2 }`）+ 单次超时（建议 15~30 s，DETAILS 体积大）

**② 判定 region / platform**（第 2.1 节三条来源，建议：日志优先，回落到 `/riotclient/region-locale`）

**③ token 取用与缓存**
- 懒取 + 内存缓存（比如 10 分钟）+ 收到 401 立刻重取一次并重放请求 + 失败退避
- **token 只留在主进程**，绝不下发到渲染层

**④ IPC 通道**：新增 `sgp:request`（参数：`{ serverId?, tokenType, method, path, body }`），
不要复用现有 `request`（它会把配置原样透传，token 会暴露给渲染层）

**⑤ 渲染层封装**：`src/renderer/src/api/sgp.ts`，再按需做一层 LCU/SGP 适配
（Akari 的 `shared/data-adapter/wrapper.ts` 就是这个思路：`LcuOrSgpGameSummary` 之类）

**⑥ 类型定义**：抄 Akari 的 `src/shared/types/sgp/*`（`match-history.ts` 880 行，
另有 `summoner / ranked / gsm / stats`）—— 建议只抄用到的子集，别整包搬

**⑦ 接进界面**（可选，按需）：
- 战绩列表切到 SGP（可以顺手支持"按队列筛"和"翻到更早"）
- 对局详情页：现在的时间轴 Tab 用 LCU `game-timelines`；SGP DETAILS 的 frames 是超集，
  但事件词汇不同（SGP 多了 14 种、LCU 的 `ELITE_MONSTER_KILL.teamId` 恒 0 而 SGP 有 `killerTeamId`），
  **需要一个映射层**，别两种格式混着渲染

工作量：①②③④ ≈ 1 天；⑤⑥ ≈ 1 天；⑦ ≈ 1~2 天。量级和上次段位徽章改造相当。

---

## 7. 风险与维护成本

1. **我们没有 Akari 的远程配置后端**。Akari 会周期性从自己服务端拉 `sgp/league-servers`
   （`akari-api/cached-resources.ts`）覆盖内置表，**host 变了不发版就能修**；我们只能内置 + 手动维护 →
   漂移了就得发版。这是本次迁移最大的长期成本。
2. **端点是抓包配置，不是协议**。路径、参数名、server id 都可能变；届时 LCU 照常工作，
   SGP 立刻坏 —— 排障时要先把这两条路分开看。
3. **网络路径与客户端不同**。加速器/VPN 场景下客户端被加速、我们直连 SGP 没有 →
   表现为"LCU 正常但 SGP 超时"。要把这种失败和"没这个人/没这局"区分开（Akari 的 SKILL.md 专门强调了这点）。
4. **token 生命周期**：没有 WS 推送，过期时容易 401 连击，必须有退避 + 单次重放。
5. **体积**：SUMMARY 110 KB/局（100 局 = 9.6 MB）、DETAILS 0.8~1.2 MB、回放 13~18 MB。
   别在渲染层循环拉；详情/回放要走"用户点了才拉"。
6. **`timeEnemySpentControlled` 口径未文档化**（见 5.2），想用它做指标先做验证。
7. **区域校验**：非腾讯区普遍校验 token 区域，跨区只有部分腾讯端点互通（Akari 用 `isTencent && isTencent` 判断）。
   "共享 host"不等于"跨区可用"。
8. **合规**：与 LCU 同级 —— 未公开接口 + 客户端自己的 token，风险自担，别对外分发数据。

---

## 8. 建议落地顺序

| 优先级 | 做什么 | 为什么先做 |
| --- | --- | --- |
| **P0** | 只接 `match-history-query` 的 `SUMMARY` | 一个端点就把"只看得到最近 6~21 局"变成"任意翻 + 服务端按队列筛"，**不涉及任何事件映射** |
| **P1** | `DETAILS` → 技能加点 / 出装顺序 / 视野 / 镀层 | 直接填掉现有文档里"拿不到"的清单，且与 LCU 时间轴可交叉验证 |
| **P2** | `leagues-ledge`（排名）、`gsm`（对局中）、`stats/endOfGame`、`challenges` | 锦上添花，且后三个我这次没调通，要先按 Akari 的参数复现 |
| **P3** | 回放直下（`infoType/replay`） | 能下别人的对局；但要先想清楚下载后的用途（解析 .rofl 成本高） |

---

## 9. 复现本文结论

```powershell
# 1) LCU 端口/token：沿用 fromUxLog 的思路（国服 lockfile 是 0 字节、进程命令行读不到）
$install = 'E:\WeGameApps\英雄联盟'
$log = Get-ChildItem "$install\LeagueClient" -Filter '*_LeagueClientUx.log' |
  Sort-Object LastWriteTime -Descending | Select-Object -First 1
$text = Get-Content $log.FullName -Raw
$port = [regex]::Match($text, '--app-port=["'']?(\d+)').Groups[1].Value
$tok  = [regex]::Match($text, '--remoting-auth-token=["'']?([^\s"'']+)').Groups[1].Value
$auth = 'Basic ' + [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes("riot:$tok"))
$base = "https://127.0.0.1:$port"

# 2) 三样前置
$region = (Invoke-RestMethod "$base/riotclient/region-locale" -Headers @{Authorization=$auth} -SkipCertificateCheck).region
$ent    = (Invoke-RestMethod "$base/entitlements/v1/token" -Headers @{Authorization=$auth} -SkipCertificateCheck).accessToken
$me     = Invoke-RestMethod "$base/lol-summoner/v1/current-summoner" -Headers @{Authorization=$auth} -SkipCertificateCheck

# 3) 打 SGP（HN1 → hn1-k8s-sgp.lol.qq.com:21019）
$sgp = 'https://hn1-k8s-sgp.lol.qq.com:21019'
$h = @{ Authorization = "Bearer $ent" }
$r = Invoke-WebRequest "$sgp/match-history-query/v1/products/lol/player/$($me.puuid)/SUMMARY?startIndex=0&count=5" -Headers $h -SkipHttpErrorCheck
"HTTP $($r.StatusCode)  $($r.RawContentLength) B  局数=$((($r.Content | ConvertFrom-Json).games).Count)"
```

---

## 10. 参考：Akari 源码里对应哪块

| 能力 | 文件 |
| --- | --- |
| 服务器表（含国际服 host、`regionPathParam`） | `src/main/shards/akari-api/builtin.ts` |
| token → host 路由、Bearer、重试、体积处理 | `src/main/shards/sgp/http-client-controller.ts` |
| token 维护（WS 事件推送） | `src/main/shards/sgp/token-state-controller.ts` |
| region + rsoPlatform → sgpServerId | `src/shared/utils/sgp.ts`、`src/main/shards/sgp/state.ts` |
| 端点定义（9 个文件） | `src/shared/http-api-axios-helper/sgp/*.ts` |
| 响应类型 | `src/shared/types/sgp/*.ts` |
| LCU/SGP 适配层 | `src/shared/data-adapter/wrapper.ts` |
| 设计约束（跨区、配置脆弱性、网络路径） | `.agents/skills/league-akari-sgp-data-source/SKILL.md` |

## 11. 相关文档

- LCU 侧的对局时间轴（本文的对比基线）：[`docs/lcu-game-timeline-api.md`](lcu-game-timeline-api.md)
- LCU 的通用调用与鉴权：[`docs/api.md`](api.md)
- 外网请求与代理的坑：[`docs/image-resources.md`](image-resources.md) 第 6 节


---

## 接口层从 League Akari 移植（第 1 步）

SGP 的类型与端点封装直接移植自 League Akari（MIT），放在：

```
src/shared/sgp/types/    6 文件 / 1267 行   纯 TS 类型（零依赖）
src/shared/sgp/helper/  11 文件 / ~350 行   axios 端点类（只依赖 axios）
```

移植时做的改动：

| 项 | 改动 |
| --- | --- |
| import 路径 | `@shared/types/sgp/x` → `../types/x`（本地相对） |
| 自定义头名 | `x-akari-*` → `x-kata-*` |
| 子区占位符 | `@akari:sgpServerSubId@` → `{subId}`（与现有 `subIdOf()` 一致） |
| 缺件 | 补了 `helper/request-options.ts`（`HttpApiRequestOptions.signal`） |
| 编译范围 | `tsconfig.node.json` 加 `src/shared/**/*`；`tsconfig.web.json` 加 SGP 类型 |
| lint | 端点类方法统一加 `eslint-disable-next-line explicit-function-return-type` |

**本步尚未接线**：现有 `main/utils/sgp/request.ts` 与 `renderer/api/sgp.ts` 照旧工作，
下一步再把它们换成这套 helper（token 走拦截器、URL 统一替换 `{subId}`）。
