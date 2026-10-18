/**
 * 资料卡上的两块数字：胜率环（`summary`）与两张段位卡（`rankCards`）。
 *
 * 原样从 `views/record/index.vue` 搬过来，只把依赖改成入参。
 */
import { computed, type ComputedRef, type Ref } from 'vue'
import { rankEmblem, rankLabel } from '@renderer/utils/rank'
import { useSummonerStore } from '@renderer/store/summoner'
import type { HighestRankedEntry } from '@renderer/types/rank'
import type { MatchRowData } from '@renderer/components/ui/types'

/** LCU 的 `division` 是数字 1-4，`rankLabel` 要罗马数字（和对局详情页同一个做法） */
const ROMAN: Record<number, string> = { 1: 'I', 2: 'II', 3: 'III', 4: 'IV' }

/** 段位卡的两个排位队列（顺序和设计稿一致） */
const RANK_CARDS = [
  { queue: '单双排位', key: 'RANKED_SOLO_5x5' },
  { queue: '灵活组排', key: 'RANKED_FLEX_SR' }
] as const

/** 段位卡：设计稿里两张（单双 / 灵活），没打过的显示未定级 */
export interface RankCard {
  queue: string
  tier: string
  record: string
  /** 他人模式拿不到 LP，用 '—' 占位（不编数字） */
  lp: number | string
  emblem: string
}

export interface UseProfileCardsOptions {
  /** 当前筛选出的行（胜率环按它算） */
  matchRows: ComputedRef<MatchRowData[]>
  /** 是否在看别人 */
  viewingOther: ComputedRef<boolean>
  /** 他人模式：queueType → 已达成段位 */
  otherTierByQueue: Ref<Map<string, { tier: string; division: number }>>
}

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
export function useProfileCards(options: UseProfileCardsOptions) {
  const summoner = useSummonerStore()

  /** 胜率环形图：用当前筛选出的对局算，不写死 */
  const summary = computed(() => {
    const rows = options.matchRows.value
    const wins = rows.filter((row) => row.win).length
    const losses = rows.length - wins
    const percent = rows.length ? Math.round((wins / rows.length) * 100) : 0
    // 趋势：把对局对半分，比较前后半段胜率
    let trend = ''
    if (rows.length >= 6) {
      const half = Math.floor(rows.length / 2)
      const older = rows.slice(half)
      const newer = rows.slice(0, half)
      const rate = (list: MatchRowData[]): number =>
        list.length ? (list.filter((row) => row.win).length / list.length) * 100 : 0
      const diff = Math.round(rate(newer) - rate(older))
      trend =
        diff === 0 ? '与上期持平' : `${diff > 0 ? '↑' : '↓'} 较上期 ${diff > 0 ? '+' : ''}${diff}%`
    }
    return { wins, losses, percent, trend }
  })

  function rankDisplay(entry: HighestRankedEntry | null): Omit<RankCard, 'queue'> {
    const ranked = Boolean(entry && entry.tier && !entry.isProvisional)
    const total = entry ? entry.wins + entry.losses : 0
    return {
      tier: ranked ? rankLabel(entry?.tier, entry?.division) : '未定级',
      record: total ? `${entry?.wins}胜 ${entry?.losses}负` : '暂无对局',
      lp: entry?.leaguePoints ?? 0,
      emblem: ranked ? rankEmblem(entry?.tier) : ''
    }
  }

  const rankCards = computed<RankCard[]>(() => {
    // 自己：`useSummonerStore` 里那份真实排位数据
    if (!options.viewingOther.value) {
      return RANK_CARDS.map((card) => ({
        queue: card.queue,
        ...rankDisplay(card.key === 'RANKED_SOLO_5x5' ? summoner.solo : summoner.flex)
      }))
    }
    // 他人：`/lol-ranked/v2/tiers` 只给段位（没有 LP / 赛季胜负），拿不到的位置留 '—'
    return RANK_CARDS.map((card) => {
      const entry = options.otherTierByQueue.value.get(card.key)
      const tier = entry?.tier
      return {
        queue: card.queue,
        tier: tier ? rankLabel(tier, ROMAN[entry?.division ?? 0] ?? '') : '未定级',
        record: tier ? '—' : '暂无对局',
        lp: '—',
        emblem: tier ? rankEmblem(tier) : ''
      }
    })
  })

  return { summary, rankCards }
}
