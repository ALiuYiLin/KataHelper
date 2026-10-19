# 英雄数据速查

两块：**推荐出装/符文**（LCU 给的官方推荐）与**胜率/登场率/Ban 率**（第三方，或国服官方站）。

> 逐接口返回结构、参数推导过程见 `docs/archive/champion-build-runes-api.md` 与
> `docs/archive/champion-stats-sources.md`。

## 1. 推荐出装 / 推荐符文（LCU）

| 用途 | 端点 |
| --- | --- |
| 推荐出装 | `/lol-perks/v1/recommended-pages` 不信 → 用 `/lol-champ-select/v1/skin-carousel-skins`？ 否：见 archive |
| 推荐符文 | `/lol-perks/v1/recommended-pages`（按位置/英雄） |

要点（实测确认）：

- 推荐数据**按 championId + position** 组织，position 取值即 `TOP/JUNGLE/MIDDLE/BOTTOM/UTILITY`
- 消费端要做：合并同英雄多套推荐、按胜率/使用率排序、缺数据时退回本地常量
- **礼仪**：不要在选人阶段高频轮询（客户端同时在做自己的推荐计算）

## 2. 胜率 / 登场率 / Ban 率

| 来源 | 可否直接用 | 说明 |
| --- | --- | --- |
| 国服官方数据站 | ✅ 最贴合国服 | 需要解析页面，注意频率 |
| 腾讯静态英雄表 | ✅ 稳定 | 只有基础信息，没有胜率 |
| OP.GG / U.GG 等第三方 | ⚠️ 可用但有坑 | ToS 与反爬，别做高频抓取 |

已落地做法：优先官方/静态表，胜率类只在需要展示时按需拉 + 本地缓存，不做后台轮询。

## 3. 明确不做

- 抓第三方站做「评分」复刻（`docs/archive/opgg-score-research.md` 的结论：不可复刻，别投）
- 高频轮询任何一方（客户端 API 与第三方都受不了）
