# 英雄胜率 / 登场率 / Ban 率 / 梯队：第三方数据源调研

结论先讲：**LCU 和 Riot 官方都没有全服英雄统计**，只能用第三方。我把能想到的源**逐个实测**了一遍
（实测时间：2026-10-14，走本机代理，客户端版本 16.20.1）。下面标注的都是真实返回，不是文档抄录。

## 0. 实测总表

| 源 | 入口 | 实测结果 | 能用吗 |
| --- | --- | --- | --- |
| **国服官方 101 数据站** | `https://mlol.qt.qq.com/go/battle_info/odp_proxy/jade_hero_rank?lane=all&itier=255` | ✅ **已跑通**：返回胜率榜/登场率榜/Ban率榜/梯队榜，77 行，heroId 用 `-60000` 映射到 Riot championId **全部 77 行验证通过** | ⭐ **直接用**（国服官方数据） |
| 腾讯静态英雄表 | `https://game.gtimg.cn/images/lol/act/img/js/heroList/hero_list.js` | ✅ 200，94KB，`{heroId, name(黑暗之女), alias(Annie), title(安妮), roles, 难度, 语音}` | ✅ 立刻可用（**无胜率**，只有英雄元数据） |
| Riot 官方 API | `https://{region}.api.riotgames.com/...` | ✅ 无 key 返回 401；**没有任何聚合统计接口** | ⚠️ 只能自己用 Match-V5 采样聚合 |
| Riot Data Dragon | `https://ddragon.leagueoflegends.com/api/versions.json` | ✅ 200（16.20.1） | ✅ 静态数据（无胜率） |
| u.gg GraphQL | `POST https://u.gg/api/champion-stats` | ✅ 可匿名调用、**introspection 开着**（我 dump 了完整 RootQueryType）；但 `getOverallChampionStats` 只有伤害/经济/视野 6 个字段，**没有胜率** | ⚠️ 玩家战绩可用，英雄榜不可用 |
| u.gg 榜单数据 | `https://stats2.u.gg/lol/1.5/table/...` | ❌ 403 Cloudflare `Just a moment...`（JS 挑战） | ❌ 服务端拿不到 |
| op.gg | `https://platform-api.op.gg` | ✅ host 存在并响应；但具体 route 全 404（旧文档的 `lol-web-api.op.gg` 已 **DNS 不存在**） | ⚠️ 需要浏览器抓一次 route |
| lolalytics | `https://a1.lolalytics.com/mega/?ep=...` | ✅ host 活着，返回 PHP `invalid end point`（`ep` 取值不对） | ⚠️ 需要试出正确 `ep` |
| lolalytics 页面 | `https://lolalytics.com/lol/tierlist/` | ✅ 200，324KB Qwik SSR，数据内嵌但字段名被压成 `s3/s4` | ⚠️ 解析成本高 |
| leagueofgraphs | `https://www.leagueofgraphs.com/champions/builds` | ❌ 403 Cloudflare | ❌ |
| Meraki Analytics | `https://cdn.merakianalytics.com/...` | ❌ 域名解析到 Cloudflare 但连接失败 | ❌ 已死 |
| Leaguepedia Cargo | `https://lol.fandom.com/api.php?action=cargoquery` | ✅ 可用（撞到速率限制，说明通了） | ⚠️ 只有**电竞**数据，不是路人局胜率 |

## 1. 国服官方数据站（最推荐，也最贴合你的场景）

`101.qq.com` 是腾讯的 LOL 官方数据站，页面里内联了这句配置（我抓到的原文）：

```js
window["ZMProjectConfig"] = {
  project_name: "lolstrategy", env: "production",
  release_url: "https://lol.qq.com/lolstrategy/",
  ZMSERVICE: "https://mlol.qt.qq.com", aegisid: ""
}
```

前端所有请求都走 `ZMSERVICE` 这个 base（源码里 `function ot(e,t){const n = Hg + e ...}`，`Hg = ZMProjectConfig.ZMSERVICE`）。

**接口清单**（从 `strategy-*.js` 里挖出来的真实路径，全部挂在 `/go/battle_info/odp_proxy/` 下）：

| 路径 | 用途 | 状态 |
| --- | --- | --- |
| **`jade_hero_rank`** | **英雄榜（胜率/登场率/Ban率/梯队）** | ✅ **实测可用，就是它** |
| `jade_hero_lane` | 每个英雄常打的位置 | ✅ 实测可用 |
| `lol_101strategy` | 英雄榜（旧） | ⚠️ 只返回空模板 |
| `lol_101strategy_newlane` | 按分路重排的榜 | ⚠️ 空模板 |
| `lol_101strategy_trend` | 英雄趋势 | ⚠️ 空模板 |
| `lol_101strategy_segment` | 段位分布 | ⚠️ 空模板 |
| `lol_101strategy_build` | 出装 | ⚠️ 空模板 |
| `lol_101strategy_runeinfo` | 符文 | ⚠️ 空模板 |
| `lol_101strategy_skill` / `_skill_point` | 技能加点 | ⚠️ 未验 |
| `lol_101strategy_partner` | 搭档/克制 | ⚠️ 未验 |
| `lol_101strategy_confront` | 对位 | ⚠️ 未验 |
| `lol_101strategy_duration` | 时长分布 | ⚠️ 未验 |
| `lol_101strategy_jungle` | 打野路线 | ⚠️ 未验 |
| `/go/database/hero_version_update` | 版本/英雄数据更新 | ⚠️ 需要 `hero` 参数且值要存在 |

前端 JS 里 `winRate` 出现 44 次、`pickRate` 33 次、`banRate` 13 次，还有"胜率/登场率/禁用率"中文 key ——
**你要的四个指标它全有**。

**已经跑通了**（真实可用的调用，**不需要任何鉴权 / header**，我在墙外走代理都能调通）：

```bash
GET https://mlol.qt.qq.com/go/battle_info/odp_proxy/jade_hero_rank?lane=all&itier=255
```

- `lane` ∈ `all | top | jungle | middle | bottom | support`（实测都能返回，行数分别 77 / 29 / 44 / 39 / 14 / 45）
- `itier=255` = 全部段位（其它取值我试了 1/6/10/20/26/30/40，都返回空模板；段位筛选在别的端点）

返回的 `data.result` 是**一个 JSON 字符串**，里面有 5 个 key：

| key | 内容 |
| --- | --- |
| `winrate_top_hero_list` | 胜率榜（实测 77 行） |
| `pickrate_top_hero_list` | 登场率榜 |
| `bannedrate_top_hero_list` | Ban 率榜 |
| `tierscore_top_hero_list` | 梯队分榜 |
| `dtstatdate` | 数据日期，实测 `20261013` |

榜单是 `#` 分隔行、`|` 分隔字段的紧凑字符串：

```
排名 | heroId | 胜率% | 登场率% | Ban率% | 梯队 | 名次变化
1|60009|57.47|21.78|23.72|T1|0
15|60039|52.36|40.17|22.94|T0|-1
```

**关键：`heroId = 60000 + Riot championId`。**
我用 DDragon `zh_CN` 的 champion.json 对全部 77 行做了映射验证，**0 个失败**，而且结果完全符合常识
（费德提克 57.47% 第一、娑娜 56.94%、拉莫斯 56.63%）。所以 `championId = heroId - 60000`。

实测前 5 名（国服，统计日期 20261013）：

| 排名 | 英雄 | 胜率 | 登场率 | Ban 率 | 梯队 |
| --- | --- | --- | --- | --- | --- |
| 1 | 远古恐惧（费德提克） | 57.47% | 21.78% | 23.72% | T1 |
| 2 | 琴瑟仙女（娑娜） | 56.94% | 5.08% | 0.43% | T1 |
| 3 | 披甲龙龟（拉莫斯） | 56.63% | 7.94% | 2.33% | T1 |
| 4 | 时光守护者（基兰） | 54.91% | 3.65% | 0.77% | T2 |
| 5 | 黑暗之女（安妮） | 54.75% | 7.60% | 0.76% | T2 |

配套还有 `jade_hero_lane?lane=all&itype=255` → `hero_lane_list`（`heroId_位置;位置`），
能拿到"每个英雄常打哪些位置"（实测：暗裔剑魔 `top;middle;jungle`，唤潮鲛姬 `support`）。

> ⚠️ 老的 `lol_101strategy` / `_build` / `_runeinfo` 这一批现在**只返回空模板**
> （`{"_fieldValues":{"R17960":""},"result":""}`）—— 101 站的英雄榜已经改走 `jade_hero_rank`，别再照旧路径写。

> 你之前记忆里的 `apiv1.101.qq.com` 已经**公网 DNS 都不存在**（AliDNS / Google DNS 都验过），别再用了。

## 2. 立刻能用的：腾讯静态英雄表

```bash
GET https://game.gtimg.cn/images/lol/act/img/js/heroList/hero_list.js   # 200, 94KB
```

```json
{"hero":[{"heroId":"1","name":"黑暗之女","alias":"Annie","title":"安妮",
          "roles":["mage","support"],"isWeekFree":"0",
          "attack":"2","defense":"3","magic":"10","difficulty":"6",
          "selectAudio":"https://game.gtimg.cn/images/lol/act/img/vo/choose/1.ogg", ...}]}
```

含 heroId ↔ 中文名 ↔ 英文 alias ↔ 定位 roles ↔ 难度，且是**静态 CDN 资源、无需 header、无风控**。
适合用来补国服中文名/图标（DDragon 的 `zh_CN` 也能用，但这份是国服官方口径）。
配套图标按 `https://game.gtimg.cn/images/lol/act/img/champion/{alias}.png` 拼。

## 3. 第三方（能用但有坑）

### u.gg
- 数据接口：`POST https://u.gg/api/champion-stats`，body `{"query":"..."}`，**匿名可调**，而且 **introspection 未关闭** ——
  我拿到了完整 `RootQueryType`（70+ 个 query 字段，如 `getMinuteByMinuteTierData(championId,queueType,role,tier)`、
  `lastTenWinrate(...)`、`getChampionOtpStats(championId)`）。
- 但**英雄榜不在 GraphQL 里**：`getOverallChampionStats(championId,queueId,role)` 的返回类型 `OverallChampionStats`
  只有 `damageShare / efficiency / finalLvlDiff / goldShare / killParticipation / visionScore`，**没有 win/pick/ban**。
- u.gg 的胜率榜实际来自 `https://stats2.u.gg/lol/1.5/...`，被 Cloudflare JS 挑战挡住（403）。
- 结论：**排行榜数据别指望 u.gg**；它的 GraphQL 更适合查"某个玩家的战绩"。

### op.gg
- 旧文档里的 `lol-web-api.op.gg` **已经不存在**（DNS NXDOMAIN）。
- 真实 base 从他们前端 chunk 里挖到了生产配置：
  ```js
  tc = { production: { config_url:"https://s-opgg-kit.op.gg/gnb/config",
                       api_url:"https://platform-api.op.gg",
                       member_api_url:"https://member-api.op.gg", ... } }
  ```
- `platform-api.op.gg` 确实响应，但我试的 `/api/v1.0/internal/bypass/...`、`/api/v1/...`、`/statistics/champions`
  全部 404；chunk 里只有相对模板 `/champions`、`/statistics/champions/`、`/leaderboards/champions/`。
  → 同样**在浏览器里抓一次真实请求**就能确定完整 route。

### lolalytics
- `https://a1.lolalytics.com/mega/?ep=champion&v=default&patch=30&cid=1&lane=default&tier=platinum_plus&queue=420&region=all`
  返回 `200`，内容是 PHP 的 `Array ( [valid] => ) invalid end point` —— **host 活着，是 `ep` 取值不对**。
- 备选：直接解析 `https://lolalytics.com/lol/tierlist/` 的 SSR HTML（324KB，Qwik 框架，字段被压成 `s3/s4/avgWrDelta`），
  可行但脆、且要维护映射。

### 已死的
- Meraki Analytics（`cdn.merakianalytics.com`）连不上。
- CommunityDragon 只是静态资源站（我拼错路径得到 404，但即使对了也没有胜率）。

## 4. 官方 / 合规路线（长期最稳）

**Riot 官方 API 没有"英雄胜率"这种聚合接口**（我实测无 key → 401，确认是标准 Riot API）。
想拿到胜率只能自己聚合：

```
GET /lol/match/v5/matches/by-puuid/{puuid}/ids   → 采样对局
GET /lol/match/v5/matches/{matchId}              → 逐局参与者数据
```

自己按 champion × 位置 × 段位 × patch 算 win/pick/ban 率。
- 优点：完全合规、数据来源可控、可以只算你关心的分路/段位。
- 缺点：要 API key（免费额度 20 req/s、100 req/2min）、要服务器长期跑、**而且拿不到国服数据**
  （国服不在 Riot 公开 API 覆盖内）。

## 5. ToS 与稳定性提醒（重要）

- **op.gg** 的帮助中心明确限制使用其数据；**u.gg / leagueofgraphs** 都上了 Cloudflare 机器人防护 ——
  这两家的态度很明确：不欢迎程序化抓取。
- **101.qq.com / mlol.qt.qq.com** 是腾讯官方数据站，这些 `/go/...` 接口属于未公开接口，随时可能变或加签名。
- 建议：**个人自用 + 强缓存（6~12 小时）+ 低频请求**；不要公开分发、不要商用。
  要商用请走第 4 节自建聚合，或购买数据服务。

## 6. 给 kata-helper 的落地建议

不管最后选哪个源，架构上都建议照这个来，免得数据源一挂页面就崩：

```
src/main/stats/
  provider.ts      // 统一接口：getChampionStats({ patch, queue, tier, lane }) => ChampionStat[]
  providers/
    tencent101.ts  // 国服官方（推荐主源）
    ddragon.ts     // 兜底：只有元数据，没有胜率
  cache.ts         // 本地缓存（userData 下 JSON，带时间戳，TTL 6~12h）
```

- 渲染层只认 `ChampionStat[]`（`championId, winRate, pickRate, banRate, tier, games`），**不认识具体数据源**。
- 请求走**主进程 axios**（`window.api.request` 那条链路），不经过渲染层 CSP
  （CSP 的 `img-src` 只影响 `<img>`；若要用第三方图标，记得把域名加进 [index.html](../src/renderer/index.html) 的 CSP）。
- 页面上标注数据来源与更新时间（`101 国服 · 2 小时前`），源挂了就退化到"仅显示熟练度/元数据"，别显示假数据。
- 现在英雄数据页的 `TIER_SEEDS` / `RANK_CURVE_MOCK` 换成 provider 的返回值即可，UI 不用动。

## 7. 已落地（2026-10-14）

「英雄数据 · 版本梯队」已经接上国服官方数据，不再有 mock：

| 位置 | 说明 |
| --- | --- |
| `src/main/stats/tencent101.ts` | 抓取 + 解析 + 归一化（`championId = heroId - 60000`）+ 6 小时缓存 + 每日快照 |
| `userData/champion-stats.json` | 落盘文件：`caches`（每个 lane 的原始榜单）+ `history`（按统计日的胜率快照，保留 21 天） |
| IPC `championStats` | `src/main/index.ts` → `preload`（`window.api.championStats`）→ `@renderer/api` 的 `getChampionStats` |
| `views/champions/index.vue` | 整页改用真实数据 |

页面上的映射关系：

- **位置 Tab** → 接口的 `lane` 参数（`middle` / `bottom`，不是 mid / bot），是**接口侧过滤**，不是前端筛
- **排序** → 四个榜（胜率 / 登场率 / 禁用率 / 梯队），下拉菜单真实生效
- **摘要四个指标**：数据日期（`dtstatdate`）、上榜英雄（返回行数）、本地历史（天数）、我的总熟练度（LCU）
- **名次变化**列：接口原生的 `rankChange`
- **熟练度徽标**：LCU `champion-mastery`（与国服统计无关）

### 与设计稿的三处取舍（都是「没有数据源就不编」）

1. 设计稿的**「对局数」列**——接口不提供（4 个榜每行只有 名次/heroId/胜率/登场率/Ban率/梯队/名次变化），
   所以换成了同样宽度的**「名次变化」**列（真实字段）。
2. 设计稿胜率后面的**涨跌**、以及**近 7 日走势**——接口只返回**当日一份快照**（`dtstatdate` 参数不生效），
   所以改成用**本地每日快照**算：第一次运行显示 `—`，从第 2 天起自动出现真实涨跌，走势随天数累积。
3. 设计稿的**「分析对局」「平均对局时长」**没有任何来源，直接去掉；**「段位」筛选**只显示「全段位」
   且不可点（接口只支持 `itier=255`）。

### 验证过的行为

- `lane=all` → 77 行；`lane=middle` → 39 行（榜首基兰 64.3%，与接口一致）
- 4 个榜切换正确（梯队榜首＝菲奥娜 T0；登场率榜首＝易；Ban 率榜首＝菲奥娜）
- 缓存命中时 0ms；换排序复用同一份 lane 数据，不重复打接口
- 伪造「昨天的快照」后：`historyDays=2`、涨跌算出 `+1.0`、走势 2 个点 —— 说明历史与涨跌逻辑成立
- 未连接 LCU 也能出整张表（统计不依赖客户端），只有熟练度列会缺

**仍然拿不到**：对局数、历史区间（`dtstatdate` 参数不生效，只返回 T-1 一份快照）。
