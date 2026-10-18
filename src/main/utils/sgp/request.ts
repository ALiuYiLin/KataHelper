/**
 * SGP 请求：**统一走 `createSgpClient()`（axios + 拦截器）**。
 *
 * 历史上这里是 `net.fetch` + 手拼 URL / 手加 Bearer；第 3 步起改为复用
 * [`./client`] 的拦截器（token 选择、`{subId}` 替换、baseURL、内部头清理），
 * 这样与移植过来的端点类（`shared/sgp/helper`）走**同一条**链路。
 *
 * 对外契约不变：永远不抛，失败以 `{status: 0, error}` 返回；401 会强制刷 token 再试一次。
 */
import { createSgpClient } from './client'
import { resolveServerId } from './servers'
import { ATTEMPTS, platformFromLcu, type SgpRequestOptions, type SgpResponse } from './token'

/** 单次请求的超时（axios 实例里也有，这里显式传一遍便于排查） */
const TIMEOUT_MS = 15000

export async function sgpRequest(options: SgpRequestOptions): Promise<SgpResponse> {
  const { appPort, remotingAuthToken: auth } = options
  if (!appPort || !auth) {
    return { status: 0, data: null, error: '未连接英雄联盟客户端' }
  }

  // 先解析大区：返回值里要带上 serverId，调用方按它做缓存键
  let rawId = options.sgpServerId || options.platformId || ''
  if (!rawId) rawId = await platformFromLcu(appPort, auth)
  const serverId = resolveServerId(rawId)
  if (!serverId) {
    return { status: 0, data: null, error: `无法确定大区（platformId = "${rawId}"）` }
  }

  let lastError = ''
  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    try {
      const { http } = createSgpClient({
        appPort,
        remotingAuthToken: auth,
        sgpServerId: serverId,
        platformId: options.platformId,
        // 第二次及以后强制刷新 token（等价于原来 getToken(..., attempt > 0)）
        forceToken: attempt > 0
      })
      const response = await http.request({
        url: options.path,
        method: options.method ?? 'GET',
        params: options.query,
        data: options.body,
        timeout: TIMEOUT_MS,
        // 让 4xx 也走正常返回，由这里判断要不要重试
        validateStatus: () => true
      })
      if (response.status === 401 && attempt < ATTEMPTS - 1) {
        lastError = 'SGP 401，已重取 token'
        continue
      }
      return { status: response.status, data: response.data, serverId }
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error)
      if (attempt < ATTEMPTS - 1) {
        await new Promise((resolve) => setTimeout(resolve, 400))
      }
    }
  }

  return { status: 0, data: null, error: lastError || 'SGP 请求失败', serverId }
}
