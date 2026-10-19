/**
 * 主进程的 SGP axios 客户端：把「移植自 League Akari 的端点类」接到我们自己的
 * token / 大区解析上。
 *
 * 设计要点（对齐 Akari 的做法）：
 * - 一个 axios 实例 + **请求拦截器**统一处理三件事：
 *   1. 按 `x-kata-token-type` 头挑 token（entitlements / league-session）并加 `Bearer`
 *   2. 按 `x-kata-sgp-server-id` 头选区服；URL 里的 `{subId}` 在这里替换成真实子区
 *   3. baseURL 按 tokenType 选（matchHistory / common）
 * - 端点类只写路径与头，不关心 token 与大区
 *
 * 与现有 `sgpRequest()` 的关系：拦截器这套是**新路径**（端点类专用），
 * `sgpRequest()` 保持原样给既有调用方用，两边共用同一套 token/服务器解析。
 */
import axios, { type AxiosInstance } from 'axios'
import { SERVERS, resolveServerId, subIdOf } from './servers'
import { getToken, platformFromLcu, type SgpTokenType } from './token'
import {
  KATA_HEADER_SGP_SERVER_ID,
  KATA_HEADER_TOKEN_TYPE,
  URL_PLACEHOLDER_SUB_ID
} from '../../../shared/sgp/helper/patterns'
import { SgpHttpApiAxiosHelper } from '../../../shared/sgp/helper'

export interface SgpClientOptions {
  /** LCU 端口与 token（拿 SGP token 要用） */
  appPort: string
  remotingAuthToken: string
  /** 大区 id（如 `TENCENT_HN10` / `NA1`），空则从 LCU 里问 */
  sgpServerId?: string
  platformId?: string
  /** 401 重试时置 true：绕过 token 缓存重新取一次 */
  forceToken?: boolean
}

const TIMEOUT_MS = 15000

/**
 * 建一个**带拦截器**的 axios 实例。
 *
 * 每次请求都可能换大区（跨区查询），所以服务器解析放在拦截器里而不是实例上。
 * 解析失败时抛错，交由调用方的 try/catch 处理（与 Akari 一致）。
 */
export function createSgpClient(options: SgpClientOptions): {
  http: AxiosInstance
  api: SgpHttpApiAxiosHelper
} {
  const http = axios.create({
    timeout: TIMEOUT_MS,
    headers: { Accept: 'application/json' }
  })

  http.interceptors.request.use(async (config) => {
    const headers = config.headers as unknown as {
      get?: (name: string) => string | null
      set?: (name: string, value: string) => void
      [key: string]: unknown
    }
    const readHeader = (name: string): string | null => {
      const value = headers?.[name] ?? headers?.[name.toLowerCase()] ?? headers?.get?.(name)
      return typeof value === 'string' ? value : null
    }

    // 1) 大区：头里优先，否则用构造时的值，再否则问 LCU
    let rawId =
      readHeader(KATA_HEADER_SGP_SERVER_ID) ??
      options.sgpServerId ??
      options.platformId ??
      ''
    if (!rawId) rawId = await platformFromLcu(options.appPort, options.remotingAuthToken)
    const serverId = resolveServerId(rawId)
    if (!serverId) throw new Error(`无法确定大区（platformId = "${rawId}"）`)
    const server = SERVERS[serverId]

    // 2) token：按头里的类型挑，缺省 entitlements
    const tokenType = (readHeader(KATA_HEADER_TOKEN_TYPE) as SgpTokenType | null) ?? 'entitlements'
    const token = await getToken(
      tokenType,
      options.appPort,
      options.remotingAuthToken,
      options.forceToken === true
    )
    config.headers.set('Authorization', `Bearer ${token}`)

    // 3) URL：补 baseURL + 替换子区占位符
    const base = tokenType === 'entitlements' ? server.matchHistory : server.common
    if (config.url) {
      config.url = config.url.replace(URL_PLACEHOLDER_SUB_ID, subIdOf(serverId, server))
    }
    config.baseURL = base

    // 4) 我们自己约定的头不要发出去（只是内部路由信号）
    config.headers.delete?.(KATA_HEADER_SGP_SERVER_ID)
    config.headers.delete?.(KATA_HEADER_TOKEN_TYPE)
    return config
  })

  return { http, api: new SgpHttpApiAxiosHelper(http) }
}


/**
 * 跑一次 SGP 调用，**遇到 401 自动强制刷 token 再试一次**。
 *
 * 端点类（`shared/sgp/helper`）本身不带 401 处理，而 `sgpRequest()` 有；
 * 这里把同样的语义补到端点类路径，避免「token 过期就一直 401」。
 */
export async function withSgpRetry<T>(
  options: SgpClientOptions,
  run: (api: SgpHttpApiAxiosHelper) => Promise<T>
): Promise<T> {
  try {
    return await run(createSgpClient(options).api)
  } catch (error) {
    const status = Number((error as { response?: { status?: number } })?.response?.status ?? 0)
    if (status !== 401) throw error
    return run(createSgpClient({ ...options, forceToken: true }).api)
  }
}
