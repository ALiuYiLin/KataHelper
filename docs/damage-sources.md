# 伤害来源分类：已知与未知

> 数据源：SGP `match-history-query/v1/.../DETAILS` 的
> `frames[].events[].victimDamageDealt / victimDamageReceived`。
> 每条只有 8 个字段：
> `{ basic, magicDamage, name, participantId, physicalDamage, spellName, spellSlot, trueDamage, type }`
>
> 实测样本：2 局完整 DETAILS（31 帧 / 1848 条 + 另一局），共 310 种来源组合。
> 结构化明细见 [`data/other-damage-structure.json`](./data/other-damage-structure.json)。

## 1. 已经确定的规则（代码里已实现）

| 来源 | 判定依据 | 实测证据 | 图标 |
| --- | --- | --- | --- |
| **装备** | `spellName` 匹配 `^(\d+)active$`，数字就是 **装备 id** | `6631active` → 挺进破坏者、`6698active` → 亵渎九头蛇、`3074active` → 贪欲九头蛇、`3077active` → 提亚马特、`3152active` → 海克斯科技火箭腰带 | DDragon `img/item/{id}.png`（全部 200） |
| **召唤师技能** | `spellName` 以 `summoner` 开头 | `summonerdot`（引燃）、`summonersnowball`（雪球）、`summonersmiteavatarutility` | DDragon `img/spell/Summoner*.png` |
| **小兵** | `name` 含 `Minion` | `HA_ChaosMinionMelee`、`HA_OrderMinionRanged`、`SRU_OrderMinionSiege` | 自绘 `minion.svg` |
| **野怪** | `name` 以 `SRU_` / `sru_` 开头 | `SRU_Baron`、`SRU_Gromp`、`sru_dragon_water`、`SRU_Horde` | 自绘 `monster.svg` |
| **防御塔** | `name` / `spellName` 含 `Turret` | 一局 10 条 | 自绘 `turret.svg` |
| **普攻** | `basic === true` 或 `spellSlot ∈ {63,64,65,73}` | 一局 554 条 | 自绘 `basicattack.svg` |
| **技能** | `spellSlot ∈ {0,1,2,3}`（Q/W/E/R）或 `spellName` 能对上 DDragon | 一局 682 条 | DDragon `img/spell` / `img/passive` |

覆盖率（单局 1848 条）：`basic 554 · ability 682 · monster 93 · item 19 · summoner 16 · turret 10 · other 474`。

## 2. `spellSlot` 的含义（实测归纳）

| 槽位 | 含义 | 证据 |
| --- | --- | --- |
| `0..3` | Q / W / E / R | 具名技能几乎都落在这里 |
| `4..6` | **装备栏位** | `6631active` 落在 6；`summonersnowball` 落在 4/5 |
| `52` | 特殊（少量，未确认） | 一局 76 条，属同一英雄 |
| `63 / 64 / 65 / 73` | 攻击类 | 绝大多数是普攻 |
| `-1` | 无槽位 | 装备特效 / 符文 / 被动，混在一起 |

## 3. 还没搞清的：「其它来源」（占 26%，一局 474 条）

特征：`spellName` 为空，`name` 只是英雄名，**没有任何装备或符文 id**。
我们额外统计了一个字段 `coNamedInSameEvent`（同一次事件里同一玩家还有哪些具名来源），
这是目前最强的线索：

| 英雄 | slot | 次数 | 物理 | 魔法 | 真实 | 同事件还出现 | 推测 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Kaisa | 0 | 22 | 2573 | 938 | 0 | kaisapassive×22, kaisaq×18 | 物理+魔法混合 → 装备 on-hit（破败 + 纳什/智慧末刃） |
| Brand | -1 | 20 | 0 | 1959 | 602 | brandpassive×17, brande×12 | 纯魔法+真实 → 持续伤害装备或符文（焦灼/恶意中伤） |
| Brand | 0 | 17 | 0 | 2070 | 0 | brandpassive×17, brande×13 | 同上，可能是同一件装备的另一种结算 |
| Xerath | 0 | 13 | 0 | 1625 | 0 | xeratharcanopulsechargeup×7 | 技能附带（装备/符文增伤） |
| KSante | 0 | 16 | 1507 | 0 | 0 | ksantep×16, ksanteq×13 | 纯物理 → 装备 on-hit |
| Lissandra | -1 | 20 | 0 | 1177 | 274 | lissandraq×15, lissandraw×14 | 同 Brand |

**能确定的**：`spellSlot` 为 `4/5/6` 的无声条目 = **装备**（栏位即装备栏），但不知是哪件。
**不能区分的**：`spellSlot` 为 `-1` / `0` 的无声条目 —— 装备特效、符文、被动三者混在一起。

## 4. 若要继续细分，两条可行路线

1. **时间戳 + 该分钟装备栏**：如果 SGP `participantFrames` 里有 inventory（待确认），
   可以做「候选装备」列表（列出那个时间点身上带伤害特效的 2~3 件），而不是断言是哪一件。
2. **排除法**：用 `perks` 里的符文列表把非伤害符文剔掉，剩下来的「纯魔法 / 纯真实」
   条目优先归给符文，混合型归给装备。

## 5. 代码位置

| 关注点 | 文件 |
| --- | --- |
| 分类规则 | `src/renderer/src/views/match/detailEvents.ts` → `classify()` |
| 分类类型 | `src/renderer/src/views/match/types/timeline.ts` → `DamageSourceKind` |
| 显示名/图标兜底 | `src/renderer/src/views/match/EventFeed.vue` → `hitDisplay()` |
| 装备名/图标 | `src/renderer/src/utils/itemNames.ts`（自己拉 DDragon 版本号，绕开 CSP） |
| 自绘图标 | `src/renderer/src/assets/icons/common/{minion,monster,turret,basicattack}.svg` |
