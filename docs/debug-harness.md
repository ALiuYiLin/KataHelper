# 调试系统（debug harness）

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

### LCU 镜像是「轮询 + 差分」，不是真事件流

LeagueAkari 用 `ws` 包订阅 LCU 的 `OnJsonApiEvent`。我们**没有** `ws`：
Node 22 内置的 `WebSocket` 不支持自定义请求头，而 LCU 的 WS 端点要 Basic 认证
（实测连接直接失败，`on: false`）。

所以这里是每 2s 拉三个 URI（`gameflow-phase` / `current-summoner` / `champ-select session`），
值变了推 `{ uri, eventType: 'Initial' | 'Update', data }`。

- 能回答「某个状态何时变」
- **会漏**掉小于轮询间隔的瞬时变化，也不是客户端原始事件流
- 要真事件流：加 `ws` 依赖，在 `src/main/ipc/debug.ts` 里换成 WS 订阅即可（接口不变）

## 7. 调试页

dev 下访问 `/debug`（生产构建里这条路由不存在）：

- 运行时：版本 / Electron·Node·Chrome / LCU 端口来源 / 悬浮窗状态 / userData
- 窗口控制：打开、隐藏、置顶、DevTools
- 日志级别开关
- LCU 状态镜像：开关 + 实时事件列表
- 探针：逐个运行并看 JSON
- 设计对差：命令速查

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
