# 提交规则

## 1. 提交前必过

```bash
npm run typecheck   # node + web，必须 0 错误
npm run lint        # 必须 0 error（warning 允许，移植代码可以多）
npm run build       # typecheck + 打包
```

改界面额外：

```bash
node scripts/dev/design-parity.mjs --all    # ❌ 必须为 0
```

**没跑过就不要提交**，也不要在消息里写“应该没问题”。

## 2. 提交粒度

- **一个主题一次提交**：修 bug / 加功能 / 重构 / 搬家不要混在一起
- 大重构拆成“只落地不接线 → 接线 → 清理”多步，每步都可独立回滚
  （Akari 接口层移植就是这么做的：`feat(sgp): 移植…` → `feat(sgp): 第 2 步…` → `refactor(lcu): 清理…`）
- 修问题的提交要能单独 revert，不带无关格式化

## 3. 消息结构（固定四段）

```
<type>(<scope>): <一句话结论>

## 问题 / 背景
为什么改：现象 + 证据（真实 API 返回、DOM 坐标、日志）

## 改了什么
按文件或按行为列，关键代码可贴 3~5 行

## 验证
必须是可复述的数字，例如：
  首行耗时 8800ms → 824 / 967 / 1027ms
  伤害占比 12/12 · 首行 10 人名单 · 分路 中单/辅助
  LCU 单次请求 1520ms → 7ms

## 遗留 / 已知近似
没做的、做不到的、已知偏差（例：SGP 不给总场次，用 LCU 的 gameCount 近似）
```

type 用：`feat` / `fix` / `refactor` / `perf` / `docs` / `chore` / `revert`。
scope 用目录名：`record` / `events` / `timeline` / `sgp` / `lcu` / `ui` / `types`。

## 4. 禁止

1. **不加 AI 署名**（不要 `Co-authored-by: ...` / “Generated with ...”）
2. **实现侧不提交 `DESIGN/`**：

   ```bash
   git add -A -- src/ scripts/ docs/ .agents/ AGENTS.md
   ```

   `DESIGN/` 由设计侧在用户回复「提交」后单独提交（规则见 `design-loop.md`）

3. **不提交一次性脚本**：`scripts/dev/_*.mjs` 用完即删
4. **不提交本地配置/日志**：`out/`、`.eslintcache`、`*.log`
5. **不用 `git add -A .`**（会带进 DESIGN 与临时文件）

## 5. 验证数字从哪来

| 场景 | 取数方式 |
| --- | --- |
| 页面性能 | Playwright 轮询 `document.querySelectorAll('.row-wrap').length > 0`，记毫秒 |
| 数据正确性 | 页面内 `window.api.*` / 动态 `import()` 直接打接口，贴 JSON 关键字段 |
| 样式/几何 | `getBoundingClientRect()`，同时看 `width` 与 `top/left` |
| 设计一致性 | `design-parity.mjs` 的 `✅/❌` 计数 |

## 6. 已知需要说明的近似

- SGP 不返回「总场次」→ 用 LCU 的 `gameCount`（可能偏小）
- 训练模式无法服务端排除 → 客户端超量拉取再筛（或按用户要求不过滤）
- 事件流反推金币不可靠（`ITEM_DESTROYED` 语义含混）→ 曲线上限用帧里的 `totalGold`
