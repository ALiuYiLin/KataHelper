/**
 * 选人助手用到的常量表与取值工具。
 *
 * 从 `useChampSelect.ts` 抽出来（原来 75 行散在文件头部）：
 * 分路 / 阶段 / 符文系的展示名与配色，以及 LCU 可选字段的安全取值。
 */

/** LCU 的字段全是可选的，统一走这里取数字，缺字段给 0 */
export const num = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : 0

export const str = (value: unknown): string => (typeof value === 'string' ? value : '')

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  if (typeof error === 'string') return error
  try {
    return JSON.stringify(error)
  } catch {
    return '未知错误'
  }
}

/** LCU 的 assignedPosition → 设计稿的中文分路（设计稿里中路写作「中路」） */
export const POSITION_LABEL: Record<string, string> = {
  TOP: '上路',
  JUNGLE: '打野',
  MIDDLE: '中路',
  BOTTOM: '下路',
  UTILITY: '辅助'
}

/** timer.phase → 设计稿四个步骤的下标（禁用英雄 / 选用英雄 / 符文调整 / 进入对局） */
export const PHASE_STEP: Record<string, number> = {
  PLANNING: 0,
  BAN_PICK: 1,
  FINALIZATION: 2
}

export const ROMAN: Record<number, string> = { 1: 'I', 2: 'II', 3: 'III', 4: 'IV' }

/** 符文系的展示名（LCU /lol-perks/v1/styles 实测：8000 精密 / 8100 主宰 / 8200 巫术 / 8300 启迪 / 8400 坚决） */
export const STYLE_LABEL: Record<number, string> = {
  8000: '精密',
  8100: '主宰',
  8200: '巫术',
  8300: '启迪',
  8400: '坚决'
}

/** 图标名取设计稿风格（AppIcon 的 Lucide 名），颜色沿用设计稿/令牌 */
export const STYLE_ICON: Record<number, string> = {
  8000: 'flame',
  8100: 'droplet',
  8200: 'sparkles',
  8300: 'gem',
  8400: 'shield'
}

/**
 * 设计稿给「主系 · 精密」「副系 · 主宰」定了两个色值，tokens.css 里没有对应变量
 * （与 views/rank 的 TIER_COLOR 同样处理：集中在常量里，其余颜色一律走 token）。
 */
export const STYLE_COLOR: Record<number, string> = {
  8000: '#c89b3c',
  8100: '#b34ae0',
  8200: 'var(--blade-strong)',
  8300: 'var(--blade-gold)',
  8400: 'var(--win)'
}

/** 大段位强度分（预测胜率用） */
export const TIER_SCORE: Record<string, number> = {
  IRON: 1,
  BRONZE: 2,
  SILVER: 3,
  GOLD: 4,
  PLATINUM: 5,
  EMERALD: 6,
  DIAMOND: 7,
  MASTER: 8,
  GRANDMASTER: 9,
  CHALLENGER: 10
}

/** LCU 的 tier 数字（1-10）→ 中文名 */
export const TIER_NAME: Record<number, string> = {
  1: '黑铁',
  2: '青铜',
  3: '白银',
  4: '黄金',
  5: '铂金',
  6: '翡翠',
  7: '钻石',
  8: '大师',
  9: '宗师',
  10: '王者'
}

/** 推荐符文页的 perks 元素（types 里是 unknown[]，这里收窄成用得上的字段） */
export interface PerkEntry {
  id?: number
  name?: string
  styleId?: number
}

export interface ChampionEntry {
  key?: string
  name?: string
  title?: string
}
