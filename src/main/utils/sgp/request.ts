/**
 * SGP 请求：拼 URL、挑 token、重试两次。
 *
 * 从 `main/utils/sgp.ts` 拆出来（原来 L241..330）。
 */
import { net } from 'electron'
import { SERVERS, resolveServerId, subIdOf, type ServerConfig } from './servers'
import {
  ATTEMPTS,
  TIMEOUT_MS,
  getToken,
  platformFromLcu,
  type SgpRequestOptions,
  type SgpResponse,
  type SgpTokenType
} from './token'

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
