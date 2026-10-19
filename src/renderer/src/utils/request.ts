import { useConfigStore } from '@renderer/store/config'
import { AxiosRequestConfig } from 'axios'
import { lcu } from '@10coding/kata-lcu/renderer'

const configStore = useConfigStore()

/**
 * 把请求配置变成「可结构化克隆」的纯对象。
 *
 * 为什么必须有这一步：渲染进程 → 主进程的 IPC（`ipcRenderer.invoke`）用的是**结构化克隆**，
 * 它**不接受 Proxy** —— 而 Vue 的 `ref`/`reactive` 包出来的数组/对象正是 Proxy。
 * 表现是 `An object could not be cloned.`，而且只在传了响应式数据时才炸
 * （例如小窗「应用这套符文」把 `option.perkIds` 直接塞进 body）。
 * 这里统一做一次 JSON 往返把 Proxy 摊平；LCU 的请求体本来就是 JSON，不会丢信息。
 */
function toCloneable<T>(value: T): T {
  try {
    return JSON.parse(JSON.stringify(value)) as T
  } catch {
    return value
  }
}

/** LCU 请求的公共部分：baseURL + basic auth + 禁缓存 */
function lcuConfig(config: Omit<AxiosRequestConfig, 'auth' | 'baseURL'>): AxiosRequestConfig {
  const appPort = configStore.appPort.value
  if (!appPort) {
    // 自动连接还没就绪（或客户端没开）。给一句明确的错误，
    // 别真的去发 `https://127.0.0.1:null/...`（主进程会报 Invalid URL）
    throw new Error('未连接英雄联盟客户端')
  }
  return toCloneable({
    ...config,
    baseURL: `https://127.0.0.1:${appPort}`,
    auth: {
      username: 'riot',
      password: configStore.remotingAuthToken.value as string
    },
    headers: {
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      Pragma: 'no-cache',
      Expires: '0'
    }
  })
}

/**
 * 普通请求：非 2xx 会 reject。
 * 需要自己判断状态码的场景请用 requestRaw —— LCU 里 **404 往往表示「当前没有这个上下文」**
 * （例如不在选人时 `/lol-champ-select/v1/session`），当成异常会误判。
 */
export const request = async <T = any>(
  config: Omit<AxiosRequestConfig, 'auth' | 'baseURL'>
): Promise<T> => {
  return window.api.request(lcuConfig(config))
}

export interface LcuResponse<T> {
  /** HTTP 状态码；0 表示请求本身失败（未连接 / 证书 / 网络） */
  status: number
  data: T | null
  ok: boolean
  error?: string
}

/** 带状态码的请求，永远不会 reject */
export const requestRaw = async <T = unknown>(
  config: Omit<AxiosRequestConfig, 'auth' | 'baseURL'>
): Promise<LcuResponse<T>> => {
  let payload: AxiosRequestConfig
  try {
    payload = lcuConfig(config)
  } catch (error) {
    // 还没连上（appPort 为 null）：按「请求本身失败」返回，保持永不 reject 的约定
    return { status: 0, data: null, ok: false, error: (error as Error).message }
  }
  const result = await window.api.requestRaw(payload)
  return {
    status: result.status,
    data: (result.data ?? null) as T | null,
    ok: result.status >= 200 && result.status < 300,
    error: result.error
  }
}

/** 便捷 GET；`params` 里的数组/对象会被 JSON 序列化（LCU 的 vector 参数要求 JSON 数组格式） */
/**
 * LCU GET。
 *
 * 走 `packages/lcu`（`window.lcu.get`），所有调用点统一到同一个客户端
 * （自签证书 + Basic 认证 + 超时策略），渲染层不碰 token。
 */
export const lcuGet = async <T = unknown>(
  url: string,
  config: Omit<AxiosRequestConfig, 'auth' | 'baseURL' | 'url' | 'method'> = {}
): Promise<LcuResponse<T>> => {
  const result = await lcu.get(
    url,
    (config.params ?? undefined) as Record<string, unknown> | undefined
  )
  // `ok` 是必须的：有些调用点（时间线加载）用 `value.ok` 判断是否拿到了数据
  return {
    status: result.status,
    data: (result.data as T) ?? null,
    ok: result.status >= 200 && result.status < 300,
    error: result.error
  }
}

/**
 * LCU 的 vector 类型查询参数必须是 JSON 数组，例如
 * `?summonerIds=[1,2]&queueTypes=["RANKED_SOLO_5x5"]`，
 * 写成 `1,2` 会报 "input not a collection"。
 */
export const lcuVector = (values: (string | number)[]): string => JSON.stringify(values)

//请求https://ddragon.leagueoflegends.com/api/versions.json获取游戏版本号
export const requestDdragon = async <T = any>(config: AxiosRequestConfig): Promise<T> => {
  const requestConfig = {
    baseURL: `https://ddragon.leagueoflegends.com`,
    ...config
  }
  return window.api.request({
    ...requestConfig
  })
}
