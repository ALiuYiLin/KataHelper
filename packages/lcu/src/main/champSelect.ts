/**
 * 选人读接口：走移植的 `LeagueClientHttpApiAxiosHelper.champSelect`。
 *
 * 返回值保持渲染层熟悉的 `{ status, data }`：不在选人阶段时 LCU 回 404，
 * 这个状态要原样传回去（调用方按正常状态处理，不是错误）。
 */
import { discoverLcuCredentials } from './credentials'
import { createLcuClient } from './client'

export type ChampSelectKind = 'session' | 'grid' | 'pickable' | 'bannable' | 'timer'

export interface ChampSelectResult {
  status: number
  data: unknown
  error?: string
}

function statusOf(error: unknown): number {
  const response = (error as { response?: { status?: number } })?.response
  return Number(response?.status ?? 0)
}

export async function fetchChampSelect(kind: ChampSelectKind): Promise<ChampSelectResult> {
  const discovery = await discoverLcuCredentials()
  const credentials = discovery.credentials
  if (!credentials) return { status: 0, data: null, error: '拿不到 LCU 凭据' }
  try {
    const { http, api } = createLcuClient({
      appPort: credentials.appPort,
      remotingAuthToken: credentials.remotingAuthToken
    })
    switch (kind) {
      case 'session': {
        const response = await api.champSelect.getSession()
        return { status: response.status, data: response.data }
      }
      case 'grid': {
        const response = await api.champSelect.getAllGridChamps()
        return { status: response.status, data: response.data }
      }
      case 'timer': {
        const response = await http.get('/lol-champ-select/v1/session/timer')
        return { status: response.status, data: response.data }
      }
      case 'pickable': {
        const response = await http.get('/lol-champ-select/v1/pickable-champion-ids')
        return { status: response.status, data: response.data }
      }
      case 'bannable': {
        const response = await http.get('/lol-champ-select/v1/bannable-champion-ids')
        return { status: response.status, data: response.data }
      }
      default:
        return { status: 0, data: null, error: 'unknown kind' }
    }
  } catch (error) {
    // 404（不在选人阶段）当作正常状态返回，与旧行为一致
    return {
      status: statusOf(error),
      data: null,
      error: error instanceof Error ? error.message : String(error)
    }
  }
}
