/**
 * 战绩标签样式表（设计稿 todo.md §4）。
 *
 * 两档：
 * - **实心**（高强调）：`MVP` 金底黑字 / `五杀·四杀` 红底白字 / `三杀` 紫底白字 / `双杀` 蓝底白字
 * - **软色**（次要）：`单杀` `最高伤害` `最高承伤` `最高治疗` `最高护盾` `最高参团` `最高补刀` `完美KDA`
 *
 * 计数式标签（`单杀x5`）用正则 `x\d+$` 剥掉后缀再查表 —— 以后加「五杀x1」会自动继承样式和图标。
 * 设计稿里只有 `单杀` 那档给了字面量图标色（白），其余软色档未指定，统一用 fg 色（走主题变量）。
 */
export interface BadgeStyle {
  icon: string
  background: string
  /** 文字色 */
  color: string
  /** 图标色，没给就用文字色 */
  iconColor?: string
}

export const BADGE_STYLES: Record<string, BadgeStyle> = {
  MVP: {
    icon: 'crown',
    background: 'var(--badge-mvp-bg)',
    color: 'var(--badge-mvp-fg)',
    iconColor: '#fff'
  },
  五杀: { icon: 'swords', background: 'var(--badge-multi-bg)', color: '#fff', iconColor: '#fff' },
  四杀: { icon: 'swords', background: 'var(--badge-multi-bg)', color: '#fff', iconColor: '#fff' },
  三杀: { icon: 'swords', background: 'var(--badge-triple-bg)', color: '#fff', iconColor: '#fff' },
  双杀: { icon: 'swords', background: 'var(--badge-double-bg)', color: '#fff', iconColor: '#fff' },
  单杀: {
    icon: 'swords',
    background: 'var(--badge-blue-bg)',
    color: 'var(--badge-blue-fg)',
    iconColor: '#fff'
  },
  最高伤害: { icon: 'flame', background: 'var(--badge-red-bg)', color: 'var(--badge-red-fg)' },
  最高承伤: { icon: 'shield', background: 'var(--badge-blue-bg)', color: 'var(--badge-blue-fg)' },
  最高治疗: { icon: 'heart', background: 'var(--badge-green-bg)', color: 'var(--badge-green-fg)' },
  最高护盾: {
    icon: 'shield-check',
    background: 'var(--badge-green-bg)',
    color: 'var(--badge-green-fg)'
  },
  最高参团: {
    icon: 'users',
    background: 'var(--badge-purple-bg)',
    color: 'var(--badge-purple-fg)'
  },
  最高补刀: { icon: 'coins', background: 'var(--badge-gold-bg)', color: 'var(--badge-gold-fg)' },
  完美KDA: { icon: 'star', background: 'var(--badge-green-bg)', color: 'var(--badge-green-fg)' }
}

const FALLBACK: BadgeStyle = {
  icon: 'star',
  background: 'var(--bg-hover)',
  color: 'var(--text-secondary)'
}

/** `单杀x5` → 查 `单杀` 的样式；查不到给中性样式 */
export function resolveBadge(label: string): BadgeStyle {
  const key = label.replace(/x\d+$/, '').trim()
  return BADGE_STYLES[label] ?? BADGE_STYLES[key] ?? FALLBACK
}

/** 设计稿最多同时显示 4 个标签（Badge1–4） */
export const MAX_BADGES = 4

/** 开黑组队色（设计稿 party-1..4，超出循环复用） */
export function partyColor(partyId: number): { bg: string; fg: string } {
  const index = ((Math.max(1, partyId) - 1) % 4) + 1
  return { bg: `var(--party-${index}-bg)`, fg: `var(--party-${index}-fg)` }
}
