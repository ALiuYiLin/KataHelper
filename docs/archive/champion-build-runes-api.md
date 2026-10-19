# 推荐出装 / 推荐符文：数据结构

国服**官方数据站**（101.qq.com）的推荐出装与推荐符文接口。对局助手页面的这两张卡就是从这里取数的。

- 代码位置：主进程 [`src/main/stats/tencent101.ts`](../src/main/stats/tencent101.ts) 的 `getChampionBuild` / `getChampionRunes` / `getChampionStrategy`
- 链路：`IPC championStrategy` → preload `window.api.championStrategy` → 渲染层 `@renderer/api` 的 `getChampionStrategy`
- 界面：`views/game/ChampionPanel.vue` 的「推荐出装」卡（6 格 = 核心三件 + 第 4/5/6 件）

> **为什么不是 LCU**：客户端**没有**推荐装接口 —— 3605 个 DTO 定义里没有，英雄详情 DTO（`LolChampionsCollectionsChampion`）只有 `spells/roles/skins/relatedPrimeItemId`，
> `/lol-game-data/assets/v1/champions/{id}.json` 的 `recommendedItemDefaults` 对每个英雄都是 `[]`；
> `/lol-item-sets/*` 是**玩家自己的**套装。符文侧 LCU 只有官方推荐器（`/lol-perks/v1/recommended-pages/...`），不带选取率/场次。

---

## 1. 接口一览

| 用途     | 方法与路径                                                    | 说明                                           |
| -------- | ------------------------------------------------------------- | ---------------------------------------------- |
| 版本表   | `GET https://mlol.qt.qq.com/go/database/versionlist?zone=lol` | 取当前**版本名**（`data[0].name`，如 `16.20`） |
| 推荐出装 | `GET .../go/battle_info/odp_proxy/lol_101strategy_build`      | 按英雄 + 分路 + 段位档                         |
| 推荐符文 | `GET .../go/battle_info/odp_proxy/lol_101strategy_runeinfo`   | 同上，额外带样本场次                           |

请求只需普通头（`User-Agent` / `Referer: https://101.qq.com/`），**不需要 cookie、不需要签名**。

### 必填参数（少一个就会被拒，且报错会依次提示）

| 参数         | 值                                                         | 备注                                                                              |
| ------------ | ---------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `itier`      | `26`                                                       | 站点 UI 的段位档，**26 = 翡翠+**（站点默认档）                                    |
| `version_id` | `16.20`                                                    | ⚠️ **版本名**，不是 `versionlist` 里的数字 `id`（229），也不是 `vkey`（20261009） |
| `lane`       | `MIDDLE` / `TOP` / `JUNGLE` / `BOTTOM` / `SUPPORT` / `ALL` | ⚠️ **必须大写**，小写 `middle` 会返回空数据（不报错，静默为空）                   |
| `championid` | `134`                                                      | 普通英雄 id（**不是** 战力榜那套 `60000+n`）                                      |

### 两个必须知道的坑

1. **数据位置有两种**，解析必须都覆盖：
   - `data.result`（JSON 字符串）—— `lol_101strategy_build` / `_runeinfo` 走这里
   - `data._fieldValues.R<数字>`（JSON 字符串）—— 榜单类接口（如 `lol_101strategy`、`jade_hero_rank`）走这里
     只读 `data.result` 会把明明有数据的接口误判成「空模板」`{"_fieldValues":{"R17960":""},"result":""}`。
2. **参数没凑对时接口不报错，只返回空**。`lane` 大小写、`version_id` 用版本名这两点都是静默失败，排查时不要只看状态码。

---

## 2. 推荐出装：返回结构

`lol_101strategy_build` 的 `data.result` 解析后是一个**扁平对象，每个键是一个出装阶段**，值是 `#` 分隔的候选方案串：

| 字段               | 含义                                                     |
| ------------------ | -------------------------------------------------------- |
| `dtstatdate`       | 数据日期（`20261013`，T-1，按天更新）                    |
| `starting_details` | 初始装（**只有一条**，取排名第 1）                       |
| `shoes_details`    | 鞋子候选                                                 |
| `core_details`     | 核心三件套候选（每条是**三件**组合）                     |
| `forth_details`    | 第四件候选（⚠️ 接口里就是拼错的 `forth`，不是 `fourth`） |
| `fifth_details`    | 第五件候选                                               |
| `sixth_details`    | 第六件候选                                               |

### 行格式

```
<装备id,逗号分隔>_<名次>_<选取率%>_<胜率%>
```

多条候选之间用 `#` 连接。**初始装会重复 id**（`2003,2003` = 两瓶药），不要用 `Set` 去重。

### 真实样例（辛德拉 · 中路 · 翡翠+ · 2026-10-13）

```json
{
  "dtstatdate": "20261013",
  "starting_details": "1056,2003,2003_1_99.36_49.24",
  "shoes_details": "3020_1_72.31_50.4#3158_2_21.52_49.31#3111_3_4.73_44.43#3009_4_3.09_50.16#3047_5_0.6_48.84",
  "core_details": "6655,4645,3157_1_15.19_53.98#6655,4645,3089_2_10.22_51.39#2503,4645,3157_3_6.68_54.87#2503,4645,3089_4_4.72_51.79#2503,4645,3137_5_3.69_52.62",
  "forth_details": "3089_1_25.38_56.08#3157_2_21.7_56.93#3135_3_14.27_53.4#3041_4_10.18_76.16#3137_5_9.94_56.44",
  "fifth_details": "3089_1_24.45_59.12#3157_2_17.9_57.58#3135_3_15.03_54.34#3137_4_10.62_52.33#3041_5_10.23_67.35",
  "sixth_details": "3089_1_23.62_54.76#3157_2_16.87_48.67#3135_3_14.62_42.31#3102_4_11.81_47.62#3137_5_8.55_59.21"
}
```

解析后（id 用 LCU `items.json` 换成名字）：

| 阶段   | 第 1 名                      | 选取率 | 胜率   |
| ------ | ---------------------------- | ------ | ------ |
| 初始装 | 多兰之戒 + 生命药水×2        | 99.36% | 49.24% |
| 鞋子   | 法师之靴                     | 72.31% | 50.4%  |
| 核心   | 卢登的回声 + 影焰 + 中娅沙漏 | 15.19% | 53.98% |
| 第四件 | 灭世者的死亡之帽             | 25.38% | 56.08% |
| 第五件 | 灭世者的死亡之帽             | 24.45% | 59.12% |
| 第六件 | 灭世者的死亡之帽             | 23.62% | 54.76% |

（同一件装备在不同阶段重复出现是正常的：它表示「这个位置的候选排名」。UI 只取每个阶段的第 1 名拼成 6 格。）

### 本项目里的类型

```ts
export interface BuildPhase {
  ids: number[] // 装备 id；初始装会重复
  pickRate: number
  winRate: number
}

export interface ChampionBuildResult {
  ok: boolean
  championId: number
  lane: string // 大写，如 'MIDDLE'
  version: string // '16.20'
  statDate: string // '20261013'
  starting?: BuildPhase
  shoes: BuildPhase[]
  core: BuildPhase[]
  fourth: BuildPhase[]
  fifth: BuildPhase[]
  sixth: BuildPhase[]
  error?: string
}
```

---

## 3. 推荐符文：返回结构

`lol_101strategy_runeinfo` 的 `data.result` 解析后：

| 字段                  | 含义                                              |
| --------------------- | ------------------------------------------------- |
| `dtstatdate`          | 数据日期                                          |
| `rune_top_details`    | **完整符文方案**候选（本项目只用了这个）          |
| `rune_single_details` | 单个符文位/碎片的选择率（⚠️ 格式尚未解析，见 §6） |

### 行格式

```
<名次>_<基石符文id>_<系别码>_<符文id序列,逗号分隔>_<选取率%>_<胜率%>_<场次>
```

多条之间用 `#` 连接。符文 id 序列固定 9 个：**4 主系（第 1 个是基石）+ 2 副系 + 3 属性碎片**，可直接作为 `selectedPerkIds` 写回客户端。

> ⚠️ **不是按名次排列的**。原始串里先出现 `10_`、`11_`、`12_`，然后才是 `1_`、`2_`…。
> 必须按第 1 段的名次排序，否则会把选取率 0.89% / 463 场的冷门方案当成第一推荐
> （真正的第 1 名是选取 23.43% / 12153 场那套）。`src/main/stats/tencent101.ts` 的 `parseRuneRows` 就是干这个的。

### 真实样例（辛德拉 · 中路 · 翡翠+ · 2026-10-13，节选 + 排序后）

```json
{
  "dtstatdate": "20261013",
  "rune_top_details": "10_8229_jj_8229,8226,8210,8237,8451,8473,5005,5008,5011_0.89_46.87_463#11_8229_jm_8229,8226,8210,8237,8017,9105,5005,5008,5001_0.83_55.01_429#12_8229_qd_8229,8226,8210,8237,8321,8347,5005,5008,5011_0.83_53.5_428#1_8112_ws_8112,8139,8140,8106,8210,8226,5005,5008,5001_23.43_45.82_12153#2_8229_qd_8229,8226,8210,8237,8313,8347,5005,5008,5011_15.47_48.55_8025#3_8369_ws_8369,8304,8345,8347,8210,8226,5005,5008,5001_5.61_48.81_2909",
  "rune_single_details": "8005_jj_5001_100.0_0.0_1_3#8005_jj_5005_100.0_0.0_1_1#..."
}
```

排序后的前 3 套：

| 名次 | 基石          | 系别码 | 选取率 | 胜率   | 场次  | 符文序列                                     |
| ---- | ------------- | ------ | ------ | ------ | ----- | -------------------------------------------- |
| 1    | 8112 电刑     | `ws`   | 23.43% | 45.82% | 12153 | 8112,8139,8140,8106,8210,8226,5005,5008,5001 |
| 2    | 8229 奥术彗星 | `qd`   | 15.47% | 48.55% | 8025  | 8229,8226,8210,8237,8313,8347,5005,5008,5011 |
| 3    | 8369 先攻     | `ws`   | 5.61%  | 48.81% | 2909  | 8369,8304,8345,8347,8210,8226,5005,5008,5001 |

> `jj / jm / qd / ws` 这类**系别码的含义没有官方说明**，且与 id 区间不对应（同一套里 `jm` 配的副系是坚决，`qd` 配的是巫术）。
> **不要**用它推断 `primaryStyleId/subStyleId`（见 §5）。

### 本项目里的类型

```ts
export interface RuneRecommendation {
  keystone: number // 基石符文 id，= perkIds[0]
  styleCode: string // 'jj' / 'jm' / 'qd' / 'ws'…，仅用于展示，不要拿来映射系
  perkIds: number[] // 9 个：4 主系（含基石）+ 2 副系 + 3 碎片
  pickRate: number
  winRate: number
  games: number // 样本场次
}

export interface ChampionRunesResult {
  ok: boolean
  championId: number
  lane: string
  version: string
  statDate: string
  runes: RuneRecommendation[] // 已按名次升序
  error?: string
}
```

---

## 4. 消费端要做的事

### 装备 id → 名字 / 价格 / 图标（本地就有，不用打接口）

- **名字 + 价格**：LCU `GET /lol-game-data/assets/v1/items.json`（`name` / `priceTotal`），对局助手已经在拉（`getLcuItems()`）
- **图标**：DDragon `https://ddragon.leagueoflegends.com/cdn/{version}/img/item/{id}.png`（`getItemIconUrl`）

### 符文 id → 名字 / 图标 / **所属系**

- **名字**：LCU `GET /lol-game-data/assets/v1/perks.json`（103 条，实测 `8112 → 电刑`、`8229 → 奥术彗星`、`8299 → 坚毅不倒`）
- **图标**：`perks.json` 的 `iconPath` 是客户端资源路径；本项目 CSP 只放行 DDragon，所以图标应走 DDragon `runesReforged.json`
- **所属系（写回客户端时必须）**：踩过的坑，三个都不能用：
  1. ❌ `GET /lol-perks/v1/styles` 只有 5 条系（8000 精密 / 8100 主宰 / 8200 巫术 / 8300 启迪 / 8400 坚决），**不含 `slots`/`perks`**，拿不到成员关系
  2. ❌ `perks.json` 的条目**没有** `styleId`/`treeId` 字段
  3. ❌ **id 区间也不可靠**：`8299 坚毅不倒` 是**精密**系，id 却落在 82xx（巫术）区间；它的 `iconPath` 目录名甚至写着 `Sorcery`，同样是错的
  - ✅ 可靠来源：DDragon `runesReforged.json`（`trees[].slots[].runes[]`），或 LCU 推荐页 `GET /lol-perks/v1/recommended-pages/...` 返回的 perk 对象（带 `styleId`，也是本项目现有符文卡在用的路径）

### 写回客户端

| 目标   | 接口                                                                       | 注意                                                                                                                                                                                                  |
| ------ | -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 符文页 | `POST /lol-perks/v1/pages`（新建）/ `PUT /lol-perks/v1/pages/{id}`（覆盖） | **自定义符文页有上限**：实测账号 `inventory = {canAddCustomPage:false, customPageCount:2, ownedPageCount:2}`，满了再 POST 会 `400 Max pages reached`。满页时用 PUT 覆盖自己的页（实测 201，不新增页） |
| 出装   | `POST /lol-item-sets/v1/item-sets/{summonerId}/sets`                       | 写成客户端物品套装后游戏内商店可直接用（尚未实现）                                                                                                                                                    |

---

## 5. 数据节奏与礼仪

- 接口数据**按天更新**（`dtstatdate` 是 T-1），命中缓存的时代价是 0ms
- 主进程缓存 **6 小时**（`CACHE_TTL_MS`），缓存键是 `championId|lane|itier`
- 不建议高频调用：这是官方数据站，按天变的数据没有理由秒级轮询

---

## 6. 还没解析 / 已知未做

- `rune_single_details`（形如 `8005_jj_5001_100.0_0.0_1_3`）：单个符文位与属性碎片的选择率，字段含义未确认，**当前未使用**
- `jade_hero_equip` / `jade_hero_skill`：路由存在（会校验 `championid`/`lane`/`itier`），但返回的是 `data._fieldValues.R<id>` 里的**纯字符串**（非 JSON），格式未解析；出装/符文已由 `lol_101strategy_*` 覆盖，暂时用不到
- `itier` 只确认了 `26`（翡翠+）。其它段位档（钻石+ / 大师+ / 全段位等）的取值没扫，所以页面上的「段位」还是写死的全段位
- 符文卡目前仍用 LCU 官方推荐器；切到本文件这套 101 数据需要先按 §4 解决 perk→系 的映射

---

## 附：参数是怎么确定的（接口挂了怎么重查）

参数不是猜的，也不是从旧文档抄的 —— 是**在 Electron 里真实加载 101 站点、抓它自己的请求**得到的：

1. 从 `https://101.qq.com/` 的 HTML 里取到主 bundle：
   `https://lol.qq.com/lolstrategy/assets/<日期>/strategy-<hash>.js`
2. 在 bundle 里搜接口路径，找到 `lol_101strategy_build` / `_runeinfo` 等函数定义
3. 站点源码里这些函数只做 `ot(路径, 参数)` 拼接（没有签名/加密），但参数由各页面组件传
4. 于是用一个最小 Electron 脚本 `loadURL('https://101.qq.com/')` + `webRequest.onBeforeSendHeaders` / `onBeforeRequest`，
   打印它对 `mlol.qt.qq.com` 的真实请求，直接读到了：
   `lol_101strategy?itier=26&version_id=16.20&lane=ALL&sort_metric=1&sort_order=2`
5. 再在页面上下文里 `fetch()` 同一个 URL 验证数据形状（这一步排除了「接口没数据」的误判）

如果哪天接口挂了或参数改了，重复第 4 步即可，不要靠猜。
