# Tailwind v4 + shadcn-vue（原语层）

> 一句话：**shadcn 的原语（Button/Dialog/Select…）住在 `components/shadcn/`，视觉由设计 token 决定**。
> 这里不是「换成 shadcn 默认皮肤」，而是把 `.pen` 的 token 反向灌进 Tailwind 主题，
> 让原语和现有 `components/ui/` 长得一模一样。

## 1. 文件地图

| 文件                                   | 作用                                                                                                  |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `src/renderer/src/styles/tailwind.css` | 地基：层顺序、只引 theme+utilities（**不引 preflight**）、`@theme inline` token 桥、`dark` 变体重定义 |
| `src/renderer/src/styles/tokens.css`   | 6 套主题的**唯一**颜色真源（不动它）                                                                  |
| `src/renderer/src/styles/base.css`     | 元素 reset，已收进 `@layer base`                                                                      |
| `components.json`                      | shadcn CLI 配置（别名指向 `@renderer/*`，`ui` → `components/shadcn`）                                 |
| `src/renderer/src/lib/utils.ts`        | `cn()`（clsx + tailwind-merge），工具类合并唯一入口                                                   |
| `src/renderer/src/components/shadcn/`  | 原语层（CLI 生成 + 按设计稿改尺寸）                                                                   |
| `scripts/dev/shadcn.mjs`               | CLI 包装器（清代理、修正 `cn` 导入、跑 prettier）                                                     |
| `scripts/dev/visual-guard.mjs`         | 视觉守卫（DOM 快照 + 像素差），「看起来没变」的机器判据                                               |

## 2. 三条硬规则

1. **不要引 Preflight**。它会重置 `h1..h6` 字号、`border-width`、`button` 背景，和 `base.css` 打架。
   `tailwind.css` 只 `@import 'tailwindcss/theme.css'` + `utilities.css`，别改成 `@import 'tailwindcss'`。
2. **层顺序 `theme → base → components → utilities`**。现有 SFC 的 `<style scoped>` 是**无层** CSS，
   无层永远赢过任何层。所以迁移组件的顺序是：**先删掉它那段 scoped 样式，再加工具类**；
   反过来做，工具类会静默失效（不报错，只是没生效）。
3. **不写 `dark:`**。6 套主题（dark / light / blade / ember / gold）靠 `[data-theme]` + token 自动切换。
   `dark:` 已被重定义到「深色系主题」，但生成组件里的 `dark:` 类仍然要删掉——留着就是两套真相。

## 3. token 桥（`@theme inline`）

shadcn 的语义色 ← 本仓库变量，**全部是活引用**，所以换主题自动跟随：

| 工具类                                   | 取的本仓库变量                       | 备注                                           |
| ---------------------------------------- | ------------------------------------ | ---------------------------------------------- |
| `bg-background` / `text-foreground`      | `--bg-app` / `--text-primary`        |                                                |
| `bg-card` `bg-panel`                     | `--bg-panel`                         | 不透明面板                                     |
| `bg-glass` `bg-glass-2`                  | `--glass` / `--glass-2`              | 赤刃/红刃/暗金才是半透明                       |
| `bg-primary` / `text-primary-foreground` | `--accent` / `#fff`                  | 主按钮                                         |
| `bg-accent`（**hover 面**，不是主色）    | `--bg-hover`                         | 命名容易混                                     |
| `bg-muted` / `text-muted-foreground`     | `--bg-elevated` / `--text-secondary` |                                                |
| `border-border` / `border-border-strong` | `--border` / `--border-strong`       |                                                |
| `rounded-sm/md/lg/xl`                    | `--r-sm/md/lg/xl`（8/10/14/18）      | 覆盖了 Tailwind 默认圆角                       |
| `text-xs`                                | 13px                                 | 对齐 `.pen` 的 `fs-xs`                         |
| `text-md`                                | 17px                                 | Tailwind 默认刻度里没有这一档                  |
| `font-cjk`                               | `--font-cn`                          | 注意**不能**叫 `--font-cn`（自引用会整条失效） |

实测（blade 主题）：`bg-primary` = `rgb(255,59,47)`、`border-border` = `rgb(33,42,56)`、
`bg-card` = `rgb(20,26,37)`、`rounded-lg` = `14px`、`text-md` = `17px`。

**不要覆盖 Tailwind 的 `--spacing-N`**：shadcn 原语内部靠 `h-9 / p-4 / size-4` 定位，
把 `--spacing-3` 改成设计稿的 8.9px 会让 `h-9` 变成 7.8px、整套原语塌掉。
设计间距用 `gap-2`（=8px，与现状一致）或 `gap-[8.9px]`；`design-parity` 容差 1px，8 vs 8.9 已算一致。

## 4. 加一个原语

```bash
node scripts/dev/shadcn.mjs add dialog          # 别直接跑 npx shadcn-vue
```

生成后**必须**做三件事，否则就是埋雷：

1. 删 `dark:` 类（理由见硬规则 3）；
2. 尺寸/圆角/颜色按 `.pen` 规格改成本仓库的值（原语默认 `h-9 / text-sm` 不一定对）；
3. 跑 `node scripts/dev/visual-guard.mjs check`，确认用到的页面像素差为 0。

CLI 的三个坑（包装器已经处理，绕过包装器会再踩一遍）：

- 本机 `http_proxy=127.0.0.1:7897` 会让 CLI 的 fetch 失败（同一 URL 用 `node -e fetch` 是 200）；
- `new-york-v4` 注册表的模板写的是 `import { cn } from 'cn'`，还会顺手 `pnpm add cn`；
- 生成物是双引号 + LF，和仓库风格不符（不跑 prettier 会一直有告警）。

## 5. 改界面后的验证

```bash
node scripts/dev/visual-guard.mjs capture   # 改之前存基线（默认 %TEMP%/kata-visual）
node scripts/dev/visual-guard.mjs check     # 改之后比，0 差异才算过
node scripts/dev/design-parity.mjs --all    # 设计稿对差，❌ 必须 0
```

视觉守卫分两层，**门禁只看前两层里的「样式」那刀**：

- **DOM 快照**：`#app` 下所有可见元素的 rect + display/gap/padding/圆角/颜色/字号/阴影，
  容差 0.5px；另外会扫 `<body>` 下 `#app` 之外的子节点（前缀 `@n`）—— 弹窗走 Teleport，
  不扫就整层漏掉。目前 **9 个采集用例 × 5 主题 = 45 张**（8 个页面 + 1 个「设置页打开保存弹窗」）。
- **样式像素**：先把文字/图片/canvas 抹掉（`color: transparent` + `visibility: hidden`）再截图比对。
  为什么这么绕：页面上的真实数据（大区名、段位、好友在线数、LP 曲线）每次抓都不一样，
  实测同一页面两次抓取有 0.002%~0.17% 的像素差，直接比会把数据噪声当成样式回归。
- 正常截图也会比一遍，但**只报告不拦截**（那点差异就是数据在变）。

> 用 `KATA_MOCK=1` 起 dev 更稳（回放 `fixtures/`），LCU 掉线时页面会切到「未连接」态，
> 结构直接变（142 vs 434 元素），门禁会误报。
>
> **mock / 实时两种模式的基线不能混用**：对局列表、段位、好友数这些一变，元素数量就变。
> 数据稳的用例（设置页 + 4 个快照弹窗，数据来自本机快照文件）在两种模式下都能用；
> 数据重的页面（record / match / rank / champions / automation）必须和基线同模式，
> 也就是要么都 mock，要么当场重采一次基线：
>
> ```bash
> node scripts/dev/visual-guard.mjs capture --routes=settings,settings-dialog  # 只采数据稳的用例
> node scripts/dev/visual-guard.mjs check   --routes=settings,settings-dialog  # 只比这些
> ```

## 6. 千万别动的类名

对差器与探针（`scripts/dev/*.mjs` + `src/renderer/src/debug/probes.ts`）靠这些 BEM 类名定位，
重写样式时**可以删掉它们的 CSS，但必须保留 DOM 上的 class**：

`.row-wrap` `.mrow` `.mrow__col--kda` `.mrow__strong` `.detail` `.detail__bar` `.segmented__item`
`.segmented__icon` `.team` `.team__*` `.player` `.avatar` `.obj` `.dmg__seg` `.dmg__bar` `.item`
`.ev` `.ev__time` `.ev__rail` `.ev__dot` `.ev__chip` `.ev__name` `.skill__sq` `.skill__key`
`.picker__me` `.picker__current` `.group` `.row__label` `.side__row` `.chart` `.toolbar` `.rail`

## 7. 把一段 BEM CSS 改成工具类时的九个坑（都实测过）

1. **行高**。现有 CSS 几乎不写 `line-height`，全靠 `body` 的 1.4 继承；Tailwind 的
   `text-xs/sm/base` 默认是 1.333 / 1.43 / 1.5 —— 直接换会每处矮 0.5~1px。
   所以 `@theme inline` 里把 `--text-*--line-height` 全部钉成 **1.4**，别在组件里零散写 `leading-*`。
2. **条件配色必须走 `cn()`**。把 `text-subtle` 和 `text-foreground` 同时挂在元素上（Vue 的
   `:class="{ active: 'text-foreground' }"`）时，谁赢取决于 **CSS 生成顺序**，不是 class 属性顺序
   —— 实测选中项拿到的是 `text-subtle`（灰的）。用 `cn(base, active ? '…' : '…')` 二选一。
3. **残留的组件 CSS 要进 `@layer components`**。无层 CSS 会压死所有工具类。
   `AppIcon` 的 `.app-icon--missing { opacity: .4 }` 就把分段器的 `opacity-85` 压掉了（0.85 → 0.4）；
   包进 `@layer components` 后工具类才赢。
4. **`has-[>svg]:px-*` 这类变体不会被 `px-*` 覆盖**。shadcn Button 对「含图标」的按钮单独写了
   `has-[>svg]:px-3`，它的选择器更具体；要改内边距就得写同样带 `has-[>svg]:` 的那一条
   （实测：只写 `px-[10px]` 时 padding 变成 `8px 12px`）。
5. **弹窗别用 `fixed + translate(-50%,-50%)` 居中**。被 transform 过的子树会独立栅格化，
   1px 边框与文字抗锯齿的落点会变 —— 实测「弹窗内所有边框都差 1 像素」（0.65%）。
   保持旧结构：遮罩 `fixed inset-0 flex items-center justify-center`，卡片是它的**子节点、走正常流**。
   shadcn 默认的 DialogContent 是「遮罩与卡片平级 + translate 居中」，这个仓库刻意改成父子结构。
6. **reka Dialog 打开即 focus 第一个可聚焦元素**。本应用输入框 `:focus` 会把边框变 `--accent`，
   于是弹窗一开输入框就是蓝框（实测 0.65% 像素差）。`@open-auto-focus="(e) => e.preventDefault()"`。
   顺便：`DialogTitle` 默认渲染 `<h2>`，旧实现是 `<h3>`，要显式 `as="h3"` 才能保住 DOM 结构。
7. **`[&_.xxx--active]:…` 这种任意变体不会生成**（变量带 `--` 的 BEM 修饰符）。给共享组件
   （`Segmented`）的 `--active` 项改配色时，`[&_.segmented__item--active]:bg-[var(--blade)]`
   在产物 CSS 里**一条都没有** —— 候选里的 `--` 被当成 CSS 变量语法丢掉了。实测对局详情的
   Tab 条整条回到默认灰底（5 主题全挂）。这类「改子组件里某个 BEM 状态」的规则只能落到
   `styles/base.css` 的工具类层，用后代选择器写（`.detail__bar .segmented__item--active`，
   权重 (0,2,0) 足够压住单个工具类）。
8. **`border-radius: 999px` 不等于 `rounded-full`**。`rounded-full` 在 v4 里是
   `calc(infinity)`，门禁的 `normRadius()` 只把 `%` 和 `>=1000px` 归一化成 `full`，
   `999px` 不归一化 —— 实测出装选人胶囊 10 个元素全报 `999px → 3.35e+07px`。
   原 CSS 写多少就写多少：`rounded-[999px]`。
9. **孤儿组件测不到**。`views/match/GoldCurve.vue` 全仓库没有任何 import，`match-timeline`
   用例跑的是「没渲染」，绿色不能当证据。重写这类组件要靠同屏 A/B（临时把新旧两版并排挂上、
   按相对原点比几何 + 计算样式），验完把临时代码删掉。改任何组件前先 `grep` 一下有没有人用。

### 视觉门禁的判定口径

- **硬失败**：rect（位置/尺寸，容差 0.5px）+ 颜色 / 字号 / 字重 / 行高 / 字距 / 圆角 / 边框宽色 /
  阴影 / 透明度 / backdrop-filter。
- **软信息**（只打印，不拦截）：class 名（重写必然改）、`display` / flex 方向 / 对齐 / gap /
  padding / margin / transform —— 这些是「布局手法」，效果一定会体现在子元素的 rect 上。
- **值归一化**（比对时做，老基线不用重采）：`box-shadow` 全透明段 = `none`；
  `border-radius: 50%` 与 `rounded-full` 都算 `full`。
