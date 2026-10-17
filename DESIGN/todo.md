# kata-helper — 当前设计稿变更说明

> 画布 `DESIGN/kata-helper.pen` · 21 个顶层 frame · 屏幕 1600×1000 · 一套赤刃版面
> 组件库 11 个 · 变量 141 个 · token 引用 5353 处

---

## 一、系统化重构进度

| 步骤 | 内容 | 状态 |
| --- | --- | --- |
| 1 | 主题收敛：删 14 个主题 fork 屏，只留赤刃；颜色变量三值 `blade / dark / light` | ✅ |
| 2 | Shell + 原子组件：`Sidebar`(12 实例) / `ScrollBar`(16) / `WindowControls`(11) / `Tag`(33) / `Badge`(4) / `SectionHead`(21) | ✅ |
| 3 | 度量 token：`space-* / radius-* / stroke-* / icon-*` + 说明板专用 `doc-*`，gap 与圆角 100% token 化 | ✅ |
| 4 | 业务组件：`PlayerCard` 拆分、`TeamBlock`、表格三件套 | 待做（见第五节） |
| 5 | `TopBar` 外壳 + 3 变体 | 待做（见第五节） |

## 二、主题与颜色

- 主题轴 `mode = blade | dark | light`，赤刃为默认；70 个颜色变量三值齐备（表面 / 描边 / 文字 / accent / 状态 / 玻璃 / on-accent / 标签 / 队伍）。
- 说明板 `主题色板 · THEME TOKENS`（`DidRR`）= 唯一配色依据。
- 字面量颜色从 1026 次降到 677 次（剩余为装饰白、透明、壁纸渐变、色板展示）。

## 三、字号与度量

- 字号 6 档：`$fs-xs 13 / sm 14 / base 16 / md 17 / lg 18 / xl 20`，全站引用。
- 度量：`space-0…17`（1.1–26.7）、`radius-xs…14`（2.2–28.9）、`stroke-1..3`、`icon-xs…lg`。
- 说明板用独立刻度 `doc-space-* / doc-radius-*`（1.0 比例），与产品 UI 的 1.11 比例分开。
- 本轮 token 值是「当前实际值」，替换零视觉位移；将来要统一到整数刻度，改 token 值即可全站生效。

## 四、组件库（11 个）

| 组件 | 实例数 | 说明 |
| --- | --- | --- |
| `Sidebar` | 12 | 当前页高亮用实例路径覆盖（`<navRef>/ZQjDH`、`<navRef>/HdEkn`） |
| `ScrollBar` | 16 | 10 张卡的历史列表 + 6 个页面级列表视口；thumb 按 视口²/内容高 覆盖 |
| `WindowControls` | 11 | 最小化 / 最大化 / 关闭 |
| `Tag` | 33 | 卡片标签，fill 与文案逐实例覆盖 |
| `Badge` | 4 | 队伍 Head 徽标 |
| `SectionHead` | 21 | 标题 + 弹性间隔 + 右侧动作 |
| `ChampionAvatar` `NavItem` `StatCard` `PlayerCard` `MatchRow` | — | 既有组件 |

所有对局列表已统一为 `ListScroll`（内容 `clip` + `ScrollBar`）；长页保持不裁剪。

## 五、下一步

1. `TopBar`：三种结构（搜索栏 / 阶段条 / 标题+保存）→ 外壳 + 3 变体，或外壳 + 左右 slot 用 `Replace` 换内容。
2. `PlayerCard` 拆分：`PlayerHeader / StatGrid / TagStrip / HistoryList`，10 张卡改为实例（20 条历史改为数据覆盖）。
3. `TeamBlock`：蓝 / 红两队同一组件两套 props。
4. 表格三件套：`TableHead / TableRow / TableFoot`，顺带给排行榜与英雄数据的表体加滚动条（当前表体比卡片高约 100px，末行被裁、脚注不可见）。
5. 组件页整理：按 Shell / 原子 / 数据单元 / 业务 分区（现在 1400×3100 内散布）。
6. 命名治理：`V / L / S / R / I / Bar / T` 等缩写在替换时同步改语义名。

## 六、已知问题

- 排行榜 / 英雄数据：表体超出卡片约 100px，需滚动条（见上）。
- 少数 1–5px 级偏差：`对局助手 TeamsRow` 5px、个别 `Tag` 1px、`Plot` 曲线超出绘图区（刻意）。

## 七、提交记录

| commit | 内容 |
| --- | --- |
| `650e8fd` | 基线：卡片滚动列表 + TAGS 板 |
| `716abb4` | 字号 6 档变量 |
| `9c14c66` | 画布 1600 宽、列表滚动视口 |
| `76e2fef` | 定稿 1600×1000，删阵容分析/对局预测 |
| `496dbe9` | 主题收敛（只留赤刃、变量三值） |
| `45e495c` | Shell 原子组件化 + 度量 token 化 + 卡片标签实例化 |
