---
name: kata-debug
description: 用 Playwright + 应用内探针 + 设计对差器读取 kata-helper 的真实渲染结果、核对设计稿一致性、排查 LCU/SGP 链路。改任何界面、验证页面效果、定位「显示不对」时用。
---

# kata-helper 调试系统

**统一用 Playwright 驱动页面**（`scripts/dev/pw.mjs`）：它自己起浏览器、自己关，
不需要记 PID，也不会碰到使用者正在用的窗口。CDP 只作为备选（`--cdp`）。

先读 [docs/debug-harness.md](../../docs/debug-harness.md)，这里只写「怎么做」。

## 核心规则

1. **默认 Playwright，不启动也不关闭使用者的浏览器**
   - 读页面 / 截图 / 打接口 → `import { withBrowser } from './scripts/dev/pw.mjs'`
   - 需要连已经开着的浏览器时才 `--cdp`（9333/9334），或用 `scripts/dev/cdp.mjs`
   - **严禁** `Get-Process -Name chrome | Stop-Process`（会把用户窗口一起关掉，真发生过）
2. **不写一次性脚本**：临时脚本放 `scripts/dev/_xxx.mjs`，用完立刻删；
   长期要用的逻辑进 `probe.mjs` / `design-parity.mjs` / `pw.mjs`
3. **先对差，后改代码**：看到 ❌ 先怀疑规格表节点指错，再看是不是真缺陷
4. **`❓` 不是通过**：设计稿里找不到该节点 → 补规格表或显式 `skip + note`
5. **证据要可复述**：贴探针 JSON 关键字段 / 几何坐标 / 截图路径，不要只说「看起来对了」
6. **量几何要同时看 `width` 与 `top/left`**：宽度有值 ≠ 看得见
   （真实事故：三段色条上下堆叠被裁，宽度全都有值）

## 启动

```bash
npm run dev     # electron-vite dev -w（Playwright 直接连 http://localhost:5173）
```

调试页：`http://localhost:5173/#/debug`（dev only）—— LCU 端口、探针、状态镜像。

## 读页面（Playwright）

```js
import { withBrowser, openMatchDetail, selectTab, probe } from './scripts/dev/pw.mjs'

await withBrowser(async (page) => {
  await page.goto('http://localhost:5173/record', { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('.row-wrap', { timeout: 30000 })

  console.log(await probe(page, 'overview'))            // 应用内探针
  await openMatchDetail(page)                            // 展开一局（幂等）
  await selectTab(page, '事件')                          // 切 tab
  console.log(await page.evaluate('__KATA_DEBUG__.probe("events")'))
  await page.locator('.detail .dmgpop').screenshot()     // Buffer，可写文件
})
```

`withBrowser(fn)` 的第二个参数是上下文（`ctx.errors` 里是页面错误）。

## 读页面（CLI）

```bash
node scripts/dev/probe.mjs --list                        # 有哪些探针
node scripts/dev/probe.mjs overview --open-match         # 展开一局再跑
node scripts/dev/probe.mjs details --open-match --tab=详尽
node scripts/dev/probe.mjs --all
node scripts/dev/probe.mjs overview --cdp                # 连已开的浏览器（可选）
```

## 对差

```bash
node scripts/dev/design-parity.mjs --all                 # 目标 ❌ 0
node scripts/dev/design-parity.mjs overview --open-match
node scripts/dev/design-parity.mjs builds --open-match --tab=构建 --json
node scripts/dev/design-parity.mjs overview --update     # 只在规格确实变了时用
node scripts/dev/design-parity.mjs --all --cdp           # 连已开的浏览器
```

判定：`✅ 一致 / ⚠️ 接近 / ❌ 不一致 / ➖ 实测缺值 / ❓ 缺设计节点 / ⏭️ 不可比`

## 加一个探针项（标准动作）

1. `src/renderer/src/debug/probes.ts`：对应探针加字段（几何 `api.rect`，颜色 `api.style`）
2. `scripts/dev/design-parity.mjs` 的 `SPECS` 加一行：

   ```js
   { path: 'xxx.height', node: '设计节点名', parent: '祖先名', prop: 'height', tol: 1 }
   ```

   颜色用 `color: true`；不可比用 `skip: true, note: '原因'`
3. 跑一次：节点指错会显示 `❓`，值不符显示 `❌`

## 链路排查（在 Playwright 里 evaluate）

```js
window.__KATA_DEBUG__.info()          // 版本 / LCU 端口与来源 / overlay / 镜像
window.__KATA_DEBUG__.dump()          // userData、logs 目录
window.__KATA_DEBUG__.lcuMirror(true) // 状态镜像（轮询 2s + 差分）
window.__KATA_DEBUG__.recentEvents(10)
window.__KATA_DEBUG__.windowAction('show' | 'hide' | 'pin' | 'devtools')
window.__KATA_DEBUG__.logLevel('verbose')
```

直连数据（比 UI 更早定位问题）：

```js
const info = await window.api.gameInfo()
await window.api.lcuSummoner()
await window.api.lcuMatchesCurrent()
await window.api.sgpMatchList(puuid, 0, 20, { appPort: info.credentials.appPort, remotingAuthToken: info.credentials.remotingAuthToken })
```

## 页面异常时的顺序

1. 进程还在吗（`Get-Process -Name electron`、`http://127.0.0.1:5178/health`）
2. bridge 通道数是否骤减（主进程残了）
3. `window.api.*` 的 `status` / `error`
4. 最后才查代码

> 真实误判：页面 502 以为是回归，实际是 dev 进程早退出。

## 收尾

- 还原开过的镜像 / verbose 日志 / 悬浮窗状态
- 删掉 `scripts/dev/_*.mjs`
- `DESIGN/` 不进提交
- 提交信息写清「量到什么」（数字 / 坐标 / 截图），而不是「改了样式」
