/**
 * 自动化引擎用的 LCU 直连客户端。
 *
 * 与 `game-setting` 包的区别：那边一次性拿一个 axios 实例；这边是**每 1.2 秒轮询**，
 * 所以按 `端口:token` 缓存实例（客户端重启会换 key，自然重建），
 * 凭据发现本身仍由 app 侧（10s TTL 缓存）负责。
 */
import axios, { type AxiosInstance } from 'axios'
import https from 'node:https'

import { deps } from './runtime.js'

const insecureAgent = new https.Agent({ rejectUnauthorized: false })

let cached: { key: string; http: AxiosInstance } | null = null

async function client(): Promise<AxiosInstance | null> {
  const creds = await deps().credentials()
  if (!creds) return null
  const key = `${creds.appPort}:${creds.remotingAuthToken}`
  if (cached?.key === key) return cached.http

  const http = axios.create({
    baseURL: `https://127.0.0.1:${creds.appPort}`,
    auth: { username: 'riot', password: creds.remotingAuthToken },
    httpsAgent: insecureAgent,
    timeout: 8000,
    validateStatus: () => true
  })
  cached = { key, http }
  return http
}

export interface LcuResult<T> {
  status: number
  data: T | null
}

/** 永不抛：拿不到凭据 / 请求失败都回 `status: 0` */
export async function lcu<T = unknown>(
  url: string,
  options: { method?: 'GET' | 'POST' | 'PUT' | 'PATCH'; body?: unknown; timeout?: number } = {}
): Promise<LcuResult<T>> {
  const http = await client()
  if (!http) return { status: 0, data: null }
  try {
    const response = await http.request<T>({
      url,
      method: options.method ?? 'GET',
      data: options.body,
      timeout: options.timeout
    })
    return { status: response.status, data: response.data ?? null }
  } catch {
    return { status: 0, data: null }
  }
}
