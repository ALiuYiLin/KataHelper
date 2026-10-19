/**
 * 对局阶段：走移植的 `LeagueClientHttpApiAxiosHelper.gameflow.getPhase()`。
 *
 * LCU 返回的是 JSON 字符串（`"ChampSelect"` 带引号），这里统一去掉引号再给渲染层。
 */
import { discoverLcuCredentials } from './credentials'
import { createLcuClient } from './client'

export async function fetchGameflowPhase(): Promise<{ phase: string; error?: string }> {
  const discovery = await discoverLcuCredentials()
  const credentials = discovery.credentials
  if (!credentials) return { phase: '', error: '拿不到 LCU 凭据' }
  try {
    const { api } = createLcuClient({
      appPort: credentials.appPort,
      remotingAuthToken: credentials.remotingAuthToken
    })
    const response = await api.gameflow.getPhase()
    return { phase: String(response.data ?? '').replace(/"/g, '') }
  } catch (error) {
    return { phase: '', error: error instanceof Error ? error.message : String(error) }
  }
}
