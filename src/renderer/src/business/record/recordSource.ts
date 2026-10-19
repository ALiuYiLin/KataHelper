/**
 * 战绩列表的数据源选择：**SGP 优先，LCU 兜底**（对齐 League Akari 的做法）。
 *
 * SGP 的优势：一次请求拿整页，每局自带 10 人完整 stats → 列表行不需要再查详情。
 * LCU 的价值：本地接口，只要客户端登录就能用；SGP 可能缺失（老对局/跨区/限流）。
 *
 * 因此这里的策略是「先试 SGP，失败或空就退回 LCU」，并把最近一次失败记下来，
 * 短时间内不再重试 SGP（避免每次翻页都白等一个 ~500ms 的超时/错误）。
 */
import { ref } from 'vue'
import type { Game } from '@renderer/types/match'
import { useConfigStore } from '@renderer/store/config'
import { sgpJsonToLcuGame, type SgpSummaryJson } from '@renderer/utils/sgpGameAdapter'

export type RecordSource = 'sgp' | 'lcu'

/** SGP 最近一次失败（用于短暂熔断，避免反复白试） */
const sgpFailureAt = ref(0)
/** 熔断窗口：失败后 30 秒内直接走 LCU */
const SGP_FAILURE_COOLDOWN_MS = 30_000

export interface RecordPageResult {
  games: Game[]
  gameCount: number
  source: RecordSource
  /** SGP 失败原因（source = lcu 且曾经试过 SGP 时才有） */
  sgpError?: string
}

function sgpContext(): {
  appPort: string
  remotingAuthToken: string
  platformId?: string
} | null {
  const configStore = useConfigStore()
  const appPort = configStore.appPort.value ?? ''
  const token = configStore.remotingAuthToken.value ?? ''
  if (!appPort || !token) return null
  return { appPort, remotingAuthToken: token, platformId: configStore.platformId.value || undefined }
}

/** SGP 当前是否值得尝试（有凭据 + 不在熔断窗口） */
export function isSgpAvailable(): boolean {
  if (!sgpContext()) return false
  return Date.now() - sgpFailureAt.value > SGP_FAILURE_COOLDOWN_MS
}

/** 显式标记 SGP 失败（例如别处调用返回了 503） */
export function markSgpFailure(): void {
  sgpFailureAt.value = Date.now()
}

/**
 * 拉一页对局：先试 SGP，失败/为空则回退 LCU。
 *
 * @param puuid 目标玩家（自己或别人）
 * @param begIndex 起始序号
 * @param endIndex 结束序号（含）；SGP 用 count = endIndex - begIndex + 1
 */
export async function fetchRecordPage(
  puuid: string,
  begIndex: number,
  endIndex: number,
  fallback: () => Promise<{ games: Game[]; gameCount: number }>
): Promise<RecordPageResult> {
  const count = Math.max(1, endIndex - begIndex + 1)
  const ctx = sgpContext()
  let sgpError: string | undefined

  if (ctx && isSgpAvailable()) {
    try {
      const result = await window.api.sgpMatchList(puuid, begIndex, count, ctx)
      const raw = Array.isArray(result?.games) ? (result.games as SgpSummaryJson[]) : []
      const games = raw.filter((json) => Number(json?.gameId) > 0).map((json) => sgpJsonToLcuGame(json))
      if (games.length) {
        return { games, gameCount: result.gameCount || games.length, source: 'sgp' }
      }
      sgpError = result?.error ?? 'SGP 没有这一页的对局'
      markSgpFailure()
    } catch (error) {
      sgpError = error instanceof Error ? error.message : String(error)
      markSgpFailure()
    }
  }

  const page = await fallback()
  return { ...page, source: 'lcu', sgpError }
}
