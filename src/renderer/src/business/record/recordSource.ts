/**
 * 战绩列表的数据源选择：**SGP 优先，LCU 兜底**（对齐 League Akari 的做法）。
 *
 * SGP 的优势：一次请求拿整页，每局自带 10 人完整 stats → 列表行不需要再查详情。
 * LCU 的价值：本地接口，只要客户端登录就能用；SGP 可能缺失（老对局/跨区/限流）。
 *
 * SGP 的列表接口有 `tag` / `tagsQueryType`，但那是**包含式**筛选
 * （`ranked` / `normal` / `q_{queueId}`），没法「排除训练模式」。
 * 所以这里做**超量拉取再过滤**：凑够「需要条数」为止（有上限，避免无限翻页）。
 */
import { ref } from 'vue'
import type { Game } from '@renderer/types/match'
import { useConfigStore } from '@renderer/store/config'
import { sgpJsonToLcuGame, type SgpSummaryJson } from '@renderer/utils/sgpGameAdapter'
import { isNonRecordGame } from '@renderer/utils/recordFilter'

export type RecordSource = 'sgp' | 'lcu'

/** SGP 最近一次失败（用于短暂熔断，避免反复白试） */
const sgpFailureAt = ref(0)
/** 熔断窗口：失败后 30 秒内直接走 LCU */
const SGP_FAILURE_COOLDOWN_MS = 30_000
/** 单次向服务端请求的条数（兜底路径用） */
const BATCH = 20
/** 第一页在 need 之上多要多少（抵消训练模式被过滤掉的缺口） */
const FIRST_PAGE_EXTRA = 8
/** 最多翻几页（防止「全是训练模式」时一直拉） */
const MAX_PAGES = 3

export interface RecordPageResult {
  games: Game[]
  gameCount: number
  source: RecordSource
  /** SGP 失败原因（source = lcu 且曾经试过 SGP 时才有） */
  sgpError?: string
}

export interface FallbackPage {
  games: Game[]
  gameCount: number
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

function dedupe(games: Game[]): Game[] {
  const seen = new Set<number>()
  return games.filter((game) => {
    if (!game.gameId || seen.has(game.gameId)) return false
    seen.add(game.gameId)
    return true
  })
}

/**
 * 拉一页对局：先试 SGP（超量拉取 + 过滤训练模式），失败/为空则回退 LCU。
 *
 * @param puuid 目标玩家（自己或别人）
 * @param begIndex 起始序号（过滤后的语义）
 * @param endIndex 结束序号（含）
 * @param fallback LCU 兜底：给它原始区间，返回这一段的原始对局
 */
export async function fetchRecordPage(
  puuid: string,
  begIndex: number,
  endIndex: number,
  fallback: (from: number, to: number) => Promise<FallbackPage>
): Promise<RecordPageResult> {
  const need = Math.max(1, endIndex - begIndex + 1)
  const ctx = sgpContext()
  let sgpError: string | undefined

  if (ctx && isSgpAvailable()) {
    try {
      const collected: Game[] = []
      let cursor = 0
      let pages = 0
      let available = 0 // 仅用于调试：累计原始条数
      while (collected.length < need && pages < MAX_PAGES) {
        // 第一页多要一点：训练模式会被过滤掉，一次多拿通常就能凑够 need
        const want = pages === 0 ? Math.min(need + FIRST_PAGE_EXTRA, 50) : Math.max(1, need - collected.length)
        const result = await window.api.sgpMatchList(puuid, cursor, want, ctx)
        const raw = Array.isArray(result?.games) ? (result.games as SgpSummaryJson[]) : []
        if (!raw.length) {
          if (pages === 0) sgpError = result?.error ?? 'SGP 没有这一页的对局'
          break
        }
        available += raw.length
        cursor += raw.length
        pages += 1
        const mapped = raw
          .filter((json) => Number(json?.gameId) > 0)
          .map((json) => sgpJsonToLcuGame(json))
          // 训练模式 / 教程不进战绩（SGP 也返回它们，只能本地过滤）
          .filter((game) => !isNonRecordGame(game))
        collected.push(...mapped)
        if (raw.length < want) break
      }
      const games = dedupe(collected).slice(0, need)
      if (games.length) {
        // 「共 N 场」用 LCU 的总数（SGP 不给总场次，而 LCU 现在只要 ~15ms）；
        // 拿不到就退回已加载条数，避免把「超量拉取的原始条数」当成总数（会显示 40）
        let total = games.length
        try {
          const meta = await fallback(0, 0)
          if (meta.gameCount > 0) total = meta.gameCount
        } catch {
          // 忽略：总数只是展示
        }
        return { games, gameCount: Math.max(games.length, total), source: 'sgp' }
      }
      markSgpFailure()
    } catch (error) {
      sgpError = error instanceof Error ? error.message : String(error)
      markSgpFailure()
    }
  }

  // 兜底：LCU 同样「多取再筛」，否则过滤掉训练模式后又会不足 need 条
  const collected: Game[] = []
  let from = 0
  let pages = 0
  let available = 0
  while (collected.length < need && pages < MAX_PAGES) {
    const page = await fallback(from, from + BATCH - 1)
    const raw = page.games ?? []
    if (!raw.length) break
    available += raw.length
    from += raw.length
    pages += 1
    collected.push(...raw.filter((game) => !isNonRecordGame(game)))
    if (raw.length < BATCH) break
  }
  const games = dedupe(collected).slice(0, need)
  return { games, gameCount: Math.max(games.length, available), source: 'lcu', sgpError }
}
