/**
 * 当前召唤师：走移植的 `LeagueClientHttpApiAxiosHelper.summoner.getCurrentSummoner()`。
 *
 * 返回原样结构（`SummonerInfo`），字段名与 LCU 一致：
 * `gameName` / `tagLine` / `summonerLevel` / `profileIconId` / `puuid` / `summonerId` …
 */
import { discoverLcuCredentials } from './credentials'
import { createLcuClient } from './client'

export async function fetchCurrentSummoner(): Promise<{ summoner: unknown; error?: string }> {
  const discovery = await discoverLcuCredentials()
  const credentials = discovery.credentials
  if (!credentials) return { summoner: null, error: '拿不到 LCU 凭据' }
  try {
    const { api } = createLcuClient({
      appPort: credentials.appPort,
      remotingAuthToken: credentials.remotingAuthToken
    })
    const response = await api.summoner.getCurrentSummoner()
    return { summoner: response.data }
  } catch (error) {
    return { summoner: null, error: error instanceof Error ? error.message : String(error) }
  }
}
