/**
 * SGP（客户端 → 后端的私有 HTTP）的门面。
 *
 * 实现在 `main/utils/sgp/`：
 * - `servers.ts` 各区服端点 / 别名 / `{subId}` 规则
 * - `token.ts`   entitlements 与 league-session 两种 token（缓存 10 分钟，不下发渲染层）
 * - `request.ts` 拼 URL + 重试两次 + `net.fetch`（走 Chromium 网络栈，避免 HTTP_PROXY 干扰）
 */
export { listSgpServers } from './sgp/servers'
export { sgpRequest } from './sgp/request'
export type { SgpRequestOptions, SgpResponse, SgpTokenType } from './sgp/token'
