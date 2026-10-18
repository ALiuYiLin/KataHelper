# kata-helper — 当前设计稿变更说明

> 画布 `DESIGN/kata-helper.pen` · 21 个顶层 frame · 屏幕 1600×1000 · 只保留赤刃版面
> 组件库 **25 个** · 变量 352 个 · gap/圆角 100% token 化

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
| 7 | 10 张卡改为 `PlayerCard` 实例 + 数据覆盖（每卡 13 组 descendants） | ✅ |
| 8 | `BanStrip` 原子（禁用 + 5 格 + 中性「+2」折叠） | ✅ |
| 9 | `TeamBlock` 合成（Head + 5×`PlayerCard` + `BanStrip`，蓝/红两套 props） | ✅ |
| 10 | 表格三件套 `TableHead / TableRow / TableFoot` 组件已建，**屏内实例化未做** | 待做 |
| 11 | 组件页分区（Shell / 原子 / 数据单元 / 业务）+ 命名治理（V/L/S/R → 语义名） | 待做 |
| 12 | 战绩列表项标签说明板 `战绩列表项标签 · MATCH TAGS`（多杀 / 越塔 / 全场·队内第一 / 单值 / 展示规则 / 示例） | ✅ |
| 13 | 对局行 `MatchRow` 的 `TagsRow` 改用战绩列表项标签（五杀实心硬标签 + ★全场/队内软标签 + 越塔 + 「+2」），删除 3 个旧禁用占位 chip | ✅ |
| 14 | 对局行排版修复：名字列不再换行（按 LoL ID 16 字符）、Roster 211 → 320、L1 列宽重平衡 | ✅ |
| 15 | 标签行 hover 态：`+n` 折叠标签的浮层（`OdKLm` 第七节），含触发/延迟/翻转/内容规范 | ✅ |
| 16 | 设置页新增「游戏设置快照」卡片（保存当前 / 快照表 / 应用·详情·删除 / 自动还原点）+ 左栏改滚动容器 | ✅ |
| 17 | 快照四项后续状态设计（命名 / 应用确认 / 详情差异 / 空态）+「按键映射进快照」决策（`fAd8B`） | ✅ |

## 二、组件库（25 个）

> 实例数为**渲染数**（展开嵌套实例后可见的实例个数），不是文档里的 ref 节点数——组件写在别的组件里以后，节点数会漏计。

| 类别 | 组件 | 实例 |
| --- | --- | --- |
| Shell | `Sidebar` | 12 |
| Shell | `TopBar` / `TopBarPhase` / `TopBarTabs` / `TopBarImport` / `TopBarSave` | 8 / 1 / 1 / 1 / 1 |
| Shell | `ScrollBar` | 18 |
| Shell | `WindowControls` | 11 |
| 原子 | `Tag` / `Badge` / `SectionHead` | 33 / 4 / 21 |
| 原子 | `BanStrip` | 2（两队各一） |
| 数据单元 | `ChampionAvatar` / `StatCard` / `NavItem` | — |
| 数据单元 | `TableHead` / `TableRow` / `TableFoot` | 0（待实例化） |
| 业务 | `PlayerCard` → `PlayerHeader` / `StatGrid` / `TagStrip` / `HistoryList` | 10 / 10 / 10 / 10 / 10 |
| 业务 | `TeamBlock`（Head + 5×PlayerCard + BanStrip） | 2 |
| 业务 | `MatchRow` | 66 |

选人屏 `对局助手` 现状：2×`TeamBlock` 实例（`cTx0d` 蓝色方 / `bMmYY` 红色方），每队 5 张 `PlayerCard`，共 10 张；10 张手建卡已全部删除，该屏真实节点从约 1200 降到 33。

`Tag` 槽位 40（10 卡 × 4），其中 7 个 3 标签卡的末位 `Rt3iL` 以 `enabled:false` 占位，实际可见仍是 33 个。

## 三、主题与颜色

- 轴 `mode = blade（默认）| dark | light`，变量总数 **352**：颜色 281（主题三值 124 / 单值 157）、数值 69、字符串 2。其中标签类 `tag-*` 209 个，其余 72 个是界面基础色。
- 主题三值颜色：表面 5、描边 4、文字 4、accent 4、状态 4、玻璃 6、标签 5 组、队伍 4 组、对局行底色 2（`row-win` / `row-loss`）、标签文字色 27（标签订阅 `-fg` 反向：dark 用亮色相、light 用深色相）。
- 单值颜色 82：标签色相的 `base` / `-soft`（14% 底）/ `-line`（30% 描边）——它们本质是同一个色相加 alpha，不需要跟着主题翻转。
- 对局行底色 `row-win` / `row-loss`：实色混色（`win` / `loss` 18% 压 `bg-panel`）。原来的 `win-soft` / `loss-soft` 只有 8% alpha，整行发飘、胜负看不出来；小 chip（`KillChip` / `Tag` / `Cnt` 等）继续用它。
- 标签调色共 209 个 token，命名 `tag-<家族>-<档次><角色>`：
  - 家族（42）：对局表现 17 个 —— `multikill`（rose）/ `dive`（orange）/ `tower`（sky）/ `dmg` / `taken` / `heal` / `struct` / `shield` / `gold` / `eff` / `kills` / `kp` / `cc` / `cs` / `solo` / `csdiff` / `hook`；身份与表现 25 个 —— `squad-a…j`（10 个小队色）/ `self` / `tagged` / `met` / `privacy` / `streak-win` / `streak-loss` / `high-winrate` / `great-perf` / `hard-gank` / `easy-gank` / `gank-bait` / `solo-kills` / `flash-odd` / `ksteal` / `busywork`。
  - 档次：对局表现分 `-first`（★ 全场档，-800/-700）与 `-team`（队内档，-700/-600）；其余家族单档。
  - 角色：根（实心底）/ `-soft` / `-line` / `-fg`；`tag-multikill-on` 是实心底上的深色文字。
- 两块标签说明板（`g1RSF` / `OdKLm`）里 **61 个标签**已全部改为变量引用，`Tag` 类节点裸 hex 为 **0**。
- 依据：说明板 `主题色板 · THEME TOKENS`（`DidRR`）。
- 字面量颜色 1026 → 677 次（余量为装饰白/透明/壁纸渐变/色板展示）。

## 四、字号与度量

- 字号 6 档：`$fs-xs 13 / sm 14 / base 16 / md 17 / lg 18 / xl 20`。
- 度量：`space-0…17`、`radius-xs…14`、`stroke-1..3`、`icon-xs…lg`；说明板用独立 `doc-space-* / doc-radius-*`（1.0 比例）。
- token 值=当前实际值，替换零位移；统一到整数刻度时改 token 值即可全站生效。

### 对局行标签（`MatchRow` → `TagsRow`）

`L08CcY` 组件里的 `TagsRow`（实例路径 `wdsy6/kyIk9`）已改为真实战绩标签，一屏 42 个实例同步：

| 位置 | 内容 | 做法 |
| --- | --- | --- |
| Badge1 | MVP | 保留，文字/图标改为 `$badge-gold-fg`（原来是裸白 + 裸深褐） |
| Tag 五杀 | 五杀 | `Tag` 实例，**实心硬标签** `$tag-multikill` + `$tag-multikill-on` |
| Tag ★ 伤害 | 全场第一 | 软标签：`$tag-first-soft` 底 / `$tag-first-line` 描边 / `$tag-first-fg` 文字 |
| Tag 越塔 ×2 / 塔之子 | 越塔族 | 软标签：`$tag-dive-*` / `$tag-tower-*` |
| More | `+2` | 44 × 23 中性 chip（`$bg-panel` + `$text-muted`），对应「44px 预留宽度」 |

几何不变：高 23、圆角 `$radius-lg`、内边距 `$space-0-5 / $space-9`、字号 `$fs-xs`；整行宽 317 / 461，不挤压 L2 的 Result 与 Items。

颜色决定：多杀用**实心底**、全场/队内用**软底**。两者同为 rose/red 色系，只用色调区分不够，靠「实心 vs 软」+ priority 位置拉开层级（说明板「撞色」规则已同步成这个结论）。

### 对局行排版参数（名字换行修复）

| 项 | 原 | 现 | 说明 |
| --- | --- | --- | --- |
| `Roster` 宽 | 211.1 | **320** | 两列各 151，名字列可用 127 |
| `Nm` 文本 | `fixed-width` + `fill_container` | **`textGrowth: auto`** | 永不换行；16 字符实测约 104–120px，装得下 |
| `KdaCol` | 129 | **136** | `KDA 10.0 · 参团 45%` 实测 135 宽，原先就裁着 |
| `DmgCol` / `CsCol` | 93 / 78 | **84 / 64** | 让出宽度，`27%` / `32.4K` / `178` 均不挤 |
| `Left` | 661 | **550** | L1 子项 495 + 5×11.1 gap = 544.5，留 5.5 余量 |
| `TagsRow` | — | 349 | 3 枚标签 + 「+2」= 312，去掉第 4 枚（塔之子）；`Badge1` 是实例覆盖的「★ 最高伤害」（89 宽，比 MVP 宽 41） |

超过 127px 的情况（如 16 个全大写字母）设计上仍不换行，会向右溢出到 Div 前的间隙；客户端应按可用宽度截断并补省略号。

### 标签行 hover 态（`+n` 折叠）

说明板 `OdKLm` 第七节（`wq7lL`）用一张场景图定义了这个交互：

- **触发**：悬停标签行 200ms 后展开；无延迟会在快速划过时频繁闪。悬停单个标签（未被 `+n` 遮挡的部分）不弹浮层，只显示它自己的数值说明。
- **位置**：浮层避开指针侧，箭头指向 `+n`；行贴底时向上翻。
- **内容**：只有被折叠的标签 chip（按 priority 降序横排），**无标题、无说明、无脚注**；数值说明放在单个标签自己的 tooltip 里。
- **视觉**：`$bg-elevated` + `$border` 1.1 内描边 + 外阴影 `0 / 10 / 28 / #0000006B`；箭头用 `path`（三角 14×12）同色填充。
- **被悬停的 `+n` 自身**：描边换成 `$accent-blade` 1.6，底用 `$bg-elevated`，作为「这个可展开」的提示。
- 浮层里的标签用对应家族的 `-soft` / `-line` / `-fg`，与行内标签同色，不做降级。

| 板 | 内容 | 尺寸 |
| --- | --- | --- |
| `g1RSF` 标签系统 · TAGS | 玩家卡 / 队伍头 17 个标签 | 1622 宽 |
| `OdKLm` 战绩列表项标签 · MATCH TAGS | 对局行 30 个标签（已列部分，见第六节缺口）：多杀 4 · 越塔 2 · 全场/队内第一 21 · 单值 3；含排序 / 溢出 / hover 规则与对局行示例 | 1622×2107 |

新板沿用 `g1RSF` 的视觉语言：`$bg-app` 底板 · `$bg-panel` 分区 · 软标签（`base+24` 底 / `base+4D` 描边 / 提亮文字）· 行底边 1.1 描边。

两板头部互相交叉引用：箭头图标 + 淡文字 + `$accent-blade` 板名（`g1RSF` → MATCH TAGS，`OdKLm` → TAGS），防止「标签」在「跨对局」与「单局表现」两个维度间混用。

## 五、嵌套实例的数据覆盖（后续复用照此做）

两层以上嵌套实例有硬约束，踩过一次要注意：

- `Get(实例/cardId/xNord)` 读不到（报 can't find node），`Update(实例/cardId, {descendants})` 报 `Node not found for override path`。
- 唯一可行路径：在**外层实例**的 `descendants` 里用斜杠键 `[cardId + "/xNord"]` 写入，例如 `TeamBlock` 实例覆盖 5 张卡的 13 组数据：

```js
const desc = {"n3xLS":{fill:"$loss"}, "kn8tz":{content:"红色方"}, [vTextId]:{content:"56%"}, "g72hq":{content:"3.07"}};
newCardIds.forEach((cid,i)=>{
  base.forEach(([k,p])=>desc[cid+"/"+k]={content:red[i][p]});        // fn31m 等级 / xNord 名字#TAG / hAYN4+Mcsey 段位 / z7QC0g+GYLxM+FHx2T+ZRZpv 统计
  desc[cid+"/CxPgo"]={fill:{type:"image",url:"…"+av+".png",mode:"cover"}};
  tagKeys.forEach((k,j)=>desc[cid+"/"+k]={content:tags[j]});          // PUNIt/jUpgI/Jhe3V/Rt3iL + "/mnlIV"
  if(tags.length<4)desc[cid+"/Rt3iL"]={enabled:false};
});
Replace(teamFrameId,{type:"ref",ref:"rbtO7",width:"fill_container",descendants:desc});
```

- 历史行按 A 方案：10 张卡共用 `PlayerCard` 组件内的 20 行默认序列（Q/S/K 三列循环），靠 `clip + ScrollBar` 只露前约 5 行，不做逐卡覆盖。
- 校验方式：`Get(实例id, n=>n.type==="text"?n.content:undefined, {depth:10, resolveInstances:true})` 读展开后的文案，比逐条 Get 路径可靠。

## 六、功能设计 · 游戏设置快照

场景：主播 / 打手经常换号开播，新号的游戏内设置（分辨率、画质、音量、HUD 缩放、鼠标缩放、飘字、聊天、物品商店、按键…）全回默认，每次都要重配。快照把当前账号的游戏设置存到本机，换号后一键恢复。

位置：`YTpuS` 设置页左栏第三张卡（`Appearance` 之后、`General` 之前，`SfPT2`）。

| 区域 | 内容 |
| --- | --- |
| Head | `sliders-horizontal` 图标 + 「游戏设置快照」`$fs-lg` bold + 副标题「把当前账号的游戏内设置存成本地快照，换号后一键恢复」 + 右侧主按钮「保存当前」（`$accent-blade` + 保存图标） |
| 表头 | 名称 / 来源账号 190 / 时间 130 / 大小 80，`$fs-xs` `$text-muted`，底边 1.1 描边 |
| 快照行 | 第一行：名称（`$fs-sm` semibold）+ 可选「自动」标记 + 账号（`$font-body`）+ 时间 + 大小；第二行右对齐 [应用] [详情] [删除] |
| 「自动」标记 | `$accent-blade-soft` + `$accent-blade-strong`，只给应用前自动生成的还原点 |
| 按钮 | 应用 = 主按钮 `$accent-blade`；详情 / 删除 = `$bg-elevated` + `$border`，删除文字 `$loss` |
| Foot | `info` 图标 +「快照只存本机、不上传。包含视频 / 按键映射 / HUD / 音频 / 聊天 五组设置；应用会覆盖当前账号的游戏内设置，并自动生成一条「应用前」还原点，可随时回滚。」 |

示例数据：`直播用 · 高画质` / 夏福涛#32170 / 10-17 21:21 / 60 KB；`还原点 · 应用前`（自动）/ 犀利哥#56399 / 10-17 21:25 / 67 KB。

**页面结构变更**：左栏变成滚动容器 `LeftScroll`（clip）+ 内部 `LeftColumn`（fit_content）+ 覆盖式 `ScrollBar`（absolute x951，thumb 687）；右栏保持不动。卡片总高 476 + 279 + 382 + 2×12 = 1161 > 视口 893，必须滚。

### 后续设计（`fAd8B` 设置 · 快照流程设计）

| 状态 | 面板 | 要点 |
| --- | --- | --- |
| 1 · 保存命名 | Panel 1 | 名称输入（默认「直播用 · 高画质」）+ 来源账号 / 项数 + 4 个包含范围：**按键映射默认勾选**、视频与画面、HUD 与音频、聊天与社交（默认不勾）→ [取消] [保存快照] |
| 2 · 应用确认 | Panel 2 | 警示条「将覆盖 犀利哥#56399 当前的游戏内设置」+ 三行摘要（视频 / 按键映射 / HUD·音频）+ 自动还原点提示 → [取消] [应用]（应用后立即生效，无需重启客户端） |
| 3 · 快照详情 | Panel 3 | 当前 vs 快照两列对比，**只高亮有差异的项**（accent 小圆点）；分组：视频 / 按键映射 / HUD / 音频 / 聊天 |
| 4 · 空态 | Panel 4 | 环形图标 +「还没有快照」+ 一句话价值 + [保存当前] [了解快照存哪] + 「只存本机，不上传、不同步」 |

**产品决策：按键映射进快照（默认勾选）**。真实场景是同一台电脑换号开播，键位 / 快捷施法 / 鼠标灵敏度必须与主播本人的肌肉记忆一致，新号的默认键位反而是干扰；所以保存弹窗默认勾选、列表与详情里优先展示。只有跳设备恢复（换电脑）才需提示：分辨率变化会让画质类项不适用，键位仍可沿用。

卡片 Foot 文案同步改为「包含视频 / 按键映射 / HUD / 音频 / 聊天 五组设置」。

**剩余（第三轮）**：跨设备 / 多机同步是否支持；快照重命名；容量上限与清理策略；导入导出（分享给队友 / 备份）。

## 七、已知问题

- 排行榜 / 英雄数据表体已可滚动，脚注可见。
- 残留 1–5px 偏差：`对局助手 TeamsRow` 底部 4.5px、个别 `Tag` 1px、`Plot` 曲线刻意超出绘图区。
- `TeamBlock` 子树溢出为 0；曾出现的 `BanStrip` 1px 裁切（「+2」右缘）已通过把 gap 从 `$space-2` 收到 `$space-1-5` 修掉。
- 硬约束：嵌套实例内部节点不可用路径读写（见第五节），`TeamBlock` 的 props 只能走外层 descendants 斜杠键。
- 组件页 `pyCjm` 里 `TeamBlock`（1312×410, y4700）与 `BanStrip`（192×23, y4600）尚无分区图注，`pyCjm` 高度已由 4871 加到 5250。

### 战绩列表项标签的规格缺口

- 规格写「13 组 × 2 = 26」，但表里只列了 11 组（补兵只有全场档）= **21 个**；单值类写「5 个」只列了 3 个。合计实际 30 个，与宣称的 37 差 7 个，待补：2 组全场/队内指标 + 2 个单值标签。
- 撞色：多杀统一 `rose`，与「伤害」的 `red-800 / red-700` 色相过近，同屏靠 ★ 前缀与 priority 位置区分；必要时把多杀改成实心底（硬标签）。
- 「单杀 ×N」是前端自算（`kills − 多杀`），**Akari 里不存在 soloKills**：文档与代码都需注明，避免被当成后端字段。
- 说明板 `Header` 右侧 `Chip` 仍有 1px 类裁切标记（描边外沿），肉眼不可见。
- **拼错的 token 会静默丢弃整条属性**：快照面板里的四个按钮用了不存在的 `$space-2-5`，结果 `padding` 整条变成 `undefined`——按钮回到「文字宽度 + 零内边距」（应用/删除 只有 27px 宽），hover 浮层的左右内边距也一起波折。已修为 `[$space-1, $space-4]` / `[$space-2, $space-3]`。
  全属性 token 校验（`fill / stroke / gap / padding / cornerRadius / strokeWidth / width / height / fontSize / fontFamily / icon …`）：当前 **0 个悬空引用**。校验只看 `fill/stroke` 不够，`padding` / `gap` 这类数值属性同样会中招。
- **token 债已全清**：对局表现标签 17 家族（73b38e3）+ 身份表现标签 25 家族（本次）已全部 token 化；全文档无悬空 `$` 引用，`Tag` 节点裸 hex 为 0。旧名 `tag-first*` 已改名为 `tag-dmg-first*`。
- 卡片标签的**槽位色仍是占位**：`TagStrip` 四格固定用 `$highlight-lime` / `$tag-tagged` / `$tag-tower` / `$bg-panel`，实例只覆盖文案。真实产品应该按标签类型取色（小队 → `tag-squad-a…j`、连胜 → `tag-streak-win` …），需要逐卡给 4 个 Tag 实例加 `fill` 覆盖才能做对。
- 旧的实例级字面量（如 `★ 最高伤害` 的 `#E05568` / `#FFFFFF`）还在，属历史遗留；不做全局替换，因为主题色板 `DidRR` 需要展示原始 hex。

## 八、提交记录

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
| — | `BanStrip` + `TeamBlock` 组件；选人屏 10 张手建卡 → 10 个 `PlayerCard` 实例（2×`TeamBlock`，蓝/红两套 props） |
| — | 说明板 `战绩列表项标签 · MATCH TAGS`：对局行标签四组 + 展示规则 + 示例 |
| — | 两板头部交叉引用；`MatchRow` 的 `TagsRow` 改用战绩标签（五杀硬标签 + 软标签 + 「+2」） |
| — | 对局行底色改实色 `row-win` / `row-loss`（42 个实例），补 `tag-*` 21 个黑色单值 token（变量 141 → 164） |
| — | 清完标签色 token 债：新搏 96 个指标色（10 组×2 档 + 补兵 + 单值 3 组），`-fg` 改为主题三值；变量 164 → 252，说明板 24 个标签换变量 |
| — | 收完身份/表现色盘：25 家族 × 4 角色 = 100 个 token，两块说明板 61 个标签全部变量化；变量 252 → 352，`Tag` 节点裸 hex 归 0 |
| — | 对局行排版：名字列改 `auto` 不换行、Roster 211→320、KdaCol/DmgCol/CsCol 重平衡、TagsRow 去掉溢出的第 4 枚 |
| — | `OdKLm` 新增第七节 hover 态：`+n` 折叠浮层（触发器/翻转/内容/阴影/箭头） |
| — | hover 浮层简化为纯标签列表（去标题/说明/脚注）；设置页新增「游戏设置快照」卡片与左栏滚动 |
| — | `fAd8B` 快照流程设计：保存命名 / 应用确认 / 详情差异 / 空态 四状态 + 按键映射进快照决策 |
| — | 应用确认弹窗改「应用」并说明无需重启；修复四个按钮丢失的 `padding`（`$space-2-5` 不存在）+ hover 浮层内边距 |
