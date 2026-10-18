/**
 * 对局详情的常量与纯格式化工具。
 *
 * 从 `useMatchDetail.ts` 抽出来（原来 90 行常量 + 4 个格式化函数混在 1479 行里）。
 * 这里全是**无状态纯函数 / 常量表**，时间线组件与详情页都能直接用。
 */
import { formatDuration } from '@renderer/utils/format'

export const TEAM_BLUE = 100
export const TEAM_RED = 200
/** 召唤师峡谷；只有这张图有「对线期」 */
export const SUMMONER_RIFT_MAP_ID = 11
/** 对线差口径：取时间线里最接近 15:00 的那一帧（帧是整分钟快照，不是精确 15:00） */
export const LANE_DIFF_MS = 15 * 60 * 1000
/** 和 `getPRuneIconUrl` 同样的 DDragon 图片前缀；那个工具只覆盖 5 个符文系，
 *  基石/副系符文在 slots 里，所以这里自己按同样的 URL 规则拼。 */
export const DDRAGON_RUNE_IMG = 'https://ddragon.leagueoflegends.com/cdn/img'

/** 符文系 -> tokens.css 颜色（设计稿用的是字面量） */
export const RUNE_STYLE_TONE: Record<number, string> = {
  8000: 'var(--badge-gold-bg)', // 精密
  8100: 'var(--badge-purple-bg)', // 主宰
  8200: 'var(--badge-blue-bg)', // 巫术
  8300: 'var(--badge-green-bg)', // 坚决
  8400: 'var(--party-2-bg)' // 启迪
}

/** LCU 的 `division` 是数字（1-4），`rankLabel` 要罗马数字 */
export const ROMAN: Record<number, string> = { 1: 'I', 2: 'II', 3: 'III', 4: 'IV' }

export const LANE_ORDER = ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY']
export const LANE_LABEL: Record<string, string> = {
  TOP: '上单',
  JUNGLE: '打野',
  MIDDLE: '中路',
  BOTTOM: '下路',
  UTILITY: '辅助'
}

export const DRAGON_NAME: Record<string, string> = {
  AIR_DRAGON: '云霄',
  FIRE_DRAGON: '炼狱',
  EARTH_DRAGON: '山脉',
  WATER_DRAGON: '海洋',
  HEXTECH_DRAGON: '海克斯科技',
  CHEMTECH_DRAGON: '炼金科技',
  ELDER_DRAGON: '远古'
}

export const MONSTER_NAME: Record<string, string> = {
  BARON_NASHOR: '大龙 · 男爵',
  RIFTHERALD: '峡谷先锋',
  HORDE: '虚空巢虫',
  VILEMAW: '卑鄙之喉'
}

export const TOWER_NAME: Record<string, string> = {
  OUTER_TURRET: '一塔',
  INNER_TURRET: '二塔',
  BASE_TURRET: '高地塔',
  NEXUS_TURRET: '门牙塔'
}

export const LANE_TYPE_NAME: Record<string, string> = {
  TOP_LANE: '上路',
  MID_LANE: '中路',
  BOT_LANE: '下路'
}

/** 32400 -> "32.4K"（设计稿里伤害/经济都用一位小数的 K） */
export function formatDamage(value: number): string {
  if (value >= 1000) return `${(value / 1000).toFixed(1)}K`
  return String(value)
}

/** 等级/事件时间戳 -> "3:12" */
export function clock(ms: number): string {
  return formatDuration(Math.round(ms / 1000))
}

/**
 * 事件时间轴的时间戳：设计稿写的是 `02:14:320`（分:秒:毫秒）。
 * 时间线事件本来就带毫秒级 timestamp，所以这里是真实精度，不是补零凑数。
 */
export function eventClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms))
  const minutes = Math.floor(total / 60000)
  const seconds = Math.floor((total % 60000) / 1000)
  const millis = total % 1000
  const pad = (value: number, size = 2): string => String(value).padStart(size, '0')
  return `${pad(minutes)}:${pad(seconds)}:${pad(millis, 3)}`
}

/** 设计稿文案是「32 分 14 秒」，和 formatDuration 的 "32:14" 不同，这里单独拼 */
export function durationCn(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds))
  return `${Math.floor(total / 60)} 分 ${total % 60} 秒`
}

/** "16.20.824.8524" -> "16.20" */
export function versionLabel(version?: string): string {
  if (!version) return ''
  return version.split('.').slice(0, 2).join('.')
}
