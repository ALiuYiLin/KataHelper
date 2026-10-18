/**
 * 用移植的端点类读两个最常用的 LCU 状态：当前召唤师 + 对局阶段。
 *
 * 这是第 5 步的「接线验证点」：证明移植过来的 `LeagueClientHttpApiAxiosHelper`
 * 能在我们的凭据上跑通（后续再把 `renderer/api/*.ts` 逐个换过来）。
 */
import { discoverLcuCredentials } from './credentials'
import { createLcuClient } from './client'

export interface LcuProbeResult {
  summoner: {
    gameName?: string
    tagLine?: string
    summonerLevel?: number
    profileIconId?: number
  } | null
  phase: string | null
  credentials: { appPort?: string; source?: string } | null
  error?: string
}

export async function probeLcu(): Promise<LcuProbeResult> {
  const discovery = await discoverLcuCredentials()
  const credentials = discovery.credentials
  if (!credentials) {
    return { summoner: null, phase: null, credentials: null, error: '拿不到 LCU 凭据' }
  }
  try {
    const { api } = createLcuClient({
      appPort: credentials.appPort,
      remotingAuthToken: credentials.remotingAuthToken
    })
    const [summonerResponse, phaseResponse] = await Promise.all([
      api.summoner.getCurrentSummoner(),
      api.gameflow.getPhase()
    ])
    const summoner = summonerResponse.data as {
      gameName?: string
      tagLine?: string
      summonerLevel?: number
      profileIconId?: number
    }
    return {
      summoner: {
        gameName: summoner?.gameName,
        tagLine: summoner?.tagLine,
        summonerLevel: summoner?.summonerLevel,
        profileIconId: summoner?.profileIconId
      },
      phase: String(phaseResponse.data ?? ''),
      credentials: { appPort: credentials.appPort, source: credentials.source }
    }
  } catch (error) {
    return {
      summoner: null,
      phase: null,
      credentials: { appPort: credentials.appPort, source: credentials.source },
      error: error instanceof Error ? error.message : String(error)
    }
  }
}
