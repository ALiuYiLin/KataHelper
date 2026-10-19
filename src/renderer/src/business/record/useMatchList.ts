/**
 * 战绩列表的「数据侧」：筛选条件、筛选结果、对局详情缓存。
 *
 * 从 `views/record/index.vue` 抽出来（原来约 200 行）。
 * 页面负责「加载对局」（LCU/SGP）与「分页」，这里只负责**从对局列表里筛出要显示的那些**
 * 以及**按需拉全 10 人详情**（伤害占比 / roster / 战绩标签都要用到）。
 */
import { computed, ref, type Ref, type ComputedRef } from 'vue'
import { getGameDetails } from '@renderer/api'
import { useChampionStore } from '@renderer/store/champion'
import type { Game, Participant } from '@renderer/types/match'

/** 同时最多几个详情请求（20 局一次性并发会打爆 LCU） */
// LCU 的对局详情单次实测 ~1.4s（118 字段 × 10 人），4 路并行时 13 局要 ~5s；
// 提到 8 路能把首屏拉到 ~2s（本地接口，不需要担心限流）
const DETAIL_CONCURRENCY = 8

export interface UseMatchListOptions {
  /** 全部对局（自己或他人） */
  games: ComputedRef<Game[]>
  /** 当前查看的召唤师 puuid */
  viewerPuuid: Ref<string>
  /** 队列筛选（工具栏的下拉），与结果/英雄筛选叠加 */
  filter: Ref<string | number>
}

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
export function useMatchList(options: UseMatchListOptions) {
  const championStore = useChampionStore()

  /* ---------------- 筛选 ---------------- */

  const resultFilter = ref<'all' | 'win' | 'lose'>('all')
  const championFilter = ref<number>(0)
  const filterOpen = ref(false)

  /** 某一局里「被查看的那个人」对应的 participant（列表接口只返回他自己那一份） */
  function myParticipantOf(game: Game): Participant | undefined {
    const puuid = options.viewerPuuid.value
    const identity = (game.participantIdentities ?? []).find((item) => item.player?.puuid === puuid)
    if (!identity) {
      // 兜底：列表接口通常只给一条 participant，直接用它
      return (game.participants ?? [])[0]
    }
    return (game.participants ?? []).find((item) => item.participantId === identity.participantId)
  }

  /** 某一局里我自己的胜负与英雄 */
  function myResultOf(game: Game): { win: boolean; championId: number } | null {
    const me = myParticipantOf(game)
    if (!me) return null
    return { win: Boolean(me.stats?.win), championId: Number(me.championId ?? 0) }
  }

  /** 当前列表里出现过的英雄（用来做英雄筛选的下拉） */
  const championOptions = computed(() => {
    const seen = new Map<number, string>()
    for (const game of options.games.value) {
      const me = myParticipantOf(game)
      if (!me?.championId || seen.has(me.championId)) continue
      const champions = (championStore.champions ?? {}) as Record<
        string,
        { key: string; name: string }
      >
      const hit = Object.values(champions).find(
        (item) => String(item.key) === String(me.championId)
      )
      seen.set(me.championId, hit?.name ?? `英雄 ${me.championId}`)
    }
    return [...seen.entries()].map(([id, name]) => ({ id, name }))
  })

  const activeFilterCount = computed(
    () => (resultFilter.value === 'all' ? 0 : 1) + (championFilter.value ? 1 : 0)
  )

  function clearFilters(): void {
    resultFilter.value = 'all'
    championFilter.value = 0
  }

  /** 队列 + 结果 + 英雄，三层叠加的最终列表 */
  const filteredGames = computed<Game[]>(() => {
    let list = options.games.value
    if (options.filter.value !== 'all') {
      list = list.filter((game) => game.queueId === options.filter.value)
    }
    if (resultFilter.value !== 'all') {
      list = list.filter((game) => {
        const mine = myResultOf(game)
        return mine ? mine.win === (resultFilter.value === 'win') : false
      })
    }
    if (championFilter.value) {
      list = list.filter((game) => myResultOf(game)?.championId === championFilter.value)
    }
    return list
  })

  /* ---------------- 详情缓存 ---------------- */

  /** gameId → 全场详情（拉失败的不进缓存，之后重试还能补上） */
  const gameDetailCache = ref<Map<number, Game>>(new Map())
  /** 已经发起过请求的 gameId，避免重复请求 */
  const detailRequested = new Set<number>()
  /** 详情缓存版本号：`Map` 原地 set 也会变，但显式版本号让依赖关系更清楚 */
  const detailVersion = ref(0)

  /** 并发拉取对局详情（失败只跳过，不影响其它局） */
  async function ensureGameDetails(gameIds: number[]): Promise<void> {
    const queue = [...new Set(gameIds)].filter((gameId) => {
      if (!gameId || gameDetailCache.value.has(gameId)) return false
      if (detailRequested.has(gameId)) return false
      detailRequested.add(gameId)
      return true
    })
    if (!queue.length) return
    let cursor = 0
    const worker = async (): Promise<void> => {
      while (cursor < queue.length) {
        const gameId = queue[cursor++]
        try {
          const detail = await getGameDetails<Game>(gameId)
          if (detail?.participants?.length) {
            gameDetailCache.value.set(gameId, detail)
          } else {
            detailRequested.delete(gameId) // 没拿到有效数据，允许下次重试
          }
        } catch {
          detailRequested.delete(gameId)
        }
        detailVersion.value += 1
      }
    }
    await Promise.all(
      Array.from({ length: Math.min(DETAIL_CONCURRENCY, queue.length) }, () => worker())
    )
  }

  /** 展开/收起某一局的详情 */
  const expandedGameId = ref<number | null>(null)
  function toggleDetail(gameId?: number): void {
    if (!gameId) return
    expandedGameId.value = expandedGameId.value === gameId ? null : gameId
  }

  return {
    resultFilter,
    championFilter,
    filterOpen,
    championOptions,
    activeFilterCount,
    clearFilters,
    filteredGames,
    myParticipantOf,
    myResultOf,
    gameDetailCache,
    detailVersion,
    ensureGameDetails,
    expandedGameId,
    toggleDetail
  }
}
