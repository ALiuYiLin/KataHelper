# kata-helper — 当前设计稿变更说明

> 画布 `DESIGN/kata-helper.pen` · 21 个顶层 frame · 屏幕 1600×1000 · 只保留赤刃版面
> 组件库 **19 个** · 变量 141 个 · gap/圆角 100% token 化

---

## 一、重构进度

| 步骤 | 内容 | 状态 |
| --- | --- | --- |
| 1 | 主题收敛：删 14 个主题 fork 屏；颜色变量三值 `blade / dark / light` | ✅ |
| 2 | Shell + 原子组件（Sidebar / ScrollBar / WindowControls / Tag / Badge / SectionHead） | ✅ |
| 3 | 度量 token（space / radius / stroke / icon + 说明板专用 doc-*） | ✅ |
| 4 | 列表与表格滚动视口统一；排行榜/英雄数据分页脚注恢复 | ✅ |
| 5 | 顶栏组件化（TopBar + 4 变体，12 屏全部实例） | ✅ |
| 6 | PlayerCard 拆 4 子组件并重组（PlayerHeader / StatGrid / TagStrip / HistoryList） | ✅ |
| 7 | 10 张卡改为 `PlayerCard` 实例 + 数据覆盖 | 待做 |
| 8 | `TeamBlock`（蓝/红两队同组件两套 props） | 待做 |
| 9 | 表格三件套 `TableHead / TableRow / TableFoot` | 待做 |
| 10 | 组件页分区（Shell / 原子 / 数据单元 / 业务）+ 命名治理（V/L/S/R → 语义名） | 待做 |

## 二、组件库（19 个）

| 类别 | 组件 | 实例 |
| --- | --- | --- |
| Shell | `Sidebar` | 12 |
| Shell | `TopBar` / `TopBarPhase` / `TopBarTabs` / `TopBarImport` / `TopBarSave` | 8 / 1 / 1 / 1 / 1 |
| Shell | `ScrollBar` | 18 |
| Shell | `WindowControls` | 11 |
| 原子 | `Tag` / `Badge` / `SectionHead` | 33 / 4 / 21 |
| 数据单元 | `ChampionAvatar` / `StatCard` / `NavItem` | — |
| 业务 | `PlayerCard` → `PlayerHeader` / `StatGrid` / `TagStrip` / `HistoryList` | 待铺开 |
| 业务 | `MatchRow` | 66 |

## 三、主题与颜色

- 轴 `mode = blade（默认）| dark | light`，70 个颜色变量三值齐备：表面 5、描边 4、文字 4（含 `on-accent`）、accent 4、状态 4、玻璃 6、标签 5 组、队伍 4 组。
- 依据：说明板 `主题色板 · THEME TOKENS`（`DidRR`）。
- 字面量颜色 1026 → 677 次（余量为装饰白/透明/壁纸渐变/色板展示）。

## 四、字号与度量

- 字号 6 档：`$fs-xs 13 / sm 14 / base 16 / md 17 / lg 18 / xl 20`。
- 度量：`space-0…17`、`radius-xs…14`、`stroke-1..3`、`icon-xs…lg`；说明板用独立 `doc-space-* / doc-radius-*`（1.0 比例）。
- token 值=当前实际值，替换零位移；统一到整数刻度时改 token 值即可全站生效。

## 五、下一步说明（为什么 10 张卡要单独一轮）

10 张卡改为 `PlayerCard` 实例需要对每张卡覆盖约 15 组 descendants（名字 / 两级段位 / 4 格统计的标签与数值 / 3-4 个标签 / 前 10 条历史），且必须逐卡截图核对，属单轮工作量；目前画布保持可用状态，未做半成品替换。

## 六、已知问题

- 排行榜 / 英雄数据表体已可滚动，脚注可见。
- 残留 1–5px 偏差：`对局助手 TeamsRow` 5px、个别 `Tag` 1px、`Plot` 曲线刻意超出绘图区。

## 七、提交记录

| commit | 内容 |
| --- | --- |
| `650e8fd` | 基线 |
| `716abb4` | 字号 6 档 |
| `9c14c66` | 画布 1600 宽、列表滚动 |
| `76e2fef` | 定稿 1600×1000 |
| `496dbe9` | 主题收敛 |
| `45e495c` | Shell 原子组件 + 度量 token |
| `d389ee0` | SectionHead / Badge |
| `06460bb` | 表体滚动视口 |
| `a952ee2` | 顶栏组件化 |
| `ebdb014` | PlayerCard 子组件 |
| `c68f0e5` | PlayerCard 重组 |
