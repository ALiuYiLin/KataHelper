/**
 * 自动化引擎用的 LCU 直连客户端（主进程）。
 *
 * 从 `main/utils/automationEngine.ts` 拆出来（原来 L27..89）。引擎要在界面隐藏时也工作，
 * 所以自己维护一份凭据缓存（60 秒），不走渲染层的 IPC。
 */
import axios, { type AxiosRequestConfig } from 'axios'
import https from 'https'
import { discoverLcuCredentials } from '../lcu'

const insecureAgent = new https.Agent({ rejectUnauthorized: false })

interface Credentials {
  appPort: string
  remotingAuthToken: string
}

let credentials: Credentials | null = null
let credentialsAt = 0

async function ensureCredentials(force = false): Promise<Credentials | null> {
  if (!force && credentials && Date.now() - credentialsAt < 60_000) return credentials
  try {
    const result = await discoverLcuCredentials()
    if (result.ok && result.credentials) {
      credentials = {
        appPort: result.credentials.appPort,
        remotingAuthToken: result.credentials.remotingAuthToken
      }
      credentialsAt = Date.now()
      return credentials
    }
  } catch {
    // ignore
  }
  credentials = null
  return null
}

export async function lcu<T = unknown>(
  url: string,
  options: { method?: 'GET' | 'POST' | 'PUT' | 'PATCH'; body?: unknown; timeout?: number } = {}
): Promise<{ status: number; data: T | null }> {
  const creds = await ensureCredentials()
  if (!creds) return { status: 0, data: null }
  const config: AxiosRequestConfig = {
    baseURL: `https://127.0.0.1:${creds.appPort}`,
    url,
    method: options.method ?? 'GET',
    data: options.body,
    auth: { username: 'riot', password: creds.remotingAuthToken },
    httpsAgent: insecureAgent,
    timeout: options.timeout ?? 8000,
    validateStatus: () => true
  }
  try {
    const response = await axios.request<T>(config)
    return { status: response.status, data: response.data ?? null }
  } catch {
    return { status: 0, data: null }
  }
}
