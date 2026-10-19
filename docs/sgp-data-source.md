# SGP 数据源速查

SGP（Service Gateway Proxy）是客户端→官方的私有 HTTP，需要 **entitlement token**（从 LCU 的
`/entitlements/v1/tokens` 取）。本项目用它补齐 LCU 拿不到的东西（技能加点、出装、伤害明细、
每分钟帧、权威分路）。

> 细节与逐端点实测见 `docs/archive/sgp-data-source.md`。

## 1. 三条铁律

1. **token 只在主进程**：渲染层不接触（`window.api.sgp*` 走 IPC）
2. **必须节流**：并发 ≤3，`429/5xx` 退避重试；连续批量拉会 503
3. **401 必须强制刷 token 重试一次**：端点类路径尤其容易漏（`withSgpRetry`）

## 2. 常用端点

| 用途 | 路径 | 备注 |
| --- | --- | --- |
| 玩家战绩列表 | `/match-history-query/v1/products/lol/player/{puuid}/SUMMARY` | **一局自带 10 人 stats**，列表首选 |
| 单局摘要 | `/match-history-query/v1/products/lol/{subId}_{gameId}/SUMMARY` | 含 `teamPosition` |
| 单局详情 | `/match-history-query/v1/products/lol/{subId}_{gameId}/DETAILS` | `frames[].events` 1178 条量级 |
| 分路 | 同上 SUMMARY 的 `participants[].teamPosition` | LCU 的 lane 不可信 |

`{subId}` 由 `main/utils/sgp/servers.ts` 的 `subIdOf()` 替换；`x-kata-*` 头是我们自己的路由约定。

## 3. 能拿到 / 拿不到

| 数据 | 结论 |
| --- | --- |
| 技能加点、出装顺序、撤销购买 | ✅ DETAILS 的 `ITEM_*` / `SKILL_LEVEL_UP` 事件 |
| 伤害明细（每个来源） | ✅ `victimDamageDealt/Received`，但**装备不给 id**（见 `damage-sources.md`） |
| 每分钟帧 | ✅ 与 LCU 同频（60s），含 LCU 没有的字段 |
| 总分路 / 位置 | ✅ `teamPosition` / `individualPosition` |
| 总场次 | ❌ 不返回（用 LCU `gameCount` 近似） |
| 老对局 / 跨区 | ⚠️ 可能 503 或缺失 → 必须保留 LCU 兜底 |
| 反推金币 | ❌ 不可靠（`ITEM_DESTROYED` 语义含混，误差 −27%~+10%） |

## 4. 客户端约定（`main/utils/sgp/client.ts`）

- 请求拦截器：按 `x-kata-token-type` 选 token、按 `x-kata-sgp-server-id` 选区服、
  替换 `{subId}`、设 baseURL（entitlements → `matchHistory` 主机，其余 → `common`）
- `withSgpRetry(options, run)`：401 → `forceToken: true` 重建客户端重试一次
- `sgpRequest()`：并发闸门 3 + 429/5xx 退避，契约 `{ status, data, error }`（永不抛）
- 端点类来自 `src/shared/sgp/helper`（移植自 League Akari，MIT）

## 5. 降级顺序

```
SGP 可用（有凭据 + 不在 30s 熔断窗口）→ SGP
失败 / 为空 → markSgpFailure() → LCU
UI 层：给出原因（如「SGP 没有这一局的详情（HTTP 503）」），不要空白
```
