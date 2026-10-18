/**
 * SGP 的两种 token：entitlements（普通查询）与 league-session（战绩查询）。
 *
 * 从 `main/utils/sgp.ts` 拆出来（原来 L128..222）。token 只存在主进程，不下发渲染层；
 * 缓存 10 分钟，按 port + auth 区分。
 */
import axios, { type AxiosRequestConfig } from 'axios'
import https from 'node:https'

/** LCU 是自签证书，这些内部请求要放开校验 */
const insecureAgent = new https.Agent({ rejectUnauthorized: false })

export type SgpTokenType = 'entitlements' | 'league-session'

export interface SgpRequestOptions {
  /** LCU 端口（渲染层从 config store 带过来） */
  appPort: string
  /** LCU basic auth 的密码（`riot:<token>` 里的 token） */
  remotingAuthToken: string
  /** 大区（HN1 / NA1 …）。不传就去 LCU 的 `/lol-chat/v1/me` 取 */
  platformId?: string
  /** 显式指定 SGP 服务器（跨区查询时才用，如 `TENCENT_HN10`） */
  sgpServerId?: string
  tokenType: SgpTokenType
  method?: 'GET' | 'POST'
  /** 必须以 / 开头；里面可以写 `{subId}` 占位符 */
  path: string
  query?: Record<string, string | number | boolean | undefined>
  body?: unknown
}

export interface SgpResponse {
  /** HTTP 状态码；0 表示请求本身失败（未连接 / 大区不明 / 网络） */
  status: number
  data: unknown
  error?: string
  /** 实际命中的 SGP 服务器 id（排查跨区问题时有用） */
  serverId?: string
}
const TOKEN_TTL_MS = 10 * 60 * 1000
export const TIMEOUT_MS = 30_000
export const ATTEMPTS = 2

interface CachedToken {
  token: string
  at: number
}

const tokenCache = new Map<string, CachedToken>()

/** LCU 的 basic auth 会带在缓存 key 里：客户端重启换 token 后天然失效 */ function tokenCacheKey(
  kind: SgpTokenType,
  appPort: string,
  auth: string
): string {
  return `${kind}|${appPort}|${auth.slice(0, 12)}`
}

function lcuConfig(appPort: string, auth: string): AxiosRequestConfig {
  return {
    baseURL: `https://127.0.0.1:${appPort}`,
    auth: { username: 'riot', password: auth },
    httpsAgent: insecureAgent,
    timeout: 10_000
  }
}

/** 拿 token：entitlements 用 `accessToken`；league-session 就是那个字符串本身 */
export async function getToken(
  kind: SgpTokenType,
  appPort: string,
  auth: string,
  force = false
): Promise<string> {
  const key = tokenCacheKey(kind, appPort, auth)
  const cached = tokenCache.get(key)
  if (!force && cached && Date.now() - cached.at < TOKEN_TTL_MS) {
    return cached.token
  }

  const config = lcuConfig(appPort, auth)
  let token: string
  if (kind === 'entitlements') {
    const { data } = await axios.get<{ accessToken?: string }>('/entitlements/v1/token', config)
    token = data?.accessToken ?? ''
  } else {
    const { data } = await axios.get<string>('/lol-league-session/v1/league-session-token', config)
    token = typeof data === 'string' ? data : ''
  }
  if (!token) {
    throw new Error(`LCU 没给 ${kind} token`)
  }
  tokenCache.set(key, { token, at: Date.now() })
  return token
}

/** platformId 缺失时回落到 LCU：`/lol-summoner/v1/current-summoner` 不带，`/lol-chat/v1/me` 带 */
export async function platformFromLcu(appPort: string, auth: string): Promise<string> {
  try {
    const { data } = await axios.get<{ platformId?: string }>(
      '/lol-chat/v1/me',
      lcuConfig(appPort, auth)
    )
    return data?.platformId ?? ''
  } catch {
    return ''
  }
}
