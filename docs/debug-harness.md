# 调试系统（debug harness）

> **当前默认驱动方式是 Playwright**（`scripts/dev/pw.mjs`）：它自己起浏览器、自己关，
> 不需要记 PID，也不会碰到使用者正在用的窗口。
> `scripts/dev/cdp.mjs` / `--cdp` 只在「要连已经开着的浏览器（9333/9334）」时使用。
> `probe.mjs`、`design-parity.mjs` 均已支持 `--cdp` 开关，默认走 Playwright。


> 目标：**读取真实渲染结果**这件事要可复用、可重复、可核对，而不是每次现写一个脚本。
> 参照 LeagueAkari 的调试面（dev 固定 CDP 端口 + 应用内 debug globals + 调试页 + skill）。

## 1. 它解决什么问题

改界面前后要回答三个问题：

1. **页面现在长什么样**（几何 / 颜色 / 文案）—— 靠探针 `window.__KATA_DEBUG__`
2. **和设计稿差在哪** —— 靠 `scripts/dev/design-parity.mjs` 自动对差
3. **链路上发生了什么** —— 靠主进程 `debug:*` IPC（LCU 状态镜像、运行时信息、窗口控制）

这三件事以前散落在 `%TEMP%\verify-*.mjs` 里：几十份互相复制的 CDP 连接代码，
不进版本库，换个 agent 就要重造一遍；而且**人工抄设计值必然漏**
（实测：概览 21 项颜色/几何，第一遍漏了 5 项）。

## 2. 三层结构

```
scripts/dev/cdp.mjs           零依赖 CDP 客户端（fetch + 内置 WebSocket）
scripts/dev/probe.mjs         跑探针的 CLI
scripts/dev/design-parity.mjs .pen 帧规格 ↔ 探针实测 的逐项对差
        ↓ 调用
window.__KATA_DEBUG__         应用内调试面（仅 dev）：探针注册表 + 主进程入口
        ↓ IPC
debug:* （main/ipc/debug.ts） 运行时信息 / 转储 / 日志级别 / LCU 镜像 / 窗口控制
        ↓ 界面
/debug                        调试页（仅 dev 路由）
```

## 3. 连接层

```bash
npm run dev -- --remoteDebuggingPort 9333     # 固定端口，脚本默认连这个
```

```js
import { withPage } from './scripts/dev/cdp.mjs'

await withPage('localhost:5173', async (page) => {
  console.log(await page.evaluate('1 + 1'))
  const png = await page.screenshot()            // Buffer
})
```

可用 API：`listTargets` / `findTarget` / `connect`（`send` `evaluate` `screenshot` `events` `on`）/
`withPage` / `waitFor`。需要 `--remoteDebuggingPort`，否则 `/json/list` 连不上。

## 4. 探针（应用内调试面）

dev 下每个渲染窗口都有 `window.__KATA_DEBUG__`：

| 方法 | 作用 |
| --- | --- |
| `.windowType` | `main` / `overlay` |
| `.route` | 当前路由（小窗返回 `overlay`） |
| `.list()` | 已注册探针名 |
| `.probe(name)` | 跑一个探针，返回 JSON |
| `.probeAll()` | 全跑（单个抛错变成 `{ error }`） |
| `.rect(sel)` / `.style(sel, props)` | 几何 / 计算样式便捷读取 |
| `.when(sel)` | 等元素出现 |
| `.info()` / `.dump()` | 主进程运行时信息 / 状态转储 |
| `.logLevel(level)` | 日志级别读写 |
| `.lcuMirror(on)` / `.recentEvents(n)` | LCU 状态镜像开关 / 最近事件 |
| `.windowAction(action, value)` | 悬浮窗 show/hide/pin、DevTools |

现有探针：`overview` `events` `builds` `timeline` `details` `record`
（定义在 `src/renderer/src/debug/probes.ts`，返回值按「设计稿关心的项」组织）。

**新增设计项时，先加探针字段**——这是对差报告覆盖面的唯一来源。

```bash
node scripts/dev/probe.mjs --list
node scripts/dev/probe.mjs overview --open-match
node scripts/dev/probe.mjs details --open-match --tab=详尽
```

## 5. 设计对差

```bash
node scripts/dev/design-parity.mjs overview --open-match
node scripts/dev/design-parity.mjs --all --open-match
node scripts/dev/design-parity.mjs overview --json
node scripts/dev/design-parity.mjs overview --update    # 存基线到 scripts/dev/baselines/
```

输出：

```
状态 项                         设计         实测                   差
✅    playerRow.height           51.1         51                     0.1
❌    goldValue.color            #e8a93c      #e9eef7
⏭️    teamResult.background-color                          （不可比，见 note）
```

- `✅` 差 ≤ 容差；`⚠️` 在 2 倍容差内；`❌` 超差；`➖` 实测缺值
- `❓` **设计稿里找不到该节点** —— 说明规格表要补，**不是通过**
- `⏭️` 不可比（如胜负 pill 的底色随队伍色变化，探针只取第一支队伍）

规格表在 `scripts/dev/design-parity.mjs` 的 `SPECS`：

```js
{ path: 'teamBar.width', node: 'Bar', parent: 'TeamHead', prop: 'width', tol: 1 }
```

- `parent`：同一帧里同名节点很多（`Bar` 有 TeamHead 的竖条、DmgCell 的血条），必须限定祖先
- `pick`：同名兄弟里取第几个（`V` 有伤害值 / 补刀值 / 经济值）
- `skip` + `note`：确实不可比时显式标掉，而不是让它一直红着

> 实践教训：规格表自己也会指错节点。第一次跑出 5 项 ❌，其中 3 项是我把节点名指错了，
> 只有 2 项是真实缺陷（经济值没染金色）。所以**看到 ❌ 先确认规格表，再改代码**。

## 6. 主进程调试 IPC

| 频道 | 作用 |
| --- | --- |
| `debug:info` | 应用版本、Electron/Node/Chrome、平台、LCU 端口与凭据来源、overlay 状态、日志级别、镜像状态 |
| `debug:dump` | userData / logs 目录、LCU 状态、镜像监听列表 |
| `debug:log-level` | `normal` / `verbose` |
| `debug:lcu-events` | 开关 LCU **状态镜像** |
| `debug:lcu-events:recent` | 最近 N 条（环形缓冲 200） |
| `debug:window` | 悬浮窗 show / hide / pin、开关 DevTools |

### LCU 事件镜像：真事件流 + 轮询兜底

主路径是**真事件流**：用 `ws` 连 `wss://127.0.0.1:{port}`，带 Basic 认证，
发 `[5, "OnJsonApiEvent"]` 订阅 —— 与 LeagueAkari 一致，事件里 `mode: 'websocket'`。

为什么需要 `ws` 依赖：Node 内置 `WebSocket` 不支持自定义请求头，LCU 的 WS 要
`Authorization: Basic …`，内置实现发不出去（实测订阅失败）。另外 `ws` 的可选加速依赖
`bufferutil` / `utf-8-validate` 会被 bundler 静态解析，所以 `electron.vite.config.ts`
里把这三个包标成 `external`（否则主进程启动直接报 `Could not resolve "bufferutil"`）。

兜底：WS 连不上（客户端没开 / 认证失败）时降级为每 2s 轮询三个 URI + 差分，
事件里 `mode: 'polling'`。**两种模式在事件对象上可区分**，不会让人误以为漏事件是正常的。

已验证：订阅成功（`mode: websocket`，`on: true`）。
未验证：事件流本身 —— 客户端空闲时 45s 内没有收到任何事件，
需要在客户端做状态变更（进选人/开对局）才能确认推送链路。

## 7. 调试页

dev 下访问 `/debug`（生产构建里这条路由不存在）：

- 运行时：版本 / Electron·Node·Chrome / LCU 端口来源 / 悬浮窗状态 / userData
- 窗口控制：打开、隐藏、置顶、DevTools
- 日志级别开关
- LCU 状态镜像：开关 + 实时事件列表
- 探针：逐个运行并看 JSON
- 设计对差：命令速查

## 7.5 用 Chrome DevTools 调试真实窗口

```bash
```

把打印出来的 `https://chrome-devtools-frontend.appspot.com/serve_rev/…` 地址粘进 Chrome
地址栏，就是**完整 DevTools**（Elements / Network / Sources / Performance），
调试的是真实窗口，数据、`window.api`、IPC 都在。

反向的一点要记住：**直接在 Chrome 打开 `http://localhost:5173` 是没有数据的** ——
那是纯浏览器环境，没有 preload 暴露的 `window.api`，页面会停在未连接状态。
想在普通浏览器标签页里看到真实数据，需要做一层「渲染进程 → 主进程」的 IPC 桥（当前未做）。

### 浏览器由使用者启动，代理不要碰

**不要**由代理启动或关闭浏览器：

- 要浏览器时，让使用者自己开：Chrome 打开 `http://localhost:5173`
- 需要 CDP 时请使用者加 `--remote-debugging-port=9334`，代理只负责连
- **严禁** `Get-Process -Name chrome | Stop-Process` —— 那会关掉使用者**所有** Chrome 窗口
  （本仓库真发生过一次）。确需清理自己起的实例，只能用
  `node scripts/dev/browser.mjs stop`（按记录的 PID 精确结束进程树）

### 普通浏览器 + IPC 桥（dev）

`http://localhost:5173` 默认是没有数据的（无 preload → 没有 `window.api`）。
dev 下现在会**自动**接一层桥：

```
浏览器页面（Chrome / Edge）
  → window.api（fetch shim，src/renderer/src/debug/browserBridge.ts）
  → 同源路径 /__bridge/*（Vite dev server 代理，electron.vite.config.ts）
  → http://127.0.0.1:5178（主进程 src/main/devBridge.ts）
  → 已注册的 ipcMain handler（白名单，未知 channel 直接 403）
```

为什么不直连 5278 端口：Chrome 把「http 页面 → 127.0.0.1:5178」当成跨站点 / 本地网络访问
拦掉（`TypeError: Failed to fetch`，没有 CORS 细节），所以走 Vite 同源代理。

安全约束：仅 `!app.isPackaged`；只监听 127.0.0.1；只放行 localhost/127.0.0.1:5173、:4173；
只允许调用已注册的 channel；无鉴权（本机进程可调，开发期接受）。

实测（headless Chrome 打开 `localhost:5173/record`）：

```
hasApi object · appVersion 1.0.0 · lcu.port 58267 · configDir …\Game\Config
probe('record') → rows 21, route /record
页面文案：已连接客户端 LCU · 端口 58267 夏福涛 Lv. 645 … 近 21 场 7 胜 14 负
```

## 7.6 Vue DevTools（组件树 / Pinia / 路由）

`vite-plugin-vue-devtools` 挂在 renderer 插件里（`electron.vite.config.ts`），**仅 dev 生效**
（插件自带 `apply: 'serve'`；已核对 `pnpm run build` 的 `out/renderer/index.html` 里没有它的脚本）。

- `pnpm run dev` 后页面底部中间有 Vue 悬浮按钮，点一下展开面板；也可以按 `Alt+Shift+D`，
  或直接开 `http://localhost:5173/__devtools__/`
- 面板里是组件树 / 组件 props / Pinia state / 路由（`$route`），查「数据没到界面」比
  `console.log` 快；组件检查器还支持 `Alt+点击` 在 VS Code 里打开对应组件
- **主窗口和悬浮小窗共用 `index.html`，两边都会注入面板**；小窗里再点一次按钮（或热键）收起
- 页面 CSP（`script-src 'self'`）挡不住它：overlay 脚本同源，DevTools 界面本身跑在
  `/__devtools__/` 的 iframe（独立文档，不吃页面 CSP）

> 配置层坑：插件返回的是**插件数组**（inspect + 组件检查器 + 主插件），但类型签名写的是单个
> `PluginOption`。`electron.vite.config.ts` 里用 `asPluginArray()` 摊平后再展开 —— 直接塞进
> `plugins` 会被 electron-vite 的 `mergeConfig` 当嵌套数组丢掉（和 tailwindcss 同一个坑）。

## 8. 典型工作流

改一个界面：

1. `npm run dev -- --remoteDebuggingPort 9333`
2. `node scripts/dev/design-parity.mjs overview --open-match` → 拿到基线差异
3. 改代码 → `npm run typecheck && npm run lint && npm run build`
4. 重新跑对差，直到 `❌ 0`（`⏭️` 项要能说出为什么）
5. `node scripts/dev/probe.mjs <name>` 贴 JSON 作为证据，截图可选
6. commit（**不要提交 DESIGN/**）

排查链路：

1. `/debug` 看 LCU 端口与连接状态
2. 开镜像，操作客户端，看事件流是否推进
3. 查不到就开 `verbose` 日志级别

## 9. 已知边界

- 探针是 **DOM 驱动**的：只覆盖「已经渲染出来的东西」，虚拟列表未挂载的行量不到
- 对差只比「设计稿写死的值」：动态内容（人数、文本）不在范围
- 截图对比没做像素级 diff（当前靠 sha256 相等 + 关键几何/颜色对差）
- `--update` 基线是整份探针快照，不做字段级合并
