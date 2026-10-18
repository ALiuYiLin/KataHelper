/**
 * 对局详情的加载器：一局的全部 GET（详情 / 时间线 / 段位 / 装备表）。
 *
 * 从 `useMatchDetail.ts` 抽出来的第八层（原来约 130 行）。
 *
 * 全是**只读 GET**：
 * - `getGameDetails(gameId)` → 10 人 + 队伍统计
 * - `GET /lol-match-history/v1/game-timelines/{gameId}` → 每分钟帧
 * - `getBulkTiers(summonerIds, ['RANKED_SOLO_5x5'])` → 10 人段位
 * - `getLcuItems()` → 装备中文名与金币（870 条，进程内缓存一次）
 *
 * 首次加载**不在这里**（页面会在自动连接完成前 mount，appPort 还是 null）——
 * 交给页面的 `useConnectedEffect(reload)`；这里只做「已连接时换局重载」。
 */
import { ref, watch, type Ref } from 'vue'
import { getBulkTiers, getGameDetails, getLcuItems } from '@renderer/api'
import { useSummonerStore } from '@renderer/store/summoner'
import type { LcuItem } from '@renderer/types/lcu'
import type { Game } from '@renderer/types/match'
import { lcuGet } from '@renderer/utils'
import { useConnection } from '@renderer/utils/connection'
import { rankLabel } from '@renderer/utils/rank'
import type { GameTimeline } from './types'
import { ROMAN } from './detailFormat'

/** 装备表只拉一次（870 条），组件卸载不清 */
let itemCache: LcuItem[] | null = null

export interface UseMatchLoaderOptions {
  gameId: Ref<number>
}

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
export function useMatchLoader(options: UseMatchLoaderOptions) {
  const summoner = useSummonerStore()
  const { connected } = useConnection()

  const game = ref<Game | null>(null)
  const timeline = ref<GameTimeline | null>(null)
  const loading = ref(true)
  const error = ref('')
  const rankBySummonerId = ref<Map<number, string>>(new Map())
  const items = ref<LcuItem[]>(itemCache ?? [])

  async function fetchRanks(detail: Game): Promise<Map<number, string>> {
    const map = new Map<number, string>()
    const ids = (detail.participantIdentities ?? [])
      .map((identity) => identity.player?.summonerId)
      .filter((value): value is number => Boolean(value))
    if (!ids.length) return map
    const rows = await getBulkTiers(ids, ['RANKED_SOLO_5x5'])
    for (const row of rows ?? []) {
      const entry = row.achievedTiers?.[0]
      if (!entry) continue
      // LCU 的 division 是数字 1-4，rankLabel 要 'II' 这种
      map.set(row.summonerId, rankLabel(entry.tier, ROMAN[entry.division] ?? ''))
    }
    return map
  }

  async function ensureItems(): Promise<void> {
    if (itemCache) {
      items.value = itemCache
      return
    }
    try {
      itemCache = (await getLcuItems()) ?? []
    } catch {
      itemCache = []
    }
    items.value = itemCache
  }

  async function load(): Promise<void> {
    const id = options.gameId.value
    if (!id) {
      loading.value = false
      error.value = '路由里没有 gameId'
      return
    }
    loading.value = true
    error.value = ''
    game.value = null
    timeline.value = null
    rankBySummonerId.value = new Map()

    // 召唤师资料（拿 puuid 判断「我」是哪一份）和详情一起拉
    const [detail] = await Promise.allSettled([getGameDetails<Game>(id), summoner.load()])
    if (detail.status === 'rejected') {
      error.value = detail.reason instanceof Error ? detail.reason.message : String(detail.reason)
      loading.value = false
      return
    }
    game.value = detail.value

    const [timelineResult, ranks, itemResult] = await Promise.allSettled([
      lcuGet<GameTimeline>(`/lol-match-history/v1/game-timelines/${id}`),
      fetchRanks(detail.value),
      ensureItems()
    ])
    if (
      timelineResult.status === 'fulfilled' &&
      timelineResult.value.ok &&
      timelineResult.value.data
    ) {
      timeline.value = timelineResult.value.data
    }
    if (ranks.status === 'fulfilled') rankBySummonerId.value = ranks.value
    if (itemResult.status === 'rejected') items.value = []

    loading.value = false
  }

  /**
   * 路由参数换成另一局时重新拉；**首次加载不在这里**。
   *
   * 删掉手动连接页之后，页面会在自动连接完成**之前**就 mount，这时 `appPort` 还是 null，
   * 请求只会白跑一次且不会重试。所以首次拉取交给页面的 `useConnectedEffect(reload)`
   * （见 index.vue），这里只负责「已经连上时的路由切换」。
   */
  watch(options.gameId, () => {
    if (connected.value) void load()
  })

  return { game, timeline, loading, error, rankBySummonerId, items, load }
}
