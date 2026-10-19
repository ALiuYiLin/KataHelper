# AGENTS.md

给 AI 协作者的项目说明与硬性约束。**改任何东西之前先读这一页**，细节见 `.agents/rules/`。

## 这是什么

`kata-helper`：Electron + Vue 3 + Pinia 的英雄联盟对局助手。
通过 **LCU**（客户端本地 REST）与 **SGP**（官方私有 HTTP，需 entitlement token）拉数据，
用 `playwright-core` + 自研探针做真实渲染验证。

## 命令

```bash
npm run dev                    # 开发（electron-vite dev -w）
npm run typecheck              # node + web 两套 tsc，必须 0 错误
npm run lint                   # eslint，必须 0 error（warning 允许）
npm run build                  # typecheck + 打包，交付前必过

# 验证（不是可选项）
node scripts/dev/design-parity.mjs --all      # 设计稿对差，目标 ✅ 全绿
node scripts/dev/probe.mjs overview --open-match   # 读真实渲染结果
node scripts/dev/pw.mjs                       # Playwright 连接（默认）
```

> **包管理器固定 npm。** `node_modules` 是 npm 布局，`pnpm install` 会把它重排成 `.pnpm`
> 硬链布局——已经真实踩过：`pnpm dev` 触发自带 install、失败退出时把 `vite`/`electron`/`vue`
> 顶层包删了，之后 `npm run dev` 也起不来。
> `preinstall` 现在有守卫（`scripts/build/check-package-manager.mjs`），用 pnpm/yarn 会直接
> 报错退出；真要切 pnpm，按那个脚本里写的四步来（先删 lock 与 node_modules，再
> `KATA_ALLOW_PNPM=1`）。

## 目录地图

| 路径 | 职责 |
| --- | --- |
| `src/main/` | 主进程：LCU/SGP 客户端、IPC、窗口、凭据发现（**token 只存在这里**） |
| `src/main/utils/lcu/` | `client.ts`（自签证书 axios）· `credentials.ts`（发现+10s TTL 缓存）· 各端点封装 |
| `src/main/utils/sgp/` | `client.ts`（拦截器：token 类型/子区/401 重试）· `request.ts`（并发闸门）· 端点封装 |
| `src/preload/` | `window.api` 契约（新增通道要同步 `index.ts` + `index.d.ts`） |
| `src/renderer/src/views/` | 页面：`record`（战绩）、`match`（详情 5 个 tab）、`game`（对局助手） |
| `src/renderer/src/business/` | 业务逻辑（`record/recordSource.ts` 数据源选择等） |
| `src/renderer/src/components/ui/` | 设计稿组件（`MatchRow`、`StatusCard`、`AppIcon`…） |
| `src/shared/lcu` · `src/shared/sgp` | 从 League Akari 移植的**类型 + 端点类**，唯一类型来源 |
| `src/renderer/src/debug/` | 应用内探针 `window.__KATA_DEBUG__` |
| `DESIGN/` | 设计稿 `kata-helper.pen`、`todo.md` 台账、资源。**由设计侧在用户回复「提交」后单独提交** |
| `docs/` | 知识库（速查版），写代码前先查 |

## 红线（做了就是错）

1. **`DESIGN/` 由设计侧单独提交**：实现侧只 `git add -A -- src/ scripts/ docs/ .agents/ AGENTS.md`；
   设计侧改完 `.pen` 要写 `DESIGN/todo.md`、提示用户「请保存」，用户回复「提交」后只 add `DESIGN/`
   （闭环规则见 `.agents/rules/design-loop.md`）
2. **不按进程名杀浏览器/客户端**：浏览器只会 `node scripts/dev/browser.mjs stop`（按端口找 PID）
3. **token 不下发渲染层**：SGP/LCU 凭据只在主进程使用
4. **不手拼 LCU 路径**：渲染层统一 `lcuGet` / `window.api.lcu*`，走 `main/utils/lcu/client.ts`
5. **不写一次性 CDP 脚本**：用 `scripts/dev/cdp.mjs` / `probe.mjs` / `pw.mjs`
6. **临时脚本用 `_` 前缀，用完当场删**
7. **提交信息不加 AI 署名**，必须有可复述的验证数字

## 任务路由

| 任务 | 先读 | 技能 |
| --- | --- | --- |
| 改界面 / 对齐设计稿 | `.agents/rules/ui.md` | `kata-ui` |
| 按 `DESIGN/todo.md` 做 UI 变更并销项 | `.agents/rules/design-loop.md` | `kata-todo` |
| 改了设计稿（`.pen`）要写台账 + 提交 | `.agents/rules/design-loop.md` | `kata-design` |
| 查数据对不对 / 该用哪个数据源 | `.agents/rules/arch.md` | `kata-data` |
| 查渲染结果、页面空白 | `.agents/rules/dev.md` | `kata-debug` |
| 提交前 | `.agents/rules/commit.md` | — |
| 队列/模式显示 | `docs/game-mode-reference.md` · `src/renderer/src/common/gameModes.ts` | — |
| 伤害来源分类 | `docs/damage-sources.md` | — |
| 图片资源 | `docs/image-resources.md` | — |
| LCU / SGP 数据源 | `docs/lcu-data-source.md` · `docs/sgp-data-source.md` | `kata-data` |
| 设计稿对差 | `docs/design-parity.md` | `kata-ui` |
| 调试系统 | `docs/debug-harness.md` | `kata-debug` |

## 交付门槛

- `npm run typecheck` 0 错误、`npm run lint` 0 error、`npm run build` 通过
- **改界面**额外跑对差器，❌ 必须回到 0
- **改数据链路**必须贴出真实 API 返回或页面探针 JSON 的关键字段

## 已知坑 Top 12（都真踩过）

1. `discoverLcuCredentials()` 不加缓存 → 每个 LCU 请求 1.5~3s（加 10s TTL 后 7ms）
2. 替换函数实现时漏掉派生字段（`LcuResponse.ok`）→ 调用点静默失效，不报类型错
3. 渲染层 `fetch` DDragon 会被 CSP 挡 → 图片版本号走 store 或主进程请求
4. SGP 端点类路径没有 401 重试 → token 一过期永远 401，静默回退 LCU
5. CSS：`display:block` 的三段色条会上下堆叠被裁 → 必须 `display:flex`
6. 只量宽度不量 `top/left` 会误判“显示正确”
7. LCU 列表接口只回**我自己**一个 participant；SGP 列表一局自带 10 人
8. 事件流不能反推金币（`ITEM_DESTROYED` 语义含混，误差 −27%~+10%）
9. 训练模式 = `queueId 3140` / `gameMode PRACTICETOOL`，SGP 不能按 tag 排除
10. 页面“未连接/502”先查进程是否还活着，再查代码
11. 脚本做字符串替换必须断言命中，否则 no-op 或误删大段（两端都发生过）
12. `v-if` 卸载图表容器会让 ECharts 绑定到脱离的 DOM，容器要常驻
