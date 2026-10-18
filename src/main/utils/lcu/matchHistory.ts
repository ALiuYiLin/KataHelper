/**
 * 战绩读接口：走移植的 `LeagueClientHttpApiAxiosHelper.matchHistory`。
 *
 * 覆盖：当前召唤师战绩列表、任意 puuid 战绩列表、单局详情、单局时间线。
 * 返回值保持 `{ status, data }`（与旧 `request()` 的响应形状一致）。
 */
import { discoverLcuCredentials } from './credentials'
import { createLcuClient } from './client'

export interface LcuReadResult {
  status: number
  data: unknown
  error?: string
}

function statusOf(error: unknown): number {
  return Number((error as { response?: { status?: number } })?.response?.status ?? 0)
}

async function withApi<T>(
  run: (api: ReturnType<typeof createLcuClient>['api']) => Promise<T>
): Promise<LcuReadResult> {
  const discovery = await discoverLcuCredentials()
  const credentials = discovery.credentials
  if (!credentials) return { status: 0, data: null, error: '拿不到 LCU 凭据' }
  try {
    const { api } = createLcuClient({
      appPort: credentials.appPort,
      remotingAuthToken: credentials.remotingAuthToken
    })
    return { status: 200, data: await run(api) }
  } catch (error) {
    return { status: statusOf(error), data: null, error: error instanceof Error ? error.message : String(error) }
  }
}

export function fetchCurrentSummonerMatches(): Promise<LcuReadResult> {
  return withApi(async (api) => (await api.matchHistory.getCurrentSummonerMatchHistory()).data)
}

export function fetchSummonerMatches(puuid: string, begIndex: number, endIndex: number): Promise<LcuReadResult> {
  return withApi(async (api) => (await api.matchHistory.getMatchHistory(puuid, begIndex, endIndex)).data)
}

export function fetchGameDetail(gameId: number): Promise<LcuReadResult> {
  return withApi(async (api) => (await api.matchHistory.getGame(gameId)).data)
}

export function fetchGameTimeline(gameId: number): Promise<LcuReadResult> {
  return withApi(async (api) => (await api.matchHistory.getTimeline(gameId)).data)
}
