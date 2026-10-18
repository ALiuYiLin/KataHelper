/**
 * 采集模式（设计稿 `zRdg0`）：用 SGP 一次扫 100 场、最多 12 页，
 * 把某个英雄/某个队列的历史一次拉出来，再做客户端分页。
 *
 * 从 `views/record/index.vue` 抽出来（原来约 110 行）。页面负责 LCU 常规页，
 * 这里只负责「采集状态机 + 客户端分页 + 采集模式下的可见列表」。
 */
import { computed, ref, watch, type Ref } from 'vue'
import { sgpGetMatchHistorySummary } from '@renderer/api'
import { sgpGamesToLcu } from '@renderer/utils/sgp-game'
import type { SgpGameSummary } from '@renderer/types/sgp'
import type { Game } from '@renderer/types/match'
import type { MatchRowData } from '@renderer/components/ui/types'

const SGP_PAGE_SIZE = 100
const COLLECT_MAX_PAGES = 12
/** 采集模式下客户端分页的页大小 */
const COLLECT_PAGE_SIZE = 100

export interface UseCollectOptions {
  /**
   * 采集结果（**页面持有**）：`games` computed 要靠它决定用哪批数据，
   * 如果由本组合式函数创建就会和 `games` 形成循环。
   */
  collectedGames: Ref<Game[] | null>
  /** 被查看的人 */
  viewerPuuid: Ref<string>
  /** 筛选后的列表（命中数 / 分页都基于它） */
  filteredGames: Ref<Game[]>
  /** 行映射结果（采集模式下要跟着切片） */
  matchRows: Ref<MatchRowData[]>
  /** 队列筛选（变化时回到第 1 页） */
  filter: Ref<string | number>
  /** 他人模式的跨区服务器（腾讯服是 TENCENT_<platform>） */
  otherPlatformId: Ref<string>
  /** 「回常规页」时让页面重新拉第一页 */
  onBackToNormal: () => Promise<void>
  /** 清掉展开态（由页面持有） */
  onResetExpanded?: () => void
}

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
export function useCollect(options: UseCollectOptions) {
  const collectedGames = options.collectedGames
  const collecting = ref(false)
  const collectPages = ref(0)
  const collectScanned = ref(0)
  const collectError = ref('')
  /** 每次开始采集递增；异步回来的旧批次发现代际不一致就丢弃 */
  let collectToken = 0

  /** 命中数 = 当前筛选条件下这批采集结果里有几场 */
  const collectHits = computed(() => options.filteredGames.value.length)

  const collectPage = ref(1)
  const collectPageCount = computed(() =>
    Math.max(1, Math.ceil(options.filteredGames.value.length / COLLECT_PAGE_SIZE))
  )
  /** 采集模式下当前页的 100 场；常规模式就是全部 20 场 */
  const collectPageStart = computed(() => (collectPage.value - 1) * COLLECT_PAGE_SIZE)

  const visibleGames = computed(() => {
    if (!collectedGames.value) return options.filteredGames.value
    return options.filteredGames.value.slice(
      collectPageStart.value,
      collectPageStart.value + COLLECT_PAGE_SIZE
    )
  })

  const visibleRows = computed(() => {
    if (!collectedGames.value) return options.matchRows.value
    return options.matchRows.value.slice(
      collectPageStart.value,
      collectPageStart.value + COLLECT_PAGE_SIZE
    )
  })

  /** 筛选变化后回到第一页（否则可能停在一个空页） */
  watch(options.filter, () => {
    collectPage.value = 1
  })

  async function startCollect(): Promise<void> {
    if (collecting.value) return
    const puuid = options.viewerPuuid.value
    if (!puuid) {
      collectError.value = '还没拿到召唤师 puuid，无法采集'
      return
    }
    const token = ++collectToken
    collecting.value = true
    collectError.value = ''
    collectPages.value = 0
    collectScanned.value = 0
    collectedGames.value = []

    try {
      for (let page = 0; page < COLLECT_MAX_PAGES; page++) {
        if (token !== collectToken) return
        const result = await sgpGetMatchHistorySummary<{ games?: unknown[] }>(puuid, {
          startIndex: page * SGP_PAGE_SIZE,
          count: SGP_PAGE_SIZE,
          // 他人模式且跨区时才要显式给服务器（腾讯服是 TENCENT_<platform>）
          sgpServerId: options.otherPlatformId.value
            ? `TENCENT_${options.otherPlatformId.value}`
            : undefined
        })
        if (token !== collectToken) return
        if (result.status !== 200 || !Array.isArray(result.data?.games)) {
          collectError.value =
            result.error ||
            `SGP 返回 ${result.status}，采集停止（已拿到的 ${collectScanned.value} 场仍可看）`
          return
        }
        const batch = sgpGamesToLcu(result.data.games as SgpGameSummary[])
        if (!batch.length) return // 翻到头了
        collectedGames.value = [...(collectedGames.value ?? []), ...batch]
        collectPages.value = page + 1
        collectScanned.value += batch.length
        if (batch.length < SGP_PAGE_SIZE) return
      }
    } catch (error) {
      collectError.value = (error as Error).message
    } finally {
      if (token === collectToken) collecting.value = false
    }
  }

  /** 中止：只停循环，已经采到的仍留在列表里 */
  function stopCollect(): void {
    collectToken += 1
    collecting.value = false
  }

  /** 回常规页：丢掉采集结果，重新拉 LCU 的第一页 */
  async function backToNormal(): Promise<void> {
    collectToken += 1
    collecting.value = false
    collectedGames.value = null
    collectPages.value = 0
    collectScanned.value = 0
    collectError.value = ''
    options.onResetExpanded?.()
    await options.onBackToNormal()
  }

  return {
    collectedGames,
    collecting,
    collectPages,
    collectScanned,
    collectError,
    collectHits,
    collectPage,
    collectPageCount,
    visibleGames,
    visibleRows,
    startCollect,
    stopCollect,
    backToNormal
  }
}
