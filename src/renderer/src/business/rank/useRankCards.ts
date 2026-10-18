/**
 * 我的排名卡的数值：段位文案 / 胜率 / 距离下一段位的目标与进度。
 *
 * 代码原样从 `views/rank/index.vue` 搬过来（只把 `queue` 改成入参）。
 */
import { computed, type Ref } from 'vue'
import { useConfigStore } from '@renderer/store/config'
import { useSummonerStore } from '@renderer/store/summoner'
import { rankLabel, winRate } from '@renderer/utils/rank'
import type { HighestRankedEntry } from '@renderer/types/rank'

/** 大段内 100 LP 晋一个小段，I 段满 100 LP 升入下一个大段 */
const DIVISION_LADDER = ['IV', 'III', 'II', 'I']
const TIER_LADDER = ['IRON', 'BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'EMERALD', 'DIAMOND']

export interface RankGoal {
  /** 下一目标段位，如「钻石 I」 */
  label: string
  /** 还差多少 LP；大师以上没有 100 LP 阈值，取不到就为 null */
  needed: number | null
}

export interface UseRankCardsOptions {
  /** 队列 tab 值（solo / flex / aram） */
  queue: Ref<string | number>
}

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
export function useRankCards(options: UseRankCardsOptions) {
  const summoner = useSummonerStore()
  const configStore = useConfigStore()

  const platformName = computed(() => configStore.platformName.value || '未知大区')

  /** 当前选中队列对应的真实排位数据（大乱斗没有排位，取不到） */
  const myEntry = computed<HighestRankedEntry | null>(() => {
    if (options.queue.value === 'solo') return summoner.solo
    if (options.queue.value === 'flex') return summoner.flex
    return null
  })

  const myInfoText = computed(() => {
    const entry = myEntry.value
    if (!entry || entry.isProvisional || !entry.tier) return '未定级'
    return `${rankLabel(entry.tier, entry.division)} · ${entry.leaguePoints} LP`
  })

  const myWinRate = computed(() => {
    const entry = myEntry.value
    if (!entry) return '—'
    return `${winRate(entry.wins, entry.losses)}%`
  })

  const myGoal = computed<RankGoal | null>(() => {
    const entry = myEntry.value
    if (!entry || entry.isProvisional || !entry.tier) return null
    const tier = entry.tier.toUpperCase()
    const needed = Math.max(0, 100 - entry.leaguePoints)
    if (tier === 'MASTER') return { label: '宗师', needed: null }
    if (tier === 'GRANDMASTER') return { label: '王者', needed: null }
    if (tier === 'CHALLENGER') return null
    const tierIndex = TIER_LADDER.indexOf(tier)
    if (tierIndex < 0) return null
    const divisionIndex = DIVISION_LADDER.indexOf((entry.division ?? '').toUpperCase())
    if (divisionIndex >= 0 && divisionIndex < DIVISION_LADDER.length - 1) {
      return { label: rankLabel(tier, DIVISION_LADDER[divisionIndex + 1]), needed }
    }
    const nextTier = TIER_LADDER[tierIndex + 1]
    return { label: nextTier ? rankLabel(nextTier, 'IV') : '大师', needed }
  })

  const myGoalFill = computed(() => {
    const goal = myGoal.value
    if (!goal) return 0
    // 大师以上没有 100 LP 阈值，用满格表示已经越过可量化的小段天梯
    if (goal.needed === null) return 100
    return Math.min(100, Math.max(0, myEntry.value?.leaguePoints ?? 0))
  })

  return { platformName, myEntry, myInfoText, myWinRate, myGoal, myGoalFill }
}
