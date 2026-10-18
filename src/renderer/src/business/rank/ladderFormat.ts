/**
 * 排行榜页的类型、常量与纯格式化工具。
 *
 * 从 `business/rank/useLadder.ts` 原样搬出来（L27..211 里的常量 / 接口 / 工具函数）。
 * 只有 `profileIconUrl` 依赖 gameStore（DDragon 版本号），其余都是纯函数。
 */
import type { ApexStanding, SummonerProfile } from '@renderer/types/lcu'
import { useGameStore } from '@renderer/store/game'
import { rankLabel } from '@renderer/utils/rank'

const QUEUE_TYPES: Record<string, string | null> = {
  solo: 'RANKED_SOLO_5x5',
  flex: 'RANKED_FLEX_SR',
  aram: null
}

/**
 * 巅峰榜的三档。设计稿没有 tier 选择器，但真实榜单里本来就同时有王者/宗师/大师，
 * 所以三档各取前 200 条、按 LP 合并成一张总榜 —— 天梯本身就是按 LP 排序的
 * （王者 ≥500、宗师 ≥200、大师 ≥0），跨档按 LP 降序不会错序。
 */
const APEX_TIERS = ['CHALLENGER', 'GRANDMASTER', 'MASTER'] as const

const PAGE_SIZE = 7
/** 页码按钮个数：设计稿是 3 个，真实榜单约 29 页，用滑动窗口保持同样的宽度 */
const PAGE_BUTTONS = 3

/** 趋势柱：设计稿里 5 根柱子从浅到深 */
const SPARK_OPACITY = [0.35, 0.48, 0.61, 0.74, 0.87]
/** 趋势柱的根数与高度范围（设计稿容器高 24px） */
const SPARK_BARS = 5
const SPARK_MIN = 8
const SPARK_MAX = 22

/** 名字解析不出来时的兜底（standings.summonerName 实测是空字符串） */
const UNKNOWN_SUMMONER = '未知召唤师'

/** 空状态文案：设计稿没有空状态，为了不编数据补的两句 */
const EMPTY_NO_LADDER = '该队列暂无天梯榜单'
const EMPTY_LOAD_FAILED = '榜单数据获取失败'

/** 头像兜底色块：按 puuid 哈希取稳定色，只用 token */
const AVATAR_COLORS = [
  'var(--bg-hover)',
  'var(--slot)',
  'var(--bg-elevated)',
  'var(--border-strong)',
  'var(--blade-soft)'
]

/** 各段位在设计稿里的强调色（tokens.css 里没有对应变量，集中在这里） */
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

export interface LadderEntry {
  /** 只用于 :key 与定位自己，不渲染 */
  puuid: string
  rank: number
  name: string
  tag: string
  initial: string
  color: string
  /** DDragon 头像 URL；空串表示没有图，Avatar 退回首字色块 */
  iconSrc: string
  tier: string
  division?: string
  lp: number
  winRate: number
  games: number
  /** 5 根趋势柱的高度（设计稿的 24px 高容器内），由真实的名次变化推导 */
  spark: number[]
}

/** 好友榜原始行（段位分布 + 我的名次兜底都用它） */
export interface FriendRow {
  puuid?: string
  tier?: string
  division?: string
  leaguePoints?: number
  wins?: number
  leaderboardPosition?: number
  availability?: string
}

export function tierColor(tier?: string | null): string {
  return TIER_COLOR[(tier ?? '').toUpperCase()] ?? 'var(--text-secondary)'
}

export function tierLabelOf(entry: { tier: string; division?: string }): string {
  return rankLabel(entry.tier, entry.division)
}

export function avatarColorOf(seed: string): string {
  let hash = 0
  for (let index = 0; index < seed.length; index++) {
    hash = (hash * 31 + seed.charCodeAt(index)) >>> 0
  }
  return AVATAR_COLORS[hash % AVATAR_COLORS.length]
}

/** 头像走 DDragon；版本号为空（还没连过客户端）时不显示图片，退回首字 */
export function profileIconUrl(profile?: SummonerProfile): string {
  const gameStore = useGameStore()
  const iconId = profile?.profileIconId
  if (!gameStore.version || !iconId) return ''
  return `https://ddragon.leagueoflegends.com/cdn/${gameStore.version}/img/profileicon/${iconId}.png`
}

/** 名次变化：正数表示名次上升。positionDelta 实测全是 0，优先用 previousPosition / position 自己算 */
export function positionDeltaOf(standing: ApexStanding): number {
  const previous = standing.previousPosition ?? 0
  if (previous > 0 && standing.position > 0) return previous - standing.position
  return standing.positionDelta ?? 0
}

/**
 * 设计稿的 5 根趋势柱。LCU 没有历史名次序列，只有「名次相对上次的变化」，
 * 所以柱子形状由这个真实变化推导：名次上升 → 递增、下降 → 递减、没变 → 等高。
 */
export function sparkOf(standing: ApexStanding): number[] {
  const delta = positionDeltaOf(standing)
  const span = Math.min(SPARK_MAX - SPARK_MIN, Math.abs(delta) * 2)
  return Array.from({ length: SPARK_BARS }, (_, index) => {
    const step = (index + 1) / SPARK_BARS
    if (delta > 0) return Math.round(SPARK_MIN + span * step)
    if (delta < 0) return Math.round(SPARK_MIN + span * (1 - step))
    return Math.round((SPARK_MIN + SPARK_MAX) / 2)
  })
}

export {
  APEX_TIERS,
  AVATAR_COLORS,
  EMPTY_LOAD_FAILED,
  EMPTY_NO_LADDER,
  PAGE_BUTTONS,
  PAGE_SIZE,
  QUEUE_TYPES,
  SPARK_BARS,
  SPARK_MAX,
  SPARK_MIN,
  SPARK_OPACITY,
  TIER_COLOR,
  UNKNOWN_SUMMONER
}
