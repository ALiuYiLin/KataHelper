# LCU 数据源速查

LCU（`https://127.0.0.1:{port}`，Basic `riot:<token>`，自签证书）是本项目的**基础数据源**：
只要客户端登录就能用，快（凭据缓存后 5~25ms），不依赖 SGP。

> 细节、实测数据、逐接口响应样例见 `docs/archive/lcu-*.md`（原始调研保留在哪不影响使用）。

## 1. 已接入的端点

| 用途 | 端点 | 入口 |
| --- | --- | --- |
| 当前召唤师 | `/lol-summoner/v1/current-summoner` | `window.api.lcuSummoner` |
| 对局阶段 | `/lol-gameflow/v1/gameflow-phase` | `window.api.lcuGameflow` |
| 选人会话 / 英雄池 | `/lol-champ-select/v1/*` | `window.api.lcuChampSelect(kind)` |
| 战绩列表 | `/lol-match-history/v1/products/lol/{puuid}/matches` | `window.api.lcuMatches*` |
| 单局详情 | `/lol-match-history/v1/games/{gameId}` | `window.api.lcuGameDetail` |
| 时间线 | `/lol-match-history/v1/game-timelines/{gameId}` | `window.api.lcuGameTimeline` |
| 通用读/写 | 任意路径 | `window.api.lcuGet` / `lcuWrite` |

渲染层**不要**手拼路径：统一走 `lcuGet`（内部 `main/utils/lcu/client.ts`）。

## 2. 数据形状（最容易踩的两点）

1. **列表接口只回「我自己」一个 participant**
   算伤害占比/参团/标签/10 人名单必须再查详情（1.4s/局）。
   所以列表默认走 SGP（一局自带 10 人），LCU 只做兜底。
2. **`timeline.lane` 不可信**：大量 `NONE
   `或错值 → 分路用 SGP 的 `teamPosition`。

## 3. 时间线（`game-timelines`）

- 结构：`{ frames: [{ timestamp, events[], participantFrames }] }`，**每分钟一帧**（间隔 ~60000ms）
- `events`：`CHAMPION_KILL` / `ELITE_MONSTER_KILL` / `BUILDING_KILL` / `TURRET_PLATE_DESTROYED` …
  **没有** `ITEM_PURCHASED` / `SKILL_LEVEL_UP`（这些只在 SGP DETAILS 里）
- `participantFrames[pid]`：`totalGold` / `currentGold` / `xp` / `minionsKilled` / `neutralMinionsKilled` / 伤害与承伤累计
- per-minute 增量（`goldPerMinDeltas` 等）实测常为空，用累计值做差

## 4. 请求约束与政策

- LCU **没有**速率限制头（只有 cors/cache-control/content-*），但仍然要节流：
  详情并发 8、SGP 并发 3
- 不要在渲染层持 token；不要把 LCU 数据写到游戏客户端目录
- Riot 政策：只读展示可以，自动化操作（自动接受/自动选人）属于灰区，不要扩展

## 5. 明确拿不到 / 不要硬做

| 想要 | 现实 |
| --- | --- |
| 开黑组队分色 | 会话对象里没有；只能靠战绩里"一起出现过"推断 |
| 队友隐藏战绩 | LCU 返回空列表，属于隐私设置，不要绕过 |
| 敌方召唤师技能 CD | 无数据源 |
| 时间线里的装备购买 | LCU 没有，用 SGP DETAILS |

## 6. 排障

```
页面空 → 进程在不在 → bridge 通道数 → window.api.* 的 status/error → 代码
单请求慢（>500ms）→ 是否重复发现凭据（应命中 10s TTL 缓存）
```
