# 架构与数据源规则

## 1. 进程边界

```
renderer ──(window.api / IPC)──▶ main ──▶ LCU(https://127.0.0.1:port) / SGP(https://*.sgp)
```

- **token 只在主进程**：LCU 的 remoting token、SGP 的 entitlement token 都不下发渲染层
- IPC 返回统一 `{ status, data, error? }`；`status: 0` 表示请求本身失败
- 新增通道要**同时**改三处：`main/ipc/*.ts`、`preload/index.ts`、`preload/index.d.ts`

## 2. 数据源选择：SGP 优先，LCU 兜底

`src/renderer/src/business/record/recordSource.ts`

```
有凭据 + 不在熔断窗口(30s) → SGP（一次请求拿整页，每局自带 10 人 stats）
失败 / 为空 → markSgpFailure() → LCU 兜底
```

**为什么 SGP 优先**：LCU 列表接口只回「我自己」一个 participant，算伤害占比/参团/标签/10 人名单
必须逐局再查详情（实测 1.4s/局）；SGP 的 `match-history-by-puuid` 一局自带 10 人。

**LCU 什么时候必须保留**：SGP 缺老对局、跨区、限流（503）；本地接口只要登录就能用。

## 3. 客户端约定

### LCU（`packages/lcu/src/main/client.ts`）

- 自签证书 `https.Agent({ rejectUnauthorized: false })` + Basic `riot:<token>`
- **凭据发现必须缓存**：`discoverLcuCredentials()` 10s TTL（失败不缓存）
  不加缓存每个请求 1.5~3s；加了之后 7~22ms
- 端点优先用移植端点类（`packages/lcu/src/types/helper`），没有的用 `lcu.get`/`lcu.write`
- 渲染层只认 `window.lcu.*`（`import { lcu } from '@10coding/kata-lcu/renderer'`），
  **拿不到 token / 端口**

### SGP（`main/utils/sgp/client.ts`）

- 请求拦截器统一处理：`x-kata-token-type` 选 token、`x-kata-sgp-server-id` 选区服、替换 `{subId}`
- **401 必须强制刷 token 重试一次**（`withSgpRetry`）；端点类路径尤其容易漏
- 并发闸门 `MAX_CONCURRENT = 3`，`429/5xx` 退避重试（`sgpRequest`）
- 内部约定头在发出前删除，不外泄

## 4. 类型来源

- `packages/lcu/src/types/{types,helper}`、`src/shared/sgp/{types,helper}` 是**唯一类型来源**
  （移植自 League Akari，MIT）
- **不要再手写重复类型**；不存在就补到对应位置，而不是在 renderer 里造
- 例外：业务视图的 VM 类型（`MatchRowData`、`ScoreboardPlayer`）放各自目录

## 5. 接口替换的正确姿势

替换一个函数实现时，**逐字段对照原返回类型**：

- 派生字段（`LcuResponse.ok`）漏掉不会报类型错，只会让调用点静默失效
  （真实事故：时间线 tab 全空，因为 `ok` 恒为 `undefined`）
- 保留字段顺序语义（`status` 语义、`error` 文案），调用方按状态码分支的要回归验证

## 6. 性能预算

| 场景 | 预算 | 现状 |
| --- | --- | --- |
| 战绩页首行 | ≤ 1.5s | ~0.8~1.4s（SGP 一次请求） |
| 本地 LCU 单请求 | ≤ 100ms | 5~22ms（凭据已缓存） |
| SGP 单请求 | ≤ 1s | 0.3~0.6s |
| 详情首屏 | ≤ 2s | 详情仍走 LCU（1.4s/局，串行 8 并发） |

超过预算先查：**是否重复发现凭据 / 是否 N+1 请求 / 是否串行化**。

## 7. 已知不可靠的数据

| 数据 | 结论 |
| --- | --- |
| LCU `timeline.lane` | 大量 `NONE`/错值 → 分路用 SGP 的 `teamPosition` |
| `victimDamage*` 的 `spellName` 为空 | 装备/持续伤害，SGP 不给 id → 标「装备伤害」，不猜具体装备 |
| 事件流反推金币 | 不可靠（`ITEM_DESTROYED` 语义含混，误差 −27%~+10%） |
| SGP 总场次 | 不提供 → 用 LCU `gameCount` 近似 |
| LCU 列表 `participants` | 只有 1 个（我自己） |

## 8. 队列与模式

- 判定走 `src/renderer/src/common/gameModes.ts`：`gameMode` 主判 → `gameType` 辅判 → `isPveQueue` 兜底
- 队列名：`common/queues.ts` 静态表（缺项时退回 `gameModeLabel`）
- 详见 `docs/game-mode-reference.md`
