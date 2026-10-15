/**
 * 排位相关的展示辅助。
 * 设计稿里到处是「铂金 II」「68%」这类文案，之前项目里没有任何格式化工具，统一放这里。
 */
const TIER_CN: Record<string, string> = {
  IRON: '黑铁',
  BRONZE: '青铜',
  SILVER: '白银',
  GOLD: '黄金',
  PLATINUM: '铂金',
  EMERALD: '翡翠',
  DIAMOND: '钻石',
  MASTER: '大师',
  GRANDMASTER: '宗师',
  CHALLENGER: '王者'
}

/**
 * 段位徽章：走主进程注册的自定义协议 `kata-emblem://emblem/{tier}.png`。
 *
 * 图不在打包产物里 —— 主进程按需从 Community Dragon 拉一次、缓存进 `userData/emblems`
 * （见 [`src/main/utils/emblems.ts`](../../main/utils/emblems.ts)），所以赛季换徽章不用手动更新，
 * 之后也完全离线可用。拿不到图时 `<img>` 会触发 error，页面退回 shield 占位。
 */
const EMBLEM_TIERS: Record<string, string> = {
  IRON: 'iron',
  BRONZE: 'bronze',
  SILVER: 'silver',
  GOLD: 'gold',
  PLATINUM: 'platinum',
  EMERALD: 'emerald',
  DIAMOND: 'diamond',
  MASTER: 'master',
  GRANDMASTER: 'grandmaster',
  CHALLENGER: 'challenger'
}

const ROMAN: Record<string, string> = { I: 'I', II: 'II', III: 'III', IV: 'IV' }

export function tierName(tier?: string | null): string {
  if (!tier) return '未定级'
  return TIER_CN[tier.toUpperCase()] ?? tier
}

/** 铂金 II / 大师（大师以上没有小段位） */
export function rankLabel(tier?: string | null, division?: string | null): string {
  const name = tierName(tier)
  if (!tier || !division) return name
  const t = tier.toUpperCase()
  if (t === 'MASTER' || t === 'GRANDMASTER' || t === 'CHALLENGER') return name
  return `${name} ${ROMAN[division.toUpperCase()] ?? division}`
}

export function rankEmblem(tier?: string | null): string {
  if (!tier) return ''
  const asset = EMBLEM_TIERS[tier.toUpperCase()]
  if (!asset) return ''
  return `kata-emblem://emblem/${asset}.png`
}

export function winRate(wins = 0, losses = 0): number {
  const total = wins + losses
  if (!total) return 0
  return Math.round((wins / total) * 100)
}

/** 总场次 */
export function totalGames(wins = 0, losses = 0): number {
  return wins + losses
}
