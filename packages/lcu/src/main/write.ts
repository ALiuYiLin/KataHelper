/**
 * 通用 LCU 写操作（PATCH / POST / PUT / DELETE）。
 *
 * 与 `lcu:get` 共用同一个 `createLcuClient()`（自签证书 + Basic 认证）。
 * 主要用于选人写接口：改动作 / 完成动作 / 改我的选择。
 *
 * `validateStatus: () => true` → 4xx 也正常返回，交给渲染层按状态码处理
 * （不在选人阶段时 LCU 回 404，这不是异常）。
 */
import { discoverLcuCredentials } from './credentials'
import { createLcuClient } from './client'

export type LcuWriteMethod = 'PATCH' | 'POST' | 'PUT' | 'DELETE'

export interface LcuWriteResult {
  status: number
  data: unknown
  error?: string
}

export async function lcuWrite(
  method: LcuWriteMethod,
  path: string,
  body?: unknown
): Promise<LcuWriteResult> {
  const discovery = await discoverLcuCredentials()
  const credentials = discovery.credentials
  if (!credentials) return { status: 0, data: null, error: '拿不到 LCU 凭据' }
  try {
    const { http } = createLcuClient({
      appPort: credentials.appPort,
      remotingAuthToken: credentials.remotingAuthToken
    })
    const response = await http.request({
      method,
      url: path,
      data: body,
      validateStatus: () => true
    })
    return { status: response.status, data: response.data ?? null }
  } catch (error) {
    const status = Number((error as { response?: { status?: number } })?.response?.status ?? 0)
    return { status, data: null, error: error instanceof Error ? error.message : String(error) }
  }
}
