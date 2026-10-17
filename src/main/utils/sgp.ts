import { net } from 'electron'
import axios, { type AxiosRequestConfig } from 'axios'
import https from 'https'

/**
 * SGP（Service Gateway Proxy）：**客户端 → Riot/腾讯后端**的那条私有 HTTP。
 *
 * 和 LCU 的区别、端点清单、实测数据见 [`docs/sgp-data-source.md`](../../docs/sgp-data-source.md)。
 * 这里只做三件事：
 *   1. 用 LCU 的凭证换 SGP 的 token（entitlements / league-session）；
 *   2. 按「国服 platformId / 国际服 region」选对 host；
 *   3. 用 `net.fetch` 发请求（**不用 axios**：axios 会吃 HTTP_PROXY 环境变量，
 *      项目里外网请求踩过这个坑；`net.fetch` 走 Chromium 网络栈，和渲染层图片同一套系统代理）。
 *
 * 注意：SGP 的端点/主机都是抓包得来的配置，**不是稳定协议**，主机表变化就得跟着改。
 */

const insecureAgent = new https.Agent({ rejectUnauthorized: false })

interface ServerConfig {
  /** 普通端点（summoner-ledge / leagues-ledge / gsm / stats …） */
  common: string
  /** match-history-query 用的主机（国服与 common 相同） */
  matchHistory: string
  /** 少数区服要求路径里的 {subId} 与其他 id 不同（PBE1 / EUW1 / JP1） */
  regionPathParam?: string
}

function tencent(host: string): ServerConfig {
  const base = `https://${host}`
  return { common: base, matchHistory: base }
}

/** 服务器表：国服 8 个（实测 HN1 可用）+ 国际服（照 Akari 内置表整理） */
const SERVERS: Record<string, ServerConfig> = {
  // ---- 国服（腾讯）：common 与 matchHistory 是同一台主机 ----
  TENCENT_HN1: tencent('hn1-k8s-sgp.lol.qq.com:21019'),
  TENCENT_HN10: tencent('hn10-k8s-sgp.lol.qq.com:21019'),
  TENCENT_TJ100: tencent('tj100-sgp.lol.qq.com:21019'),
  TENCENT_TJ101: tencent('tj101-sgp.lol.qq.com:21019'),
  TENCENT_NJ100: tencent('nj100-sgp.lol.qq.com:21019'),
  TENCENT_GZ100: tencent('gz100-sgp.lol.qq.com:21019'),
  TENCENT_CQ100: tencent('cq100-sgp.lol.qq.com:21019'),
  TENCENT_BGP2: tencent('bgp2-k8s-sgp.lol.qq.com:21019'),
  TENCENT_PBE: tencent('pbe-sgp.lol.qq.com:21019'),
  TENCENT_PREPBE: tencent('prepbe-sgp.lol.qq.com:21019'),
  // ---- 国际服 ----
  NA1: {
    common: 'https://na-red.lol.sgp.pvp.net',
    matchHistory: 'https://usw2-red.pp.sgp.pvp.net'
  },
  BR1: {
    common: 'https://br-red.lol.sgp.pvp.net',
    matchHistory: 'https://usw2-red.pp.sgp.pvp.net'
  },
  LA1: {
    common: 'https://lan-red.lol.sgp.pvp.net',
    matchHistory: 'https://usw2-red.pp.sgp.pvp.net'
  },
  LA2: {
    common: 'https://las-red.lol.sgp.pvp.net',
    matchHistory: 'https://usw2-red.pp.sgp.pvp.net'
  },
  PBE: {
    common: 'https://pbe-red.lol.sgp.pvp.net',
    matchHistory: 'https://usw2-red.pp.sgp.pvp.net',
    regionPathParam: 'PBE1'
  },
  EUW: {
    common: 'https://euw-red.lol.sgp.pvp.net',
    matchHistory: 'https://euc1-red.pp.sgp.pvp.net',
    regionPathParam: 'EUW1'
  },
  RU: { common: 'https://ru-red.lol.sgp.pvp.net', matchHistory: 'https://euc1-red.pp.sgp.pvp.net' },
  TR1: {
    common: 'https://tr-red.lol.sgp.pvp.net',
    matchHistory: 'https://euc1-red.pp.sgp.pvp.net'
  },
  JP: {
    common: 'https://jp-red.lol.sgp.pvp.net',
    matchHistory: 'https://apne1-red.pp.sgp.pvp.net',
    regionPathParam: 'JP1'
  },
  KR: {
    common: 'https://kr-red.lol.sgp.pvp.net',
    matchHistory: 'https://apne1-red.pp.sgp.pvp.net'
  },
  OC1: {
    common: 'https://oce-red.lol.sgp.pvp.net',
    matchHistory: 'https://apse1-red.pp.sgp.pvp.net'
  },
  TW2: {
    common: 'https://tw2-red.lol.sgp.pvp.net',
    matchHistory: 'https://apse1-red.pp.sgp.pvp.net'
  },
  SG2: {
    common: 'https://sg2-red.lol.sgp.pvp.net',
    matchHistory: 'https://apse1-red.pp.sgp.pvp.net'
  },
  PH2: {
    common: 'https://ph2-red.lol.sgp.pvp.net',
    matchHistory: 'https://apse1-red.pp.sgp.pvp.net'
  },
  VN2: {
    common: 'https://vn2-red.lol.sgp.pvp.net',
    matchHistory: 'https://apse1-red.pp.sgp.pvp.net'
  },
  TH2: {
    common: 'https://th2-red.lol.sgp.pvp.net',
    matchHistory: 'https://apse1-red.pp.sgp.pvp.net'
  }
}

/** LCU 的 region 别名 → SGP 服务器 id（照 Akari 的 `getSgpServerId`） */
const REGION_ALIASES: Record<string, string> = {
  NA: 'NA1',
  BR: 'BR1',
  TR: 'TR1',
  LAN: 'LA1',
  LAS: 'LA2',
  OCE: 'OC1',
  EUW1: 'EUW',
  JP1: 'JP'
}

/** 国服 platformId（ClientUx 里的 --rso_platform_id）→ 服务器 id 加 TENCENT_ 前缀 */
const TENCENT_PLATFORMS = ['HN1', 'HN10', 'TJ100', 'TJ101', 'NJ100', 'GZ100', 'CQ100', 'BGP2']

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
const TIMEOUT_MS = 30_000
const ATTEMPTS = 2

interface CachedToken {
  token: string
  at: number
}

const tokenCache = new Map<string, CachedToken>()

/** LCU 的 basic auth 会带在缓存 key 里：客户端重启换 token 后天然失效 */
function tokenCacheKey(kind: SgpTokenType, appPort: string, auth: string): string {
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
async function getToken(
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
async function platformFromLcu(appPort: string, auth: string): Promise<string> {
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

/** 把 platformId / region 归一成服务器表的 key */
function resolveServerId(raw: string): string | undefined {
  const id = (raw || '').toUpperCase()
  if (!id) return undefined
  if (SERVERS[id]) return id
  if (SERVERS[`TENCENT_${id}`]) return `TENCENT_${id}`
  if (TENCENT_PLATFORMS.includes(id)) return `TENCENT_${id}`
  const alias = REGION_ALIASES[id]
  if (alias && SERVERS[alias]) return alias
  return undefined
}

/** 路径里的 `{subId}`：腾讯服是 HN1 这种，其它服是服务器 id（或 regionPathParam） */
function subIdOf(serverId: string, server: ServerConfig): string {
  if (serverId.startsWith('TENCENT_')) return serverId.slice('TENCENT_'.length)
  return server.regionPathParam ?? serverId
}

function buildUrl(
  serverId: string,
  server: ServerConfig,
  tokenType: SgpTokenType,
  path: string,
  query?: SgpRequestOptions['query']
): string {
  const base = tokenType === 'entitlements' ? server.matchHistory : server.common
  const url = new URL(base + path.replace('{subId}', subIdOf(serverId, server)))
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== '') url.searchParams.set(key, String(value))
  }
  return url.toString()
}

async function fetchOnce(
  url: string,
  method: 'GET' | 'POST',
  token: string,
  body?: unknown
): Promise<Response> {
  return net.fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' })
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS)
  })
}

/**
 * 发一个 SGP 请求。**永远不抛**：失败以 `{status: 0, error}` 返回，调用方按状态码处理。
 * 401 时会强制刷一次 token 再试。
 */
export async function sgpRequest(options: SgpRequestOptions): Promise<SgpResponse> {
  const { appPort, remotingAuthToken: auth, tokenType } = options
  if (!appPort || !auth) {
    return { status: 0, data: null, error: '未连接英雄联盟客户端' }
  }

  let rawId = options.sgpServerId || options.platformId || ''
  if (!rawId) rawId = await platformFromLcu(appPort, auth)
  const serverId = resolveServerId(rawId)
  if (!serverId) {
    return { status: 0, data: null, error: `无法确定大区（platformId = "${rawId}"）` }
  }
  const server = SERVERS[serverId]
  const url = buildUrl(serverId, server, tokenType, options.path, options.query)
  const method = options.method ?? 'GET'

  let lastError = ''
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    let token: string
    try {
      token = await getToken(tokenType, appPort, auth, attempt > 0)
    } catch (error) {
      return { status: 0, data: null, error: (error as Error).message, serverId }
    }

    try {
      const response = await fetchOnce(url, method, token, options.body)
      const text = await response.text()
      let data: unknown = text
      if (text) {
        try {
          data = JSON.parse(text)
        } catch {
          // 非 JSON 就原样返回（正常端点都是 JSON，这里只是兜底）
        }
      }
      // 401 换成新 token 再试一次
      if (response.status === 401 && attempt < ATTEMPTS - 1) {
        lastError = 'SGP 401，已重取 token'
        continue
      }
      return { status: response.status, data, serverId }
    } catch (error) {
      lastError = (error as Error).message
      if (attempt < ATTEMPTS - 1) {
        await new Promise((resolve) => setTimeout(resolve, 400))
      }
    }
  }

  return { status: 0, data: null, error: lastError || 'SGP 请求失败', serverId }
}

/** 给排查用的：当前能识别哪些服务器 */
export function listSgpServers(): string[] {
  return Object.keys(SERVERS)
}
