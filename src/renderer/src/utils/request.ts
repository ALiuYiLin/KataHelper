import { useConfigStore } from '@renderer/store/config'
import { AxiosRequestConfig } from 'axios'

const configStore = useConfigStore()

/** LCU 请求的公共部分：baseURL + basic auth + 禁缓存 */
function lcuConfig(config: Omit<AxiosRequestConfig, 'auth' | 'baseURL'>): AxiosRequestConfig {
  return {
    ...config,
    baseURL: `https://127.0.0.1:${configStore.appPort.value}`,
    auth: {
      username: 'riot',
      password: configStore.remotingAuthToken.value as string
    },
    headers: {
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      // eslint-disable-next-line prettier/prettier
      Pragma: 'no-cache',
      // eslint-disable-next-line prettier/prettier
      Expires: '0'
    }
  }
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
  const result = await window.api.requestRaw(lcuConfig(config))
  return {
    status: result.status,
    data: (result.data ?? null) as T | null,
    ok: result.status >= 200 && result.status < 300,
    error: result.error
  }
}

/** 便捷 GET；`params` 里的数组/对象会被 JSON 序列化（LCU 的 vector 参数要求 JSON 数组格式） */
export const lcuGet = <T = unknown>(
  url: string,
  config: Omit<AxiosRequestConfig, 'auth' | 'baseURL' | 'url' | 'method'> = {}
): Promise<LcuResponse<T>> => requestRaw<T>({ ...config, url, method: 'get' })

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
