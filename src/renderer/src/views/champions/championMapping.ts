/**
 * 英雄数据表的纯映射与格式化。
 *
 * 从 `views/champions/useChampionTable.ts` 抽出来（原来约 120 行）。
 * 全是无状态函数：101 接口的一行 + DDragon 条目 → 设计稿表格的一行。
 */

/** 位置筛选的类型（与 StationFilter 的 ROLE_FILTERS 对齐） */
export type RoleKey = 'top' | 'jungle' | 'mid' | 'bot' | 'support'

/** DDragon 英雄条目（championStore.champions 推断是 {}，这里收窄成用得到的字段） */
export interface ChampionEntry {
  id?: string
  key?: string
  name?: string
  title?: string
  tags?: string[]
  info?: { attack?: number; magic?: number }
}

/** 101 位置标签 → 本页的位置 key（接口给的是大写分路名） */
export const ROLE_BY_LANE: Record<string, RoleKey> = {
  top: 'top',
  jungle: 'jungle',
  middle: 'mid',
  mid: 'mid',
  bottom: 'bot',
  bot: 'bot',
  support: 'support',
  utility: 'support'
}

/** DDragon 的 tags → 位置（没有分路数据时的兜底） */
export const TAG_ROLES: { tag: string; role: RoleKey }[] = [
  { tag: 'Fighter', role: 'top' },
  { tag: 'Tank', role: 'top' },
  { tag: 'Assassin', role: 'mid' },
  { tag: 'Mage', role: 'mid' },
  { tag: 'Marksman', role: 'bot' },
  { tag: 'Support', role: 'support' }
]

export const ROLE_LABELS: Record<RoleKey, string> = {
  top: '上单',
  jungle: '打野',
  mid: '中单',
  bot: '下路',
  support: '辅助'
}

/** DDragon tags → 位置（真实字段只有 tags，没有「分路」） */
export function roleOf(tags?: string[]): { roleKey: RoleKey; roleLabel: string } {
  const hit = TAG_ROLES.find((item) => (tags ?? []).includes(item.tag))
  const roleKey = hit?.role ?? 'mid'
  return { roleKey, roleLabel: ROLE_LABELS[roleKey] }
}

export function formatPercent(value: number): string {
  return `${value.toFixed(1)}%`
}

export function formatDelta(delta: number): string {
  return `${delta >= 0 ? '+' : ''}${delta.toFixed(1)}%`
}

/** 胜率序列 → 柱高（px）：按行内极值归一化，只表达相对高低 */
export function sparkHeights(history: number[]): number[] {
  if (history.length < 2) return []
  const min = Math.min(...history)
  const max = Math.max(...history)
  const span = max - min || 1
  return history.map((value) => Math.round(7 + ((value - min) / span) * 15))
}

/** 名次变化文案（接口原生字段） */
export function rankChange(change: number): string {
  if (!change) return '—'
  return `${change > 0 ? '↑' : '↓'}${Math.abs(change)}`
}
