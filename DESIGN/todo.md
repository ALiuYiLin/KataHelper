# kata-helper — 当前设计稿变更说明

> 画布：`DESIGN/kata-helper.pen`
> 顶层 frame：**21 个**（6 赤刃屏 + 5 展开页 + 1 长页 + 3 小窗 + 3 设计说明板 + 1 战绩列表板 + 1 组件页）
> 屏尺寸：**1600×1000**（16:10）· 组件/说明板按内容自适应

---

## 一、本轮：系统化重构 · 步骤 1（主题收敛）✅

### 1.1 删除主题 fork 屏（14 屏 + 1 草稿）

| 类型 | 删除内容 | 原因 |
| --- | --- | --- |
| 深色屏 | 战绩查询 · 个人主页 / 对局助手 / 英雄数据 / 排行榜 / 自动化 / 设置 | 与赤刃版式完全一致（节点数 264/264、411/411），只是配色不同 |
| 浅色屏 | 同上 6 屏 | 同上 |
| Skin fork | 战绩查询 · 红刃壁纸、战绩查询 · 暗金 | 同一版式的 ember / gold 皮肤 |
| 草稿 | `Frame 800×600` | 历史遗留 |

结果：顶层 frame **35 → 21**，只保留一套赤刃版面。

### 1.2 主题轴重建：`mode = blade | dark | light`

原来只有 `dark | light` 两轴，且赤刃靠散落的 `accent-blade*` 字面量。现在统一成一个轴三套值，赤刃为默认：

```json
"accent": [
  { "value": "#FF3B2F", "theme": { "mode": "blade" } },
  { "value": "#4C8DFF", "theme": { "mode": "dark"  } },
  { "value": "#2E6FE0", "theme": { "mode": "light" } }
]
```

变量总数 **69 → 78**，其中 70 个颜色变量全部三值齐备，分组：

| 分组 | 变量 | blade / dark / light |
| --- | --- | --- |
| 表面 | `bg-app` `bg-sidebar` `bg-panel` `bg-elevated` `bg-hover` | 深/深/浅 |
| 描边 | `border` `border-strong` `border-glass` `border-glass-soft` | 深/深/浅 |
| 文字 | `text-primary` `text-secondary` `text-muted` `on-accent` | 深/深/浅（`on-accent` 在 light 下反白） |
| 强调 | `accent` `accent-soft` `accent-strong` `gold` | 赤红 / 蓝 / 蓝 |
| 状态 | `win` `win-soft` `loss` `loss-soft` | 同深色 / 同深色 / 浅色版 |
| 玻璃 | `glass-1` `glass-2` `glass-3` `glass-opaque` `panel-glass` `panel-glass-2` | 新增 4 档 |
| 其它 | `chip-dark` `highlight-lime` `slot` `showcase-*` `watermark` | — |
| 标签/队伍 | `badge-blue/green/red/purple/gold-*`、`party-1..4-*` | 5 组 + 4 组 |
| 字号 | `fs-xs 13` `fs-sm 14` `fs-base 16` `fs-md 17` `fs-lg 18` `fs-xl 20` | 与主题无关 |

### 1.3 写死颜色收敛

- 把 **7900+ 个节点**的颜色从字面量替换为变量引用：
  `#E05568→$loss`、`#35C08A→$win`、`#4C8DFF→$accent`、`#0B0E14*→$glass-*`、`#0A0D13→$on-accent / $chip-dark`、`#A3E635→$highlight-lime`、`#E8A93C→$gold-blade` 等。
- 字面量使用：**1026 → 677 次**（统计含说明板展示色块）。
- 剩余字面量主要是装饰性白色/透明（`#FFFFFF` 237、`#00000000` 41）、壁纸渐变、以及色板板里用于展示 HEX 的色块。

### 1.4 新增说明板 `主题色板 · THEME TOKENS`（`DidRR`）

26 个核心变量的三列对照：变量名 / blade 色块 + HEX / dark / light。以后切肤或交给开发时，这张板就是唯一依据。

### 1.5 画布重排

8 行：6 赤刃屏 → 5 展开页 → 长页 → 小窗 + 状态板 → 3 块说明板 → 战绩列表板 / 组件页；列间距 160、行间距 180。

---

## 二、字号系统（上一轮，保留）

6 档数字变量，全站 6600+ 文本节点引用 `$fs-*`；最小 13px；行高 1.45 / 1.3；半像素字号已清除。

## 三、对局助手 · 玩家卡（10 张：蓝方 5 + 红方 5）

- 卡片 244×321：头部（54）/ 四格数据（40）/ 标签行（22）/ 对局列表视口。
- 已删英雄池行；第 4 格统计为**场均单杀**。
- 对局列表 = `clip` + 3px 滚动条（`$bg-panel` 槽 + `$text-muted` thumb，按视口/内容比例），内置 20 条记录。
- 页面结构：对局状态条 + 蓝色方 + 红色方；原「阵容分析 / 对局预测」两卡已删除。

## 四、标签系统 · TAGS（说明板 `g1RSF`）

17 个标签（身份 5 / 表现 8 / 队伍级 4）：软标签（色相 14% 底 + 30% 描边 + 提亮文字）用于卡片内，硬标签（实色 + `$on-accent` 文字）只用于队伍 Head；一行最多 4 个，其余折叠 `+n`。

## 五、战绩查询 · 对局列表

5 个页面使用 `ListScroll` 视口（`clip` + 3px 滚动条）；「对局展开」系列整页滚动（LeftColumn `clip` + ScrollTrack）。

## 六、说明板一览

| 板 | id | 内容 |
| --- | --- | --- |
| 标签系统 · TAGS | `g1RSF` | 17 个标签样张 + id + 判定条件 + 色相 |
| 排版尺度 · TYPE SCALE | `o71Kh` | 6 档刻度、映射、规则、旧/新对照 |
| 主题色板 · THEME TOKENS | `DidRR` | 26 个颜色变量的 blade / dark / light 三值 |
| 状态设计 · 加载/空/错误/未连接 | `D6h8C` | 四态 |
| 战绩列表 · 状态与采集模式 | `zRdg0` | 列表状态与采集口径 |

## 七、重构路线（4 步）

| 步 | 内容 | 状态 |
| --- | --- | --- |
| 1 | 主题收敛：删 14 屏 + 语义色板 + 三值变量 | ✅ 完成 |
| 2 | Shell + 原子组件：`AppShell`（Sidebar/TopBar）、`SectionHead`、`Tag`、`Badge`、`Button`、`ScrollArea`；把 `PlayerCard` 拆成 `PlayerHeader / StatGrid / TagStrip / HistoryList` | 待做 |
| 3 | Token 化：间距 4/6/8/12/16/24、圆角 4/6/8/12/16、描边 1/1.5/2、图标 12/14/16/18（当前 gap 20 种、padding 70 种、圆角 25 种，多为 1.11 缩放残值） | 待做 |
| 4 | 业务组件：`TeamBlock`、`HistoryList`、`MatchRow` 密度变体、`BanStrip`、`CompositionBar` | 待做 |

## 八、已知问题

1. **排行榜 / 英雄数据**：表格内容比卡片高约 100px，最后一行切一半、分页脚注被裁 → 建议表格行区加 `clip` + 滚动条（和列表同一套）。
2. 大量重复命名（`V`×2617、`L`×453、`S`×439、`R`×387…）在步骤 2/3 里一并改成语义名，否则组件化与后续交接都难读。

## 九、提交记录

| commit | 内容 |
| --- | --- |
| `650e8fd` | 基线：卡片滚动列表 + 标签系统 TAGS 板 |
| `716abb4` | 字号收敛为 6 档变量（1440 版） |
| `9c14c66` | 画布改 1600 宽、列表改滚动视口 |
| `572b586` / `2bc9c55` | 变更说明文档 |
| `76e2fef` | 画布定稿 1600×1000，删除阵容分析/对局预测 |
| 本次 | 只保留赤刃版面；颜色变量三值（blade/dark/light）+ 主题色板 |
