/**
 * 通用 LCU GET：给还没专门建通道的调用点用。
 *
 * 仍然是**同一个** `createLcuClient()`（自签证书 + Basic 认证），
 * 只是端点没被端点类覆盖时走原始路径。所有请求最终都经过同一个 axios 客户端。
 */
import { discoverLcuCredentials } from './credentials'
import { createLcuClient } from './client'

export interface LcuRawResult {
  status: number
  data: unknown
  error?: string
}

export async function lcuGetRaw(
  path: string,
  params?: Record<string, unknown>
): Promise<LcuRawResult> {
  const discovery = await discoverLcuCredentials()
  const credentials = discovery.credentials
  if (!credentials) return { status: 0, data: null, error: '拿不到 LCU 凭据' }
  try {
    const { http } = createLcuClient({
      appPort: credentials.appPort,
      remotingAuthToken: credentials.remotingAuthToken
    })
    const response = await http.get(path, { params, validateStatus: () => true })
    return { status: response.status, data: response.data ?? null }
  } catch (error) {
    const status = Number((error as { response?: { status?: number } })?.response?.status ?? 0)
    return { status, data: null, error: error instanceof Error ? error.message : String(error) }
  }
}
