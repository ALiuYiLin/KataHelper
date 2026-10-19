# OP.GG 的「玩家评分」到底怎么算？我们能不能用 LCU / SGP 复刻

> 调研日期：2026-10-18。结论按**证据强度**分三档标注：
> 【官方】= op.gg 自己写的；【实测】= 我在本机 / 抓下来的数据上验证过；【推断】= 合理但无公开证据。
>
> 一句话结论：**公式没公开，且 op.gg 不覆盖国服。**
> 想"逐位算出一样的分数"不现实；想"做一套同口径、同观感的 0–10 评分"完全可行，
> 而且**数据不是瓶颈 —— SGP 给的比 op.gg 需要的还多**，缺的是基线（全服分布）和模型权重。

---

## 0. 先分清 op.gg 的几个"评分"

op.gg 页面上叫「评分」的东西不止一个，混在一起讨论会得出互相矛盾的结论：

| 名字 | 是什么 | 粒度 | 现在还在吗 |
| --- | --- | --- | --- |
| **OP Score** | 每局 0.0–10.0 的表现分，带 MVP / ACE 徽章 | 一局一人 | ✅ 主力指标（beta） |
| **Timeline OP Score** | 同上的**时间序列版**：峡谷每 5 分钟、大乱斗每 3 分钟算一次，终局值即最终 OP Score | 一局一人一条曲线 | ✅ 2025–2026 新增 |
| **POG** | 对局详情页的 "Player of the Game" 类标记 | 一局 | ✅（与 OP Score 并列展示） |
| **账号 MMR / 星级平均分** | 早年 op.gg 给账号估的隐藏分 / 平均星级 | 账号 | ❌ 已下线 |
| 英雄榜的「OP Score」 | 英雄梯队页的胜率/BP 综合分 | 英雄 | ✅（和玩家评分不是一个东西） |

本文只说前两个。本文里「OP 评分」= OP Score。

---

## 1. 官方口径（能查到的全部"事实"）

来源：[OP Score explained（en）](https://help.op.gg/hc/en-us/articles/31088715328665-OP-Score-explained)、
[OP评分说明（zh-cn）](https://help.op.gg/hc/zh-cn/articles/31088715328665)、
[OP스코어 알아보기（ko）](https://help.op.gg/hc/ko/articles/31088715328665)。三语版本措辞一致。

原文能提炼出的全部信息：

1. **定义**：「基于召唤师指标、估计（estimates / 추정）游戏内活跃程度的评估系统」，**0–10 分**。
   【官方】
2. **MVP** = 胜方评分最高者；**ACE** = 败方评分最高者。
   官方英文是「the summoner on the winning team with the highest OP Score **among all 10 players**」，
   韩文是「승리 팀이며 10명 중 OP스코어가 제일 높은 소환사」—— 字面带「10 人中最高」，
   但主语被限定在胜方，所以稳妥理解是**「胜方内部最高」**：败方就算拿到 9.9 也只能是 ACE，
   不会因为分数比胜方所有人都高而抢走 MVP。（实现徽章时按这个来，别按"全场最高"。）【官方】
3. **Timeline OP Score**：峡谷**每 5 分钟**、大乱斗**每 3 分钟**计算一次，
   **游戏结束那一刻的最终值 = 官方记录的 OP Score**。
   并且会根据曲线形状给出 14 个关键词/解读（坚韧、势不可挡、不屈意志…）。【官方】
4. **状态**：beta，「可能因不同对局的特性偶尔出现不准确」。**【官方 = 它自己承认不是稳定公式】**
5. **官方从头到尾没有列出参与计算的指标，也没有给权重、没有说是否按位置归一、没有说是否用机器学习。**
   三语版本都一样 —— 这不是翻译缺失，是刻意不公开。

对局详情页的说明（[Viewing detailed match data](https://help.op.gg/hc/en-us/articles/31091817743129)）
也只写到「提供每位玩家的 OP Score、POG 等关键指标」，同样没有公式。

### 1.1 我们实际能在外部看到什么（这决定了"能不能反推"）

【实测】抓 `op.gg/lol/summoners/kr/<RiotID>` 的 HTML，页面里嵌了一份 JSON-LD，
每局只有这 11 个字段：

```
matchId(不透明串) / queueType / champion / result /
kills / deaths / assists / kda / cs / opScore / opScoreRank / arenaPlacement
```

也就是说 **op.gg 对外只暴露 `opScore` 和 `opScoreRank(1..10)` 两个结果字段，
配套的输入字段只有 KDA 和 CS**。伤害、承伤、金币、视野、参团、位置——页面上一个都没给。

> 结论：**靠"看输出反推权重"是做不到的**，因为公开侧连完整的输入向量都不给。
> 想反推必须自己重建同一局的全部指标（这正是 LCU/SGP 能做的部分），
> 而且还得假设 op.gg 的模型在观察期内不变 —— 而它明说是 beta，会改。

---

## 2. 它为什么不可能是一个"固定公式"（三条证据，按强度排）

| # | 证据 | 强度 |
| --- | --- | --- |
| 1 | **Timeline 评分**：每 5 分钟产出一个点，终局值只是最后一个点。这意味着输入是**时间序列**，不是终局快照——同样 20/3/10 的终局数据，前期崩盘后期翻盘 vs 全程碾压，轨迹不同分也不同 | 【官方】强 |
| 2 | 官方自称 **estimates / beta / 会不准**。纯算术公式不会"偶尔不准"，有这个问题的是模型 + 归一化 | 【官方】中 |
| 3 | 社区长期反馈：**同样的 KDA/伤害，不同补丁、不同位置、不同段位拿到的分不一样**；辅助和 ADC 的"合格线"明显不同 | 【推断】中（见 §3） |

由此可以反推它的结构大概率是：

```
原始指标 → 按「位置 × 英雄/版本」基线归一化（百分位/z-score）→ 时间轴上滚动聚合 → 模型打分 → 映射 0–10
```

**关键在"基线"**：op 评分是**相对分**，不是绝对分。同样是 700 DPM，
在黄金局是中单前 30%，在王者局可能只有后 40%。这类分数**必须**有一张
「版本 × 位置 × 英雄 × 分钟」的全服分布表才能算。

---

## 3. 推算它的输入清单（并标注我们能不能拿到）

按 op 评分的用途（"估计活跃程度"）和 op.gg 对局详情页展示的指标推断，输入大概率是下面这些。
「LCU」「SGP」两列全部是**本机实测**（工具：LCU `lol-match-history/v1/games/{gameId}`、
SGP `match-history-query` 的 SUMMARY / DETAILS）。

| 输入 | 说明 | LCU 能拿吗 | SGP 能拿吗 |
| --- | --- | --- | --- |
| 击杀 / 死亡 / 助攻 / KDA | 基础 | ✅ `stats.kills…` | ✅ 同名字段 + `challenges.kda` |
| 对英雄伤害 | carry 的核心 | ✅ `totalDamageDealtToChampions` | ✅ 同上 + 每分钟累计（`damageStats`） |
| 承伤 | 坦克/前排的核心 | ✅ `totalDamageTaken` | ✅ 同上 + 每分钟累计 |
| 金币 / 分均金币 | 发育 | ✅ `goldEarned` | ✅ + `challenges.goldPerMinute` |
| 补刀（含野怪） | 发育 | ✅ `totalMinionsKilled` / `neutralMinionsKilled` | ✅ 同上 |
| 视野（眼/排眼/视野分） | 辅助的核心 | ✅ `visionScore` / `wardsPlaced` 等 | ✅ + `visionScorePerMinute` / `wardTakedowns` |
| 治疗/护盾 | 辅助/软辅 | ✅ `totalHeal`、`totalDamageShieldedOnTeammates` | ✅ + `effectiveHealAndShielding` |
| 参团率 | 队伍相对 | ⚠️ 自己算（kills+assists ÷ 队伍击杀） | ✅ 直接给 `challenges.killParticipation` |
| 伤害占比 / 承伤占比 | 队伍相对 | ⚠️ 自己算 | ✅ `teamDamagePercentage` / `damageTakenOnTeamPercentage` |
| 单杀 / 塔皮 / 首塔 / 大小龙参与 | 节奏贡献 | ⚠️ 部分要自己算 | ✅ `soloKills` / `turretPlatesTaken` / `baronTakedowns` … |
| 每分钟伤害曲线 | **Timeline 评分的核心** | ❌ 时间轴帧里**只有** `currentGold/totalGold/xp/level/CS/position`，**没有任何伤害** | ✅ 每帧 `damageStats`（对英雄伤害、承伤，累计值） |
| 控制时长 / 被控时长 | 团战贡献 | ⚠️ 只有全场合计 | ✅ 每帧 `timeEnemySpentControlled`（口径存疑，需验证） |
| 位置 | **一切归一化的前提** | ⚠️ 只有 `participant.timeline.lane/role`（legacy），实测不可靠，见 §3.1-4 | ✅ `teamPosition` / `individualPosition`，5 个位置各一个，干净 |
| **全服/位置/版本基线** | **相对分的分母** | ❌ 完全没有 | ❌ 完全没有 |

### 3.1 三个实测出来的"坑"（会直接误导做评分的人）

1. **Riot 自己的玩家评分字段是死的。**
   `participants[0].stats.PlayerScore0 … PlayerScore11` 在 LCU 与 SGP 里**实测全为 0**；
   `totalPlayerScore` / `totalScoreRank` 也恒为 0；`combatPlayerScore` / `objectivePlayerScore` 同样 0。
   → 别指望"直接读 Riot 的评分"，它 2019 年前后就废弃了。
2. **LCU 的对局详情里没有 `challenges`。** SGP SUMMARY 里却有 **121 项**，
   包括 `killParticipation`、`teamDamagePercentage`、`damageTakenOnTeamPercentage`、
   `kda`、`goldPerMinute`、`damagePerMinute`、`visionScorePerMinute`、`soloKills`、`turretPlatesTaken`……
   这些正是"相对队伍/相对位置"的现成派生指标。**做评分 SGP 省一半工作量。**
3. **LCU 的位置字段不可靠，SGP 的才干净。**
   同一局（`11376590914`，CLASSIC / queue 420）：
   LCU `participant.timeline` 给出 `JUNGLE / JUNGLE / MIDDLE / BOTTOM / BOTTOM`（**同队两个打野**，
   Akali 被标成 JUNGLE）；SGP 的 `teamPosition` 是 `TOP / JUNGLE / MIDDLE / BOTTOM / UTILITY`（五个位置各一）。
   → **要做「按位置」的基线，位置必须取 SGP**，否则基线本身是脏的。
4. **LCU 时间轴事件只有 3 种**（`CHAMPION_KILL` / `BUILDING_KILL` / `ELITE_MONSTER_KILL`），
   SGP DETAILS 有 **17 种**（含 `ITEM_PURCHASED`、`WARD_PLACED`、`SKILL_LEVEL_UP`、`TURRET_PLATE_DESTROYED`…）。
   → 只要想做 Timeline 那种"每 5 分钟一个点"，**必须走 SGP**，LCU 无解。

（数据出处：`src/shared/sgp/types/match-history.ts`、`docs/sgp-data-source.md` §5、
`docs/lcu-game-timeline-api.md`，以及本机 `%TEMP%\lcu-probe\` 里的真实样本。）

---

## 4. 那到底能不能"算出一样的评分"？—— 分三种目标回答

| 目标 | 可行性 | 为什么 |
| --- | --- | --- |
| **A. 数值逐位一致**（算出来就是 8.7） | ❌ **不可行** | ① 模型权重/结构未公开；② 需要全服基线表，我们没有也不可能有全量；③ 官方 beta 会迭代，今天对上明天就对不上；④ **op.gg 不覆盖国服**（见 §5），连比对样本都取不到 |
| **B. 同局排序一致 / MVP 命中** | ⚠️ **可以做到"很像"**（乐观估计 Spearman 0.8+，需实测） | 排序只看相对好坏，比数值鲁棒得多。只要指标选对 + 位置基线合理，前 3 名和 MVP 大概率能对上；但"辅助 vs 中单谁该拿 MVP"这类边界分歧永远存在 |
| **C. 观感一致的 0–10 分**（用户觉得"和 op.gg 一个意思"） | ✅ **完全可行，而且现在就该做** | 现有 `computeAkariScore()` 已经是这个形态（9 项、满分 17）；改成 0–10 + 位置基线即可 |

### 4.1 为什么"读 op.gg 的分数"也不是答案

技术上，op.gg 的 `opScore` 就在页面 JSON-LD 里，抓下来最省事。但是：

- **国服没有 op.gg。**【实测】op.gg 前端内置的服务器枚举只有
  `br / eune / euw / jp / kr / lan / las / me / na / oce / ru / sea / tr / tw / vn`，
  **没有 `cn`**。`op.gg/lol/summoners/cn/...` 也不会给你任何东西。
  → 我们面向国服用户，"和 op.gg 对齐"这件事**没有参照物**。
- 抓它的非公开数据属于对方 ToS 禁止的行为，且随时会换（旧 `lol-web-api.op.gg` 域名现在就 NXDOMAIN 了）。
- 国服有 SGP 直连（`hn1-k8s-sgp.lol.qq.com:21019`，见 `docs/sgp-data-source.md`），
  数据是我们自己拿到的，稳定性和合规性都比爬 op.gg 好。

**所以真正该做的不是"复刻 op.gg"，而是"做一套 op.gg 风格的自家评分"。**

---

## 5. 国服特殊性（这条最容易漏）

- 我们跑在 **TENCENT 服**，op.gg 的数据库里没有这些账号 → **没有可对齐的 ground truth**。
- 但国服 **SGP 是通的**（已实测 HN1/HN10/TJ100…），而且**能读别人的对局**（DETAILS 跨玩家 200）。
  → 这意味着**基线数据可以自己采样攒出来**：随机捞 N 局 DETAILS，按 patch × 位置 × 英雄统计分位数。
  这是从"队内归一化"升级到"全服归一化"的唯一现实路径。
- 注意合规：只做本地计算、不外分发原始数据（与 LCU 同级的灰产边界）。

---

## 6. 如果要做，推荐怎么落地

### 6.1 分层结构（把现在的 score.ts 拆开）

```
src/renderer/src/business/score/
  features.ts    # 一局一人 → 原始特征（12~16 个），LCU/SGP 各一个 adapter
  baseline.ts    # 基线表：patch × position × champion → {p10,p25,p50,p75,p90} 或 (mean,std)
  percentile.ts  # 原始值 → 0..1（分位），clamp 到 [0.02,0.98] 防极端
  opscore.ts     # 加权聚合 → 0..10；输出分项，便于 UI 解释
```

现有 `src/renderer/src/views/match/details-table/score.ts` 的问题很具体：
**分母是「本队 4 人的平均值」**（`teamAverage`），不是全服同位置基线。
后果是——你排到 4 个菜鸡，你拿 17 分满分；你排到 4 个代练，你只有 8 分。
设计稿里 10 个人分数拉得很开（4.80~15.04）正是这种"队内相对化"的副作用。
op.gg 的相对分是**对全服同位置**（推断，见 §2），不是对队友，这是口径上最大的差别。

### 6.2 建议的特征与权重（初值，待拟合）

先用"可解释、能验证"的一版，权重明确写成待标定：

| 特征 | 方向 | 建议初值权重 | 归一化方式 |
| --- | --- | --- | --- |
| 参团率 | ↑ | 0.15 | 位置分位 |
| 对英雄伤害 / 分均 | ↑ | 0.15 | 位置+英雄分位 |
| 承伤 / 分均（前排加权） | ↑ | 0.10 | 位置分位 |
| 金币 / 分均 | ↑ | 0.10 | 位置分位 |
| CS / 分均 | ↑ | 0.10 | 位置分位 |
| 视野分 / 分均 | ↑ | 0.10 | 位置分位（辅助权重更高） |
| 治疗+护盾 / 分均 | ↑ | 0.05 | 位置分位 |
| KDA（对数化） | ↑ | 0.10 | 位置分位 |
| 死亡 / 分均 | ↓ | 0.05 | 反向分位 |
| 单杀 + 塔皮 + 龙/先锋参与 | ↑ | 0.05 | 绝对值，封顶 |
| 胜负 | ↑ | 0.05 | 0/1（op.gg 公开口径没提胜负项；先给低权重，等实测分布再调） |

聚合：`score = 10 * sigmoid(Σ wᵢ * (pᵢ - 0.5) * k)`，`k` 用来调分布宽度（建议先取 2.5，
让均值≈5.5、标准差≈1.5，**这是先验，要用实测分布校准**）。
输出时必须**同时给分项百分位**（"参团率高于同位置 92%"），这样 UI 才说得清为什么给这个分。

### 6.3 验证方法（没有 op.gg 标签时怎么办）

1. **同局排序**：同一局 10 个人算完，跟"人类直觉排序"（胜方/败方各自伤害+参团+视野的综合）比 Kendall τ；
2. **MVP 命中率**：我们算的胜方第一 vs 队伍里"公认 carry"，人工标 100 局即可；
3. **分布体检**：均值、标准差、位置均值差（辅助不该系统性低于中单太多）、
   **队内方差**（现在队内归一化 → 队内最强的人每项都顶格，分数被"队友有多菜"放大）；
4. **外部对齐（可选）**：借一个国际服账号，抓 op.gg 页面 JSON-LD 的 `opScore`，
   在**同一批对局**上算 Spearman。这是唯一能"对表"的路径，但样本量受限于 op.gg 能查到的账号。

### 6.4 分阶段

| 阶段 | 做什么 | 产出 |
| --- | --- | --- |
| P0（1–2 天） | 把现 score.ts 改口径：队内平均 → 位置基线（先用一个**手填的粗基线**：按位置给 DPM/GPM/VSPM/参团的目标中位数） | 分数不再被队友水平绑架 |
| P1（3–5 天） | SGP 批量捞 DETAILS（比如 2000 局）→ 生成 `baseline.json`（patch × position） | 真·全服分位 |
| P2（1 周） | 权重拟合：用"是否获胜"或"人工排序"做弱标签，logistic/线性回归定权重；加 per-champion 修正 | 排序一致性可测 |
| P3（可选） | Timeline 版：用 SGP 每帧 `damageStats` 复刻"每 5 分钟一个点"的曲线 | 对局详情页的评分曲线图 |

---

## 7. 直接回答最初的问题

1. **op.gg 的玩家评分怎么算的？**
   官方只说：基于召唤师指标估计表现、0–10、胜方最高=MVP/败方最高=ACE、
   峡谷每 5 分钟算一次时间轴评分、终局值即最终分、目前 beta。
   **指标清单、权重、是否百分位归一化、是否机器学习，全部未公开。**
   从"每 5 分钟一个点"+"自称会不准"可以确定它不是简单加权公式，而是**以全服同位置基线做相对化的、吃时间序列的模型**。
2. **用 LCU / SGP 能不能算出一样的评分？**
   - **数值一致：不能。** 缺模型权重、缺全服基线、官方还在迭代，且国服根本没有 op.gg 数据可对照。
   - **排序/形态一致：能，且值得做。** 输入侧完全够：
     LCU 能覆盖全部**静态结算**指标（118 个 stats 字段，自己派生参团/占比）；
     SGP 更进一步给出 **121 项 challenges + 每分钟伤害/承伤/控制 + 17 类事件**，
     已经超过 op.gg 公开口径里能用到的东西。
   - **真正缺的不是接口，是「基线」和「权重」**：基线可以靠国服 SGP 采样自建，权重可以用弱标签拟合。
3. **最该先修的一件事**：把现有评分的分母从「本队平均」换成「同位置全服基线」，
   否则同一套算法在不同队友水平下会给出系统性偏差。

---

## 8. 参考

- 官方：<https://help.op.gg/hc/en-us/articles/31088715328665-OP-Score-explained>
- 官方（中）：<https://help.op.gg/hc/zh-cn/articles/31088715328665>
- 官方（韩）：<https://help.op.gg/hc/ko/articles/31088715328665>
- 官方对局详情说明：<https://help.op.gg/hc/en-us/articles/31091817743129-Viewing-detailed-match-data>
- 社区讨论（评分可信度/算法差异）：<https://www.zhihu.com/question/592330475>
- 本项目内相关文档：
  [`docs/sgp-data-source.md`](sgp-data-source.md)（SGP 能力与实测）、
  [`docs/lcu-game-timeline-api.md`](lcu-game-timeline-api.md)（LCU 时间轴上限）、
  [`docs/lcu-api-opportunities.md`](lcu-api-opportunities.md)（LCU 能/不能做什么）、
  [`src/renderer/src/views/match/details-table/score.ts`](../src/renderer/src/views/match/details-table/score.ts)（现有 Akari Score 实现）
