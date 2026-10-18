/**
 * 战绩列表项标签（设计稿说明板 `OdKLm` · MATCH TAGS）。
 *
 * 和对局助手玩家卡的「标签系统 · TAGS」（身份/连胜/优异…）是**两个维度**：
 * 这里是「单局表现」，所以只有多杀、越塔、全场/队内第一、单值类。
 *
 * 设计稿给的规格（`DESIGN/todo.md` 第四节 / 第七节）：
 * - **多杀**：实心硬标签（rose 底 + 深色字），priority 最高
 * - **全场第一**：★ 前缀 + 软标签（底色 14%、描边 30%、文字提亮）
 * - **队内第一**：无 ★，同族软标签
 * - **越塔 / 塔之子**：软标签
 * - 一行放不下折叠成「+2」，chip 尺寸 44×23（中性 `bg-panel` + `text-muted`）
 *
 * 排序按 priority 降序（五杀最前）。
 */

export type MatchTagKind = 'hard' | 'soft'

export interface MatchTag {
  id: string
  text: string
  kind: MatchTagKind
  /** 图标名（MVP = crown、多杀 = swords），没有就不画 */
  icon?: string
  /** 色相基准（hard 用它当底，soft 用它算 14% 底 / 30% 描边 / 提亮文字） */
  color: string
  priority: number
  /** hover 时的数值说明 */
  hint?: string
}

/** 设计稿：一行 3 枚可见 + 「+2」折叠 chip */
export const MATCH_MAX_VISIBLE = 3

/** 多杀族：rose（实心） */
const MULTIKILL_COLOR = '#BE123C'
/** 越塔族：orange / sky */
const DIVE_COLOR = '#EA580C'
const TOWER_COLOR = '#0284C7'

/** 全场/队内第一的家族色（设计稿 17 个家族里的 11 个，其余等有数据源再补） */
const FAMILY_COLORS: Record<string, string> = {
  dmg: '#B91C1C',
  taken: '#334155',
  heal: '#047857',
  struct: '#57534E',
  shield: '#0369A1',
  gold: '#B45309',
  eff: '#4D7C0F',
  kills: '#6D28D9',
  kp: '#0E7490',
  cc: '#A21CAF',
  cs: '#C2410C',
  solo: '#4338CA'
}

const FAMILY_LABELS: Record<string, string> = {
  dmg: '伤害',
  taken: '承伤',
  heal: '治疗',
  struct: '拆塔',
  shield: '护盾',
  gold: '金币',
  eff: '伤转率',
  kills: '击杀',
  kp: '参团',
  cc: '控制',
  cs: '补兵',
  solo: '单杀'
}

/** 软标签样式：底色 14% / 描边 30% / 文字提亮（与玩家卡标签同一套算法） */
export function matchSoftStyle(color: string): {
  background: string
  borderColor: string
  color: string
} {
  return {
    background: `color-mix(in srgb, ${color} 14%, transparent)`,
    borderColor: `color-mix(in srgb, ${color} 30%, transparent)`,
    color: `color-mix(in srgb, ${color} 65%, #ffffff)`
  }
}

/** 硬标签样式：实色底 + 深色字（设计稿 `$tag-multikill-on`） */
export function matchHardStyle(color: string): {
  background: string
  borderColor: string
  color: string
} {
  return {
    background: color,
    borderColor: 'transparent',
    color: '#0A0D13'
  }
}

export interface MatchTagInput {
  /** 我的统计 */
  stats: {
    kills?: number
    assists?: number
    deaths?: number
    doubleKills?: number
    tripleKills?: number
    quadraKills?: number
    pentaKills?: number
    totalDamageDealtToChampions?: number
    totalDamageTaken?: number
    totalHeal?: number
    damageDealtToTurrets?: number
    totalDamageShieldedOnTeammates?: number
    goldEarned?: number
    totalMinionsKilled?: number
    neutralMinionsKilled?: number
    totalTimeCrowdControlDealt?: number
  }
  /** 我方 / 敌方的队伍击杀总数（算参团率） */
  teamKills?: number
  /** 全场 10 人的同一份统计（算「全场第一」） */
  allPlayers?: MatchTagInput['stats'][]
  /** 我方 5 人的统计（算「队内第一」） */
  teamPlayers?: MatchTagInput['stats'][]
  /** 是否 MVP（由调用方判定） */
  mvp?: boolean
  /** 伤害数值格式化（27% → "27%"、32.4K） */
  formatDamage?: (value: number) => string
}

const num = (value: number | undefined): number => (Number.isFinite(value) ? Number(value) : 0)

function cs(stats: MatchTagInput['stats']): number {
  return num(stats.totalMinionsKilled) + num(stats.neutralMinionsKilled)
}

/** 单杀 = 击杀 − 多杀（设计稿第七节注明：这是前端自算，Akari 里不存在 soloKills） */
function singleKills(stats: MatchTagInput['stats']): number {
  const multi =
    2 * num(stats.doubleKills) +
    3 * num(stats.tripleKills) +
    4 * num(stats.quadraKills) +
    5 * num(stats.pentaKills)
  return Math.max(0, num(stats.kills) - multi)
}

function kp(stats: MatchTagInput['stats'], teamKills: number): number {
  if (!teamKills) return 0
  return ((num(stats.kills) + num(stats.assists)) / teamKills) * 100
}

/** 每个家族怎么取值 */
const FAMILY_VALUE: Record<string, (s: MatchTagInput['stats'], teamKills: number) => number> = {
  dmg: (s) => num(s.totalDamageDealtToChampions),
  taken: (s) => num(s.totalDamageTaken),
  heal: (s) => num(s.totalHeal),
  struct: (s) => num(s.damageDealtToTurrets),
  shield: (s) => num(s.totalDamageShieldedOnTeammates),
  gold: (s) => num(s.goldEarned),
  eff: (s) => (num(s.goldEarned) > 0 ? num(s.totalDamageDealtToChampions) / num(s.goldEarned) : 0),
  kills: (s) => num(s.kills),
  kp: (s, tk) => kp(s, tk),
  cc: (s) => num(s.totalTimeCrowdControlDealt),
  cs: (s) => cs(s)
}

/** 设计稿的 priority 表（五杀最高，其次 ★ 档） */
const FAMILY_PRIORITY: Record<string, number> = {
  dmg: 1800,
  cc: 1750,
  heal: 1600,
  shield: 1500,
  taken: 1400,
  kills: 1200,
  kp: 1100,
  struct: 900,
  eff: 930,
  gold: 700,
  cs: 600
}

export function buildMatchTags(input: MatchTagInput): MatchTag[] {
  const tags: MatchTag[] = []
  const mine = input.stats
  const format = input.formatDamage ?? ((value: number) => String(Math.round(value)))

  /* ---- 多杀（实心硬标签） ---- */
  const multi: Array<[string, number, number]> = [
    ['五杀', num(mine.pentaKills), 20000],
    ['四杀', num(mine.quadraKills), 1300],
    ['三杀', num(mine.tripleKills), 300 + num(mine.tripleKills) * 15],
    ['双杀', num(mine.doubleKills), 100 + num(mine.doubleKills) * 10]
  ]
  for (const [label, count, priority] of multi) {
    if (count <= 0) continue
    tags.push({
      id: `multikill-${label}`,
      text: `${label}×${count}`,
      kind: 'hard',
      icon: 'swords',
      color: MULTIKILL_COLOR,
      priority,
      hint: `本局 ${label} ${count} 次`
    })
  }

  /* ---- 全场第一（★）/ 队内第一 ---- */
  for (const key of Object.keys(FAMILY_VALUE)) {
    const valueOf = FAMILY_VALUE[key]
    const myValue = valueOf(mine, input.teamKills ?? 0)
    if (myValue <= 0) continue
    const allValues = (input.allPlayers ?? []).map((each) => valueOf(each, input.teamKills ?? 0))
    const teamValues = (input.teamPlayers ?? []).map((each) => valueOf(each, input.teamKills ?? 0))
    const isFirst = allValues.length > 0 && myValue >= Math.max(...allValues)
    const isTeam = teamValues.length > 0 && myValue >= Math.max(...teamValues)
    if (!isFirst && !isTeam) continue
    const color = FAMILY_COLORS[key] ?? '#64748B'
    const label = FAMILY_LABELS[key] ?? key
    const display =
      key === 'kp'
        ? `${label} ${Math.round(myValue)}%`
        : key === 'eff'
          ? `${label} ${Math.round(myValue * 100)}%`
          : key === 'cs'
            ? `${label} ${Math.round(myValue)}`
            : key === 'cc'
              ? `${label} ${Math.round(myValue)}s`
              : `${label} ${format(myValue)}`
    tags.push({
      id: `family-${key}-${isFirst ? 'first' : 'team'}`,
      text: `${isFirst ? '★ ' : ''}${display}`,
      kind: 'soft',
      color,
      priority: (FAMILY_PRIORITY[key] ?? 600) + (isFirst ? 50 : 0),
      hint: isFirst ? `全场最高${label}：${display}` : `队内最高${label}：${display}`
    })
  }

  /* ---- 单杀（前端自算） ---- */
  const single = singleKills(mine)
  if (single > 0) {
    tags.push({
      id: 'solo',
      text: `单杀×${single}`,
      kind: 'soft',
      color: FAMILY_COLORS.solo,
      priority: 1700,
      hint: `本局单杀（击杀 − 多杀）${single} 次`
    })
  }

  /* ---- 越塔 / 塔之子：需要 `killsNearEnemyTurret` / `killsUnderOwnTurret`，LCU 与 SGP SUMMARY 都没有，先留空 ---- */
  void DIVE_COLOR
  void TOWER_COLOR

  /* ---- MVP（设计稿保留，金色档） ---- */
  if (input.mvp) {
    tags.push({
      id: 'mvp',
      text: 'MVP',
      kind: 'hard',
      icon: 'crown',
      color: '#E8A93C',
      priority: 21000,
      hint: '本局 MVP'
    })
  }

  return tags.sort((a, b) => b.priority - a.priority)
}

/** 一行最多 `max` 枚，其余折叠 */
export function splitMatchTags(
  tags: MatchTag[],
  max = MATCH_MAX_VISIBLE
): { visible: MatchTag[]; hidden: MatchTag[] } {
  return { visible: tags.slice(0, max), hidden: tags.slice(max) }
}

/** 折叠 chip 的完整文案（hover 浮层 / title 用） */
export function hiddenTagText(tags: MatchTag[]): string {
  return tags.map((tag) => tag.text).join(' · ')
}
