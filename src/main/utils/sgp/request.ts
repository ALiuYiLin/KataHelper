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

/**
 * 并发闸门：SGP 对突发请求很敏感（实测连续拉同一批对局会开始回 503）。
 * 限到 3 之后，列表页那种「一次拉 20 局」的批量请求就变成小步快跑。
 */
const MAX_CONCURRENT = 3
let running = 0
const waiters: (() => void)[] = []

async function acquire(): Promise<void> {
  if (running < MAX_CONCURRENT) {
    running += 1
    return
  }
  await new Promise<void>((resolve) => waiters.push(resolve))
  running += 1
}

function release(): void {
  running -= 1
  const next = waiters.shift()
  if (next) next()
}

/** 429 / 5xx 视为可重试（SGP 的限流与抖动大多是这两种） */
function isRetryable(status: number): boolean {
  return status === 429 || status >= 500
}

export async function sgpRequest(options: SgpRequestOptions): Promise<SgpResponse> {
  await acquire()
  try {
    return await requestWithRetry(options)
  } finally {
    release()
  }
}

async function requestWithRetry(options: SgpRequestOptions): Promise<SgpResponse> {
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
      // 限流 / 5xx：退避后重试（实测连续批量拉取会开始 503）
      if (isRetryable(response.status) && attempt < ATTEMPTS - 1) {
        lastError = `SGP ${response.status}，退避重试`
        await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)))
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
