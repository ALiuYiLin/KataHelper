/**
 * 段位分布（好友占比）：LCU 没有「全服」段位分布接口，
 * 但好友榜里每位好友都带真实段位，所以这张卡的数字全是真的，只是样本是好友。
 *
 * 代码原样从 `views/rank/index.vue` 搬过来。
 */
import { computed, type Ref } from 'vue'
import type { FriendRow } from './useLadder'

export interface DistributionRow {
  tier: string
  percent: string
  width: number
  color: string
}

const TIER_ORDER = [
  'CHALLENGER',
  'GRANDMASTER',
  'MASTER',
  'DIAMOND',
  'EMERALD',
  'PLATINUM',
  'GOLD',
  'SILVER',
  'BRONZE',
  'IRON',
  'NONE'
]

const TIER_SHORT: Record<string, string> = {
  CHALLENGER: '王者',
  GRANDMASTER: '宗师',
  MASTER: '大师',
  DIAMOND: '钻石',
  EMERALD: '翡翠',
  PLATINUM: '铂金',
  GOLD: '黄金',
  SILVER: '白银',
  BRONZE: '青铜',
  IRON: '黑铁',
  NONE: '未定级'
}

/** 各段位的强调色（与 useLadder 里同一份口径） */
const TIER_COLOR: Record<string, string> = {
  IRON: 'var(--text-muted)',
  BRONZE: '#b07d5a',
  SILVER: 'var(--text-secondary)',
  GOLD: '#c8aa6e',
  PLATINUM: '#4bc0a5',
  EMERALD: '#4bc0a5',
  DIAMOND: 'var(--blade-strong)',
  MASTER: 'var(--blade-strong)',
  GRANDMASTER: '#b34ae0',
  CHALLENGER: 'var(--blade-gold)'
}

function tierColor(tier?: string | null): string {
  return TIER_COLOR[(tier ?? '').toUpperCase()] ?? 'var(--text-secondary)'
}

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
export function useFriendTiers(options: { friendRows: Ref<FriendRow[]> }) {
  const tierDistribution = computed<DistributionRow[]>(() => {
    const list = options.friendRows.value
    if (!list.length) return []
    const counts = new Map<string, number>()
    for (const row of list) {
      const tier = (row.tier ?? 'NONE').toUpperCase()
      counts.set(tier, (counts.get(tier) ?? 0) + 1)
    }
    const max = Math.max(...counts.values())
    // 设计稿里最宽的一条是 138px，按最大计数等比缩放
    return [...counts.entries()]
      .sort((a, b) => TIER_ORDER.indexOf(a[0]) - TIER_ORDER.indexOf(b[0]))
      .map(([tier, count]) => ({
        tier: TIER_SHORT[tier] ?? tier,
        percent: `${Math.round((count / list.length) * 100)}%`,
        width: Math.max(6, Math.round((count / max) * 138)),
        color: tierColor(tier)
      }))
  })

  return { tierDistribution }
}
