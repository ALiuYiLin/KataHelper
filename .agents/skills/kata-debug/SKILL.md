---
name: kata-debug
description: 用 kata-helper 的调试系统（CDP 客户端 + 应用内探针 + 设计对差器 + 调试页）读取真实渲染结果、核对设计稿一致性、排查 LCU/主进程链路。改任何界面或验证页面效果时优先用它，不要另写一次性 CDP 脚本。
---

# kata-helper 调试系统

先读 [docs/debug-harness.md](../../docs/debug-harness.md)。这里只写「怎么做」。

## 核心规则

1. **不要启动浏览器，也不要关浏览器**。需要浏览器时让使用者自己开（Chrome 打开
   `http://localhost:5173`，带 `--remote-debugging-port=9334`），我们只负责连 CDP。
   **严禁** `Get-Process -Name chrome | Stop-Process` 这类按进程名杀的操作 ——
   那会把使用者正在用的窗口一起关掉（真发生过）。
   万一需要清理自己起的实例，只能用 `node scripts/dev/browser.mjs stop`（按记录的 PID 精确结束）。
2. **不写一次性 CDP 脚本**。要读页面就用 `scripts/dev/cdp.mjs` + 探针，
   要核对设计就用 `scripts/dev/design-parity.mjs`。`%TEMP%` 里的脚本不算产物。
3. **先对差，后改代码**。看到 ❌ 先怀疑规格表指错节点，再看是不是真缺陷。
4. **`❓` 不是通过**：它表示设计稿里找不到该节点，必须补规格表或明确 `skip` + `note`。
5. **证据要可复述**：贴探针 JSON 的关键字段或对差表，不要只说「看起来对了」。
6. **改脚本先 `node --check`**：用脚本按函数名找起止行做替换时，找不到收尾行会误删大段代码
   （真发生过一次删掉 300 行）。

## 启动

```bash
npm run dev -- --remoteDebuggingPort 9333     # 默认端口 9333
```

调试页：`http://localhost:5173/#/debug`（dev only）—— 看 LCU 端口、跑探针、开镜像。

## 读页面

```bash
node scripts/dev/probe.mjs --list
node scripts/dev/probe.mjs overview --open-match          # 概览（自动展开一局）
node scripts/dev/probe.mjs details --open-match --tab=详尽
node scripts/dev/probe.mjs --all
```

或从代码里：

```js
import { withPage } from './scripts/dev/cdp.mjs'
await withPage('localhost:5173', async (page) => {
  console.log(await page.evaluate("__KATA_DEBUG__.probe('overview')"))
  const png = await page.screenshot()   // Buffer，可写文件
})
```

在页面 console 里也能直接 `__KATA_DEBUG__.probe('overview')`。

## 对差

```bash
node scripts/dev/design-parity.mjs overview --open-match
node scripts/dev/design-parity.mjs --all --open-match
node scripts/dev/design-parity.mjs builds --open-match --tab=构建 --json
node scripts/dev/design-parity.mjs overview --update      # 更新基线
```

判定：`✅` 一致 / `⚠️` 接近 / `❌` 不一致 / `➖` 实测缺值 / `❓` 缺设计节点 / `⏭️` 不可比。

## 加一个新项（标准动作）

1. `src/renderer/src/debug/probes.ts` 对应探针里加字段（几何用 `api.rect`，颜色用 `api.style`）
2. `scripts/dev/design-parity.mjs` 的 `SPECS` 里加一行：
   ```js
   { path: 'xxx.height', node: '设计节点名', parent: '祖先名', prop: 'height', tol: 1 }
   ```
   颜色用 `color: true`；不可比用 `skip: true, note: '原因'`
3. 跑一次确认：节点找错会显示 `❓`，值不符会显示 `❌`

## 链路排查

```js
__KATA_DEBUG__.info()          // 版本 / LCU 端口与来源 / overlay / 镜像状态
__KATA_DEBUG__.dump()          // userData、logs 目录
__KATA_DEBUG__.lcuMirror(true) // 开状态镜像（轮询 2s + 差分，不是原始事件流）
__KATA_DEBUG__.recentEvents(10)
__KATA_DEBUG__.windowAction('show' | 'hide' | 'pin' | 'devtools')
__KATA_DEBUG__.logLevel('verbose')
```

LCU 镜像是**轮询**：能看「状态何时变」，但会漏 <2s 的瞬时变化（原因见
`src/main/ipc/debug.ts` 顶部注释）。别把它当成客户端事件流的等价物。

## 收尾

- 开过的镜像 / verbose 日志 / 悬浮窗状态要还原
- `DESIGN/` 不进提交
- 提交信息里写清「量到什么」，而不是「改了样式」
