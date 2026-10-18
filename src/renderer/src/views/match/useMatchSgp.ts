/**
 * 对局详情的 SGP 数据层：按需拉 DETAILS / SUMMARY，并把事件流整理成
 * 技能加点顺序、先满顺序、购买时间、出装顺序。
 *
 * 从 `useMatchDetail.ts` 抽出来（原来约 250 行）。SGP 只在这些 tab 用到，
 * 所以和 LCU 主体数据分开加载：没点「时间线/构建/详尽」就不会发请求。
 */
import { computed, ref, type Ref } from 'vue'
import { sgpGetGameDetails, sgpGetGameSummary } from '@renderer/api'
import { getItemIconUrl } from '@renderer/store'
import type { LcuItem } from '@renderer/types/lcu'
import type { Participant } from '@renderer/types/match'
import type { SgpEvent, SgpGameDetails } from '@renderer/types/sgp'
import { formatDuration } from '@renderer/utils/format'
import type { BuildStep } from './types'

const SKILL_KEYS = ['Q', 'W', 'E', 'R']

export interface UseMatchSgpOptions {
  gameId: Ref<number>
  /** 全场 10 人（出装顺序要用 stats 里的 6 件 + 饰品） */
  participants: Ref<Participant[]>
  /** itemId → 装备（中文名 / 总价） */
  itemById: Ref<Map<number, LcuItem>>
}

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
export function useMatchSgp(options: UseMatchSgpOptions) {
  const sgpDetail = ref<SgpGameDetails | null>(null)
  const sgpLoading = ref(false)
  const sgpError = ref('')
  /** 拉到没有（构建 tab / 时间线的伤害曲线都看这个） */
  const sgpReady = computed(() => Boolean(sgpDetail.value))

  /**
   * SGP 的 **SUMMARY**（一局约 100~550 KB）：`challenges`（121 项）/ `missions` / `PlayerBehavior`
   * 这些只有它带，「详尽」表的 200 多项大部分靠它。
   * 注意别和 DETAILS 搞混：DETAILS 才有 SKILL_LEVEL_UP / ITEM_PURCHASED / 每分钟伤害。
   */
  const sgpSummary = ref<{ json: { participants: Record<string, unknown>[] } } | null>(null)
  const sgpSummaryLoading = ref(false)

  async function loadSgpSummary(): Promise<void> {
    if (sgpSummary.value || sgpSummaryLoading.value) return
    const id = options.gameId.value
    if (!id) return
    sgpSummaryLoading.value = true
    try {
      const result = await sgpGetGameSummary<{ json: { participants: Record<string, unknown>[] } }>(
        id
      )
      if (result.status === 200 && result.data?.json?.participants?.length) {
        sgpSummary.value = result.data
      }
    } catch {
      // 拉不到就算了：详尽表只用 LCU 的 stats，缺的字段显示 —
    } finally {
      sgpSummaryLoading.value = false
    }
  }

  async function loadSgp(): Promise<void> {
    if (sgpDetail.value || sgpLoading.value) return
    const id = options.gameId.value
    if (!id) return
    sgpLoading.value = true
    sgpError.value = ''
    try {
      const result = await sgpGetGameDetails<SgpGameDetails>(id)
      if (result.status === 200 && result.data?.json?.frames?.length) {
        sgpDetail.value = result.data
      } else {
        sgpError.value =
          result.error ||
          `SGP 没有这一局的详情（HTTP ${result.status}）—— 老对局或跨区对局可能不在 SGP 里`
      }
    } catch (error) {
      sgpError.value = (error as Error).message
    } finally {
      sgpLoading.value = false
    }
  }

  /** 所有帧的事件按时间摊平（实测一局 1000+ 个） */
  const sgpEvents = computed<SgpEvent[]>(() => {
    const frames = sgpDetail.value?.json?.frames ?? []
    const list: SgpEvent[] = []
    for (const frame of frames) {
      for (const event of frame.events ?? []) list.push(event)
    }
    return list.sort((a, b) => a.timestamp - b.timestamp)
  })

  /** 每人 1 级到满级的技能顺序，如 `['Q','W','E','R',...]` */
  const skillOrders = computed<Map<number, string[]>>(() => {
    const map = new Map<number, string[]>()
    for (const event of sgpEvents.value) {
      if (event.type !== 'SKILL_LEVEL_UP') continue
      const participantId = Number(event.participantId)
      const slot = Number(event.skillSlot)
      if (!participantId || slot < 1 || slot > 4) continue
      const list = map.get(participantId) ?? []
      list.push(SKILL_KEYS[slot - 1])
      map.set(participantId, list)
    }
    return map
  })

  /**
   * 「先满顺序」：按每个技能**最后一次加点**的时间排序，如 `Q › W › R › E`。
   * 设计稿 head 上的 `R › Q › E › W · 15 级满` 就是这个（后面的「N 级满」= 技能点总数）。
   */
  const skillMaxOrder = computed<Map<number, string>>(() => {
    const map = new Map<number, string>()
    for (const [participantId, order] of skillOrders.value) {
      const lastIndex = new Map<string, number>()
      order.forEach((key, index) => lastIndex.set(key, index))
      const keys = [...lastIndex.keys()].sort(
        (a, b) => (lastIndex.get(a) ?? 0) - (lastIndex.get(b) ?? 0)
      )
      map.set(participantId, keys.join(' › '))
    }
    return map
  })

  /** `${participantId}:${itemId}` → 最后一次购买时间（毫秒） */
  const purchaseTimes = computed<Map<string, number>>(() => {
    const map = new Map<string, number>()
    for (const event of sgpEvents.value) {
      if (event.type !== 'ITEM_PURCHASED') continue
      const participantId = Number(event.participantId)
      const itemId = Number(event.itemId)
      if (!participantId || !itemId) continue
      // 同一个 id 可能买多次（卖掉再买），取最后一次
      map.set(`${participantId}:${itemId}`, event.timestamp)
    }
    return map
  })

  /** 每人 6 件成品 + 饰品的购买顺序（构建 tab 的「装备购买顺序」） */
  const buildSteps = computed<Map<number, BuildStep[]>>(() => {
    const map = new Map<number, BuildStep[]>()
    for (const participant of options.participants.value) {
      const stats = participant.stats
      if (!stats) continue
      const steps: BuildStep[] = []
      const ids = [stats.item0, stats.item1, stats.item2, stats.item3, stats.item4, stats.item5]
      ids.forEach((id, index) => {
        if (!id) return
        const at = purchaseTimes.value.get(`${participant.participantId}:${id}`)
        steps.push({
          key: `${id}-${index}`,
          itemId: id,
          icon: getItemIconUrl(id),
          name: options.itemById.value.get(id)?.name ?? `装备 #${id}`,
          gold: options.itemById.value.get(id)?.priceTotal ?? 0,
          time: at ? formatDuration(at / 1000) : '—',
          order: at ?? Number.MAX_SAFE_INTEGER,
          isTrinket: false
        })
      })
      if (stats.item6) {
        const at = purchaseTimes.value.get(`${participant.participantId}:${stats.item6}`)
        steps.push({
          key: `${stats.item6}-trinket`,
          itemId: stats.item6,
          icon: getItemIconUrl(stats.item6),
          name: options.itemById.value.get(stats.item6)?.name ?? `装备 #${stats.item6}`,
          gold: options.itemById.value.get(stats.item6)?.priceTotal ?? 0,
          // 饰品是开局直接给的，通常没有 ITEM_PURCHASED 事件
          time: at ? formatDuration(at / 1000) : '起始',
          order: at ?? Number.MAX_SAFE_INTEGER,
          isTrinket: true
        })
      }
      // 按真实购买时间排；没有时间的（SGP 没拉到）保持原顺序放在最后
      steps.sort((a, b) => a.order - b.order)
      map.set(participant.participantId, steps)
    }
    return map
  })

  return {
    sgpDetail,
    sgpLoading,
    sgpError,
    sgpReady,
    sgpSummary,
    sgpSummaryLoading,
    loadSgp,
    loadSgpSummary,
    sgpEvents,
    skillOrders,
    skillMaxOrder,
    purchaseTimes,
    buildSteps
  }
}
