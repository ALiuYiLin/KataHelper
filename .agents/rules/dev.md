# 开发流程规则

## 1. 先拿证据，再改代码

顺序永远是：**真实 API 返回 → DOM/探针 → 代码**。不要凭猜测改。

```js
// 页面里直接打接口（Playwright evaluate 或 console）
const info = await window.api.gameInfo()
const r = await window.api.lcuGet('/lol-summoner/v1/current-summoner')
await window.api.sgpMatchList(puuid, 0, 20, { appPort, remotingAuthToken })
const mod = await import('/src/business/record/recordSource.ts')  // 直接调业务函数
```

## 2. 页面空白 / “未连接” / 502 的排查顺序

1. **进程还在吗**：`Get-Process -Name electron`、`Invoke-WebRequest http://127.0.0.1:5178/health`
2. **bridge 通道数**：`{"ok":true,"channels":N}` 明显变少 = 主进程残了
3. **API 原始返回**：`window.api.*` 的 `status` / `error`
4. **最后**才怀疑代码

> 本会话真实误判：页面 502 以为是回归，实际是 dev 进程早已退出。

## 3. 脚本化改文件必须断言

无论 PowerShell 还是 Node 脚本，替换后**必须验证命中**：

```js
if (t === before) throw new Error('未命中: ' + anchor)
```

否则会静默 no-op（路由加了却没生效）或误删大段（`design-parity.mjs` 被删过 300 行，两次）。
删行/插行要用**行号 + 内容双重校验**，并按内容定位起止（不要靠“第一个 `}`”）。

## 4. 临时脚本

- 放 `scripts/dev/`，**文件名以 `_` 开头**（`_probe-xxx.mjs`）
- 跑完立刻 `Remove-Item`，不留在仓库
- 需要长期保留的验证逻辑，写进 `scripts/dev/{probe,design-parity,inspect}.mjs`

## 5. 浏览器与调试

- **不启动、不关闭用户的浏览器**；需要时用 `scripts/dev/browser.mjs`（按端口 9334 找 PID）
- Web 渲染优先用 `playwright-core`（`scripts/dev/pw.mjs`），CDP 只用于真实 Electron 窗口
- 应用内探针：`window.__KATA_DEBUG__.probe('overview')` / `.info()` / `.recentEvents(10)`

## 6. 依赖

新增依赖必须能回答三个问题：**为什么需要 / 体积多大 / 能否用现有能力替代**。

- `ws`：LCU 事件订阅（后来确认可用轮询，仍保留给真实窗口）
- `playwright-core`：替代手写 CDP 脚本，复用浏览器
- 移植代码用的 `axios` 已是既有依赖，不新增

## 7. 请求与超时

- 所有网络请求必须有超时；本地接口默认 ≤ 15s，SGP ≤ 15s
- 可失败处必须降级（列表/详情缺失时给空态 + 原因），不要抛到 UI
- 并发要有闸门：SGP `MAX_CONCURRENT = 3`；LCU 详情并发 8

## 8. 改完自检清单

- [ ] `typecheck` / `lint` / `build` 全绿
- [ ] 界面改动跑过对差器，❌ 为 0
- [ ] 数据改动贴过真实返回
- [ ] 临时脚本已删除、`DESIGN/` 未进暂存
- [ ] 提交信息含验证数字与遗留说明
