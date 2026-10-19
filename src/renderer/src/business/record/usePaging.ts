/**
 * 战绩页分页（设计稿 MatchHeader 的 PageSize / Pager + 队列下拉）。
 *
 * 我自己的对局走 `recordStore` 的 page / pageRange（`updateRecentMatches()` 用它们算
 * begIndex/endIndex），他人模式走页面自己的 `otherPage` / `otherPageRange`。
 * 这里只做「UI 状态 + 两边分发」，不自己拉数据。
 */
import { computed, ref, type ComputedRef, type Ref } from 'vue'
import { useRecordStore } from '@renderer/store/record'
import { isNonRecordGame } from '@renderer/utils/recordFilter'
import type { SegmentOption } from '@renderer/components/ui/types'

export interface UsePagingOptions {
  /** 是否在看别人 */
  viewingOther: ComputedRef<boolean>
  /** 队列筛选（工具栏下拉的值） */
  filter: Ref<string | number>
  /** 队列下拉选项 */
  filters: SegmentOption[]
  /** 筛选后的对局数（决定总页数下限） */
  loadedCount: ComputedRef<number>
  /** 他人模式：列表 / 页码 / 每页 */
  otherMatches: Ref<Array<{ gameId?: number }>>
  otherPage: Ref<number>
  otherPageRange: Ref<number>
  /** 他人模式换页后重新拉列表 */
  loadOtherMatches: () => Promise<void>
  /** 清掉展开态 */
  resetExpanded: () => void
}

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
export function usePaging(options: UsePagingOptions) {
  const recordStore = useRecordStore()

  /* Header 的两个下拉（设计稿 MatchHeader 的 QueueSel / PageSize） */
  const queueOpen = ref(false)
  const sizeOpen = ref(false)

  const queueLabel = computed(() => {
    const hit = options.filters.find((option) => option.value === options.filter.value)
    return hit && hit.value === 'all' ? '全部队列' : (hit?.label ?? '全部队列')
  })

  const PAGE_SIZE_OPTIONS: SegmentOption[] = [
    { label: '20', value: 20 },
    { label: '50', value: 50 },
    { label: '100', value: 100 }
  ]

  /** 当前页码（两种模式各自一份） */
  const currentPage = computed(() =>
    options.viewingOther.value ? options.otherPage.value : recordStore.page
  )
  /** 每页条数 */
  const pageSize = computed(() =>
    options.viewingOther.value ? options.otherPageRange.value : recordStore.pageRange || 20
  )
  /** 总页数：LCU 的 product 里带 gameCount（该账号近期的总场次） */
  const totalGames = computed(() => {
    // 训练模式 / 教程局不进战绩（见 utils/recordFilter），总场次也要相应扣掉
    const all = recordStore.recentMatches?.games?.games ?? []
    const excluded = all.filter((game) => isNonRecordGame(game)).length
    const count = options.viewingOther.value
      ? options.otherMatches.value.filter((game) => !isNonRecordGame(game)).length
      : Math.max(0, (recordStore.recentMatches?.games?.gameCount ?? 0) - excluded)
    return Math.max(count, options.loadedCount.value)
  })
  const totalPages = computed(() => Math.max(1, Math.ceil(totalGames.value / pageSize.value)))

  function pickQueue(value: string | number): void {
    options.filter.value = value
    queueOpen.value = false
  }

  async function changePageSize(value: string | number): Promise<void> {
    const size = Number(value) || 20
    options.resetExpanded()
    if (options.viewingOther.value) {
      options.otherPageRange.value = size
      options.otherPage.value = 1
      await options.loadOtherMatches()
    } else {
      recordStore.pageRange = size
      recordStore.page = 1
      await recordStore.updateRecentMatches()
    }
  }

  function pickPageSize(value: string | number): void {
    sizeOpen.value = false
    void changePageSize(value)
  }

  async function goPage(next: number): Promise<void> {
    const target = Math.min(Math.max(1, next), totalPages.value)
    if (target === currentPage.value) return
    options.resetExpanded()
    if (options.viewingOther.value) {
      options.otherPage.value = target
      await options.loadOtherMatches()
    } else {
      recordStore.page = target
      await recordStore.updateRecentMatches()
    }
  }

  return {
    queueOpen,
    sizeOpen,
    queueLabel,
    PAGE_SIZE_OPTIONS,
    currentPage,
    pageSize,
    totalGames,
    totalPages,
    pickQueue,
    pickPageSize,
    changePageSize,
    goPage
  }
}
