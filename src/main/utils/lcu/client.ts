/**
 * 主进程的 LCU axios 客户端：把「移植自 League Akari 的端点类」接到我们自己的
 * 凭据发现上（`utils/lcu/credentials`）。
 *
 * 与 SGP 那套的区别：LCU 是本地 HTTPS + 自签证书 + Basic 认证（`riot:<token>`），
 * 所以这里只需要一个 `https.Agent({ rejectUnauthorized: false })` 加 `auth`，
 * 不像 SGP 那样要拦截器（没有多区域、多 token 的问题）。
 */
import axios, { type AxiosInstance } from 'axios'
import https from 'node:https'
import { LeagueClientHttpApiAxiosHelper } from '../../../shared/lcu/helper'

export interface LcuClientOptions {
  /** LCU 端口（字符串也行） */
  appPort: string | number
  /** LCU remoting auth token（Basic 认证的密码部分） */
  remotingAuthToken: string
}

const TIMEOUT_MS = 12000

// LCU 用自签证书；每个进程共享一个 agent 即可
const insecureAgent = new https.Agent({ rejectUnauthorized: false })

/**
 * 建一个 LCU 客户端。
 *
 * 注意：**不要缓存这个实例**去跨连接复用 —— 客户端重启后端口和 token 都会变。
 * 调用方每次拿到新鲜凭据后新建即可（成本只是一次对象创建）。
 */
export function createLcuClient(options: LcuClientOptions): {
  http: AxiosInstance
  api: LeagueClientHttpApiAxiosHelper
} {
  const http = axios.create({
    baseURL: `https://127.0.0.1:${options.appPort}`,
    timeout: TIMEOUT_MS,
    httpsAgent: insecureAgent,
    auth: { username: 'riot', password: options.remotingAuthToken },
    headers: { Accept: 'application/json' }
  })

  return { http, api: new LeagueClientHttpApiAxiosHelper(http) }
}
