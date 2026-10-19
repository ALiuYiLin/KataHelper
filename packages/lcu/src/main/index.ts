import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'

import type { PackageMainContext } from '@10coding/kata-core/main'

import { METHODS, NS, type LcuContract } from '../contract.js'
import { fetchChampSelect } from './champSelect.js'
import { fetchGameflowPhase } from './gameflow.js'
import { fetchGameDetail, fetchGameTimeline, fetchSummonerMatches } from './matchHistory.js'
import { fetchCurrentSummonerMatches } from './matchHistory.js'
import { lcuGetRaw } from './raw.js'
import { configureLcu, type LcuRuntime } from './runtime.js'
import { fetchCurrentSummoner } from './summoner.js'
import { lcuWrite } from './write.js'

/* 传输层本身也给 app 用：SGP 要凭据、调试面板要状态、其它包要 createLcuClient */
export { createLcuClient } from './client.js'
export type { LcuClientOptions } from './client.js'
export {
  discoverLcuCredentials,
  extractFromText
} from './credentials.js'
export type {
  LcuCredentialSource,
  LcuCredentials,
  LcuDiscoveryResult
} from './credentials.js'
export { isElevated, relaunchAsAdmin } from './elevation.js'
export { candidateInstallDirs } from './installDir.js'
export type * from '../contract.js'

/**
 * 注册 LCU 包的 10 个方法。
 *
 * 渲染层只能拿到端点结果，**拿不到 token / 端口**——token 始终留在主进程。
 */
export function registerLcu(ctx: PackageMainContext, runtime: LcuRuntime): void {
  configureLcu(runtime)

  ctx.handle<LcuContract>(NS, METHODS, {
    get: (path, params) => lcuGetRaw(path, params),
    write: (method, path, body) => lcuWrite(method, path, body),
    summoner: () => fetchCurrentSummoner(),
    gameflow: () => fetchGameflowPhase(),
    champSelect: (kind) => fetchChampSelect(kind),
    matchesCurrent: () => fetchCurrentSummonerMatches(),
    matches: (puuid, begIndex, endIndex) => fetchSummonerMatches(puuid, begIndex, endIndex),
    gameDetail: (gameId) => fetchGameDetail(gameId),
    gameTimeline: (gameId) => fetchGameTimeline(gameId),
    pickPath: async () => {
      const chosen = await runtime.pickInstallDir()
      if (!chosen) return null
      try {
        await writeFile(
          join(runtime.userDataPath(), 'lcu-path.json'),
          JSON.stringify({ path: chosen }, null, 2),
          'utf8'
        )
      } catch {
        // 存不下也返回：至少这一次能拿它去发现凭据
      }
      return chosen
    }
  })
}
