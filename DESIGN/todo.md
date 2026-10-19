# kata-helper — UI 变更说明

> 画布 `DESIGN/kata-helper.pen` · 组件库 25 个 · 变量 355 个 · gap / 圆角 100% token 化
>
> **台账规则见 `.agents/rules/design-loop.md`**
> 设计侧改完画布 → 往这里加一条 → 提示用户「请保存」→ 用户回复「提交」后由设计侧提交 `DESIGN/`
> 实现侧落地后**直接删除该行**（提交信息里写明 `todo #N`，历史靠 git 查）

## 待实现（本轮）

| # | UI 变更 | 画布位置 |
| --- | --- | --- |
| 36 | 「推荐出装」tab 改成 **卡片式出装列表**（不再用表格；视觉语言对齐姊妹窗 `cffUE`）：卡头 `出装顺序` + 右侧 `OP.GG · 16.20 · 上路 翡翠+`；下方 `BuildOrder`（竖向 gap `$space-4`）三行：**出门装 ┃ 鞋子**（两列平分）→ **核心装备**（通栏）→ **第四件 ┃ 第五件 ┃ 第六件**（三列平分）。每阶段 = `StageCard`（`$bg-elevated` / `$radius-3xl` / 1.1px `$border` 描边 / padding `$space-4` / 组内 gap `$space-2`），卡头 = 阶段名 `$fs-sm` semibold `$text-primary` + 右侧 `$fs-xs` `$text-muted` 列义（`选用率 · 胜率`）；**不要表头底带、不要行分隔线、不要网格** | `Nnhun` → `nCxAY` 内 `BuildOrder` / `RowPair` / `StageCard` |
| 37 | 卡内行 `BuildRow`（无描边、`gap $space-2`、`alignItems center`）= 图标（通栏 24 / 窄卡 20，`$radius-lg`，核心组合用 `›`、出门装两件并列无箭头）+ 右侧数值，**数值必须竖向对齐**（列头语义放卡头 hint，行内不再重复「选用/胜率」前缀）：通栏核心卡三列**固定宽右对齐** `56 / 56 / 66` = `选用率% / 胜率% / 场次 场`；窄卡（出门装/鞋子）数值竖堆 `选用率% + 场次 场` 右对齐 + 右侧 `胜率%`（宽度天然一致，右边缘对齐）；三列卡（四/五/六件）竖堆 `选用率% + 场次 场`，卡头 hint `选用率`。每卡首行选用率 `$accent-blade-strong` semibold。**行数必须与 op.gg 一致：出门装 2 · 鞋子 2 · 核心 5 · 第四件 5 · 第五件 5 · 第六件 5；四/五/六件无胜率不编数** | `BuildOrder` 内各 `StageCard` 的 `StageHead` / `BuildRow` |
| 38 | **去掉选择交互**（按用户反馈「应用时不用选择」）：删 radio / 「已选」/ 备选核心列表；按钮文案 `应用符文与出装` → `应用配装方案`；状态两行：`数据 OP.GG · 16.20 · 上路 翡翠+ · 英雄胜率 49.83%`（`$text-muted`）+ `第四/五/六件 OP.GG 不提供胜率；应用将写入整套配装，覆盖第 2 页`（`$gold-blade`）；窗口 489 × **855** `Nnhun` → `yI89p` / `Oox1D` / `yNUXv` |
| 39 | 小窗壳：TabBar 非激活项 `符文推荐` fill `$accent-blade` → `$bg-elevated`（修「两个 tab 都高亮」）；英雄 chip 头像换 `kata-helper-assets/champions/Yone.png`、文案 `永恩 · 上路 · 翡翠+` | `Nnhun` → `tJYJG` / `Xdc6z` / `ksMMr` |
| 40 | 出装顺序卡头右上换成**两个筛选下拉**（用户要求：段位 + 分路），包在 `Filters`（gap `$space-1`）里，**顺序：分路 ┃ 段位**，两枚 pill 同构（`$bg-elevated` + `$radius-md2` + 1.1 `$border` + padding `[space-1-5, space-2]` + gap `$space-1`）：`LaneSelect` = 分路图标 16（`assets/lanes/<top/jungle/mid/bot/support>.png`）+ `上路` + `chevron-down` 12；`TierSelect` = 段位徽章 18（`assets/rank/emblem-<tier>.png`）+ `翡翠+` + `chevron-down` 12。文字 `$fs-xs` `$text-primary` semibold、chevron `$text-muted`；状态行改 `数据 OP.GG · 16.20 · 按所选分路与段位统计（当前：上路 / 翡翠+）` | `Nnhun` → `v0cH0` 内 `CcHEx` `Filters` → `TF71q` `LaneSelect` / `Ql763` `TierSelect` |
| 41 | 两个下拉的**展开态各一帧**（画布右侧同一列）：`段位筛选 · 展开态`（`Q0h5ic`，x3789/y11634）= `TierMenu` 186 宽、7 行（全部段位 · 大师+ · 钻石+ · **翡翠+✓** · 铂金+ · 黄金+ · 白银）；`分路筛选 · 展开态`（`FxTNi`，x3789/y11928）= `LaneMenu` 168 宽、5 行（**上路✓** · 打野 · 中路 · 下路 · 辅助）。面板统一 `$bg-elevated` + `$radius-2xl` + 1.1 `$border` + padding `$space-1`、行 gap `$space-0`；行 = 图标 16 + 标签 `$fs-xs` + 右侧 `check`；选中行 `$accent-blade-soft` 底 + `$accent-blade-strong` semibold + check | `Q0h5ic` → `UIqKE` `TierMenu`；`FxTNi` → `UFLUL` `LaneMenu` |

## 交互与产品约定

- **推荐出装不再需要选择**：窗口直接列出整套配装（前期 / 核心 / 更多可选装/后续件），点「应用配装方案」一次性写入客户端「配装方案」页（对应用户截图里的 前期装备 / 核心装备 / 更多可选装 结构，图标下显示价格）。不提供 radio、不需要逐项勾选。
- **展示形式对齐 op.gg 的「出装顺序」section**：阶段分组（出门装 / 鞋子 / 核心装备 / 第四件 / 第五件）+ 每行 `装备图标 … 选取 / 场次 / 胜率`；第四/五/六件 op.gg 不给胜率，不要编。
- **按键映射默认进快照**：保存弹窗第一项、默认勾选；快照列表与详情优先展示（同一台电脑换号，键位 / 快捷施法 / 灵敏度需与主播本人一致）。
- **导入只入库、不自动应用**：导入后需手动点「应用」。
- **应用会覆盖当前账号**：确认弹窗给出警示条 + 三项摘要，并在应用前自动生成「还原点 · 应用前（自动）」。
- 单条快照 60–67 KB，格式 v2，版本号写入文件。
- **中立资源图标目前是占位**：资源目录里没有龙 / 先锋 / 男爵 / 巢虫的美术，时间轴先用 lucide `bug / zap / shield / skull` + 分类色（巢虫 lime、亚龙 gold、先锋 stone、男爵 fuchsia），上线前换成官方图标。
- **推荐出装的数据口径 = OP.GG 出装顺序**（`op.gg/zh-cn/lol/champions/{champion}/build`，筛选：上路 · 翡翠+ · 当前版本）：
  - 每个数字都是「选取率 + 样本量 (+ 胜率)」，样本量 < ~5,000 场的不展示（本轮 第五件 61.50% 只有 4,161 场，已保留但不再往下列）。
  - **OP.GG 的「第四/五/六件装备」表只有选取率 + 场次、没有胜率列** → 界面显示 `—`，不要用「核心装备」那几行的胜率去补。
  - 核心装备胜率天然偏高（统计只含「把三件做完」的对局，有存活者偏差），展示时必须带场次，避免被当成英雄胜率。
- **同一小窗的两个 tab 状态是独立帧**：`cffUE`（符文推荐）和 `Nnhun`（推荐出装）目前示例英雄不同（劫 中单 / 永恩 上路），实现时以运行时真实英雄为准，不要硬编码。

## 开发约束

- 所有颜色 / 间距 / 圆角 / 字号走变量（`$` 前缀），禁止字面量 hex；变量名必须先确认存在，拼错会静默丢弃整条属性。
- 伤害类型色新增 3 个三值变量：`dmg-physical` 红 / `dmg-magic` 蓝 / `dmg-true` 白（按联盟习惯，浅色主题自动转深红 / 深蓝 / 深灰）。
- 页面与卡片均为组件实例（25 个组件 / 55 屏），改组件即全站生效。
- **descendants 覆盖路径不可重写**：同一条覆盖路径写过一次后，再用 `Update` 改它会报 `Node not found for override path`；只能把组件里的节点替换成新 id 拿一条新路径，或在另一次调用里先清空再写。
- **编号不回收**：历史条目已清空（#17–#35 已实现并删除），新条从 **#36** 起，不复用旧号。
- 道具图标用 `kata-helper-assets/items/<itemId>.png`（DDragon id），英雄头像用 `kata-helper-assets/champions/<Champion>.png`，**不要新画图标、也不要用 lucide 代替装备**。
- 段位徽章 `assets/rank/emblem-*.png` 是 2560×1440 的大留白图（徽章本体只占中间约 23% × 30%），**必须裁切**：设计稿用 image `transform: [4.35, 0, 0, 3.28, -1.675, -0.935]`；实现侧直接用 LCU/SGP 的 rank 小图标即可，不要拿这张大图缩放。
- 装备价格 / 名称：本轮不展示价格；以后如果要加，以 DDragon `16.20.1` `data/zh_CN/item.json` 的 `gold.total` 为准，不要手写估值。
