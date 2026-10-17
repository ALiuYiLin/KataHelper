import type { PlayerSummary } from './playerSummary'
import type { PlayerView, TeamView } from './types'

/**
 * 玩家卡标签系统 —— 照 `DESIGN/kata-helper.pen` 的 **标签系统 · TAGS**（`g1RSF`）实现。
 *
 * 设计稿规定：
 * - **软标签**（卡片 CTags 行）：高 20 · 圆角 6 · 内边距 3/7 · 字号 9.5 semibold · 间距 4 · 单行不换行；
 *   底色 = 色相 14%、描边 = 色相 30%、文字 = 色相提亮（这里用 `color-mix` 近似「提亮 35%」）
 * - **硬标签**（只给队伍 Head 用）：实色底 + `#0A0D13` 文字，避免和卡片内标签抢层级
 * - 排序：自己 → 小队 → 已标记 → 遇到过 → 生涯隐藏 → 连胜/连败 → 极高胜率 → 优异 → 单杀 → 好抓 → 闪现异位 → K 头
 * - 溢出：一行最多 4 个，其余折叠成中性「+n」，hover 展开
 *
 * 数据来源：`summarizePlayer()` 从每人最近 20 局算出来的场均指标。字段缺失（null）时对应标签不渲染，
 * 不猜、不编。需要「详情/本地记录」的标签（好抓、遇到过、已标记）当前没有数据源，因此不会出现。
 */

/** 设计稿给每个标签定的色相（软标签用 14% 底 + 30% 描边 + 提亮文字） */
export const TAG_COLORS = {
  self: '#FF3B2F',
  /** 小队 A–J（设计稿同色带） */
  premade: [
    '#48E5DB',
    '#628AFF',
    '#D4DE17',
    '#2EDA3E',
    '#FF8A3D',
    '#FF6FD8',
    '#9B7BFF',
    '#4FC3F7',
    '#E8A93C',
    '#7BE3B0'
  ] as const,
  tagged: '#B48CFF',
  met: '#5CACEA',
  privacy: '#94A3B8',
  winningStreak: '#35C08A',
  losingStreak: '#E05568',
  highWinRate: '#F2C14E',
  greatPerformance: '#FF7A5C',
  hardGank: '#3FB6C4',
  easyGank: '#D08A3C',
  veryEasyGank: '#E05568',
  soloKills: '#D96BFF',
  suspiciousFlash: '#7C6BFF',
  killDamageHigh: '#FF9E4F',
  killDamageLow: '#9AA6B8',
  /** 场均数据类（设计稿 TAGS 没有逐个给色，这里取同族色相，保持与面板 4.5:1 对比） */
  teamDamage: '#E0715F',
  teamDamageTaken: '#5FB98A',
  teamGold: '#D9A441',
  csPerMinute: '#A8B86A',
  damageGoldEfficiency: '#C98545',
  enemyMissingPings: '#D9C93C',
  visionScore: '#5B8FE0'
} as const

/** 队伍级（硬标签）色 */
export const TEAM_TAG_COLORS = {
  premadeCount: '#E8A93C',
  winRateTeam: '#35C08A',
  lossRateTeam: '#E05568'
} as const

export interface PlayerTag {
  /** 设计稿里的标签 id，便于以后做设置开关 */
  id: string
  text: string
  /** 色相（软标签据此派生底/描边/文字色） */
  color: string
}

/** 设计稿规定的排序权重（不在表里的排最后） */
const ORDER: string[] = [
  'self',
  'premade-team',
  'tagged',
  'met',
  'privacy',
  'winning-streak',
  'losing-streak',
  'high-win-rate',
  'great-performance',
  'easy-gank',
  'solo-kills',
  'suspicious-flash-position',
  'avg-kill-damage-eff',
  // 以下 7 个是「场均数据」类，设计稿排在表现类之后
  'avg-team-damage',
  'avg-team-damage-taken',
  'avg-team-gold',
  'avg-cs-per-minute',
  'avg-damage-gold-efficiency',
  'avg-enemy-missing-pings',
  'avg-vision-score'
]

/** 一行最多显示几个；其余折叠为 +n */
export const MAX_VISIBLE_TAGS = 4

/** 小队 A–J 的色相（partyId 1 → A） */
export function premadeColor(partyId: number): string {
  const index = ((Math.max(1, partyId) - 1) % TAG_COLORS.premade.length) | 0
  return TAG_COLORS.premade[index]
}

/**
 * 由玩家视图 + 汇总数据算出标签（已按设计稿排序）。
 * 目前能算的：自己 / 小队 / 连胜连败 / 极高胜率 / 单杀 / 闪现异位 / K 头·打工。
 * 「已标记 / 遇到过 / 好抓」需要本地记录或对局详情，暂无数据源 → 不产出。
 */
export function buildPlayerTags(player: PlayerView): PlayerTag[] {
  const summary: PlayerSummary | undefined = player.summary
  const tags: PlayerTag[] = []

  if (player.me) tags.push({ id: 'self', text: '自己', color: TAG_COLORS.self })
  if (player.party) {
    const id = Number(player.party.id) || 1
    const letter = String.fromCharCode(64 + (id > 26 ? ((id - 1) % 26) + 1 : id))
    tags.push({ id: 'premade-team', text: `小队 ${letter}`, color: premadeColor(id) })
  }

  if (summary) {
    const streak = summary.streak
    if (streak >= 3) {
      tags.push({
        id: 'winning-streak',
        text: `${streak} 连胜`,
        color: TAG_COLORS.winningStreak
      })
    } else if (streak <= -3) {
      tags.push({
        id: 'losing-streak',
        text: `${Math.abs(streak)} 连败`,
        color: TAG_COLORS.losingStreak
      })
    }

    if (summary.highWinRate) {
      tags.push({ id: 'high-win-rate', text: '极高胜率', color: TAG_COLORS.highWinRate })
    }

    if (summary.soloKills !== null && summary.soloKills > 0) {
      tags.push({
        id: 'solo-kills',
        text: `${summary.soloKills.toFixed(1)} 单杀`,
        color: TAG_COLORS.soloKills
      })
    }

    if (summary.flashBothPositions) {
      tags.push({
        id: 'suspicious-flash-position',
        text: '闪现异位',
        color: TAG_COLORS.suspiciousFlash
      })
    }

    if (summary.akariTier) {
      tags.push({
        id: 'great-performance',
        text: summary.akariTier === 'extraordinary' ? '通天代' : '优异',
        color: TAG_COLORS.greatPerformance
      })
    }

    const kdEff = summary.killDamageEfficiency
    if (kdEff !== null) {
      if (kdEff > 1.35) {
        tags.push({ id: 'avg-kill-damage-eff', text: 'K 头', color: TAG_COLORS.killDamageHigh })
      } else if (kdEff < 0.65) {
        tags.push({ id: 'avg-kill-damage-eff', text: '打工', color: TAG_COLORS.killDamageLow })
      }
    }
  }

  /* ---- 场均数据类（设计稿说「全部默认开启」，7 个都给） ---- */
  if (summary) {
    const push = (id: string, text: string, color: string): void => {
      tags.push({ id, text, color })
    }
    if (summary.teamDamageShare !== null) {
      push(
        'avg-team-damage',
        `伤害 ${Math.round(summary.teamDamageShare * 100)}%`,
        TAG_COLORS.teamDamage
      )
    }
    if (summary.teamDamageTakenShare !== null) {
      push(
        'avg-team-damage-taken',
        `承伤 ${Math.round(summary.teamDamageTakenShare * 100)}%`,
        TAG_COLORS.teamDamageTaken
      )
    }
    if (summary.teamGoldShare !== null) {
      push('avg-team-gold', `经济 ${Math.round(summary.teamGoldShare * 100)}%`, TAG_COLORS.teamGold)
    }
    if (summary.csPerMinute !== null) {
      push(
        'avg-cs-per-minute',
        `${summary.csPerMinute.toFixed(1)} 补兵 / 分`,
        TAG_COLORS.csPerMinute
      )
    }
    if (summary.damageGoldEfficiency !== null) {
      push(
        'avg-damage-gold-efficiency',
        `伤转率 ${summary.damageGoldEfficiency}%`,
        TAG_COLORS.damageGoldEfficiency
      )
    }
    if (summary.enemyMissingPings !== null) {
      push(
        'avg-enemy-missing-pings',
        `问号 ${summary.enemyMissingPings.toFixed(1)} 次`,
        TAG_COLORS.enemyMissingPings
      )
    }
    if (summary.visionScore !== null) {
      push('avg-vision-score', `视野分 ${summary.visionScore}`, TAG_COLORS.visionScore)
    }
  }

  return tags.sort((a, b) => {
    const ai = ORDER.indexOf(a.id)
    const bi = ORDER.indexOf(b.id)
    return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi)
  })
}

/** 按设计稿的溢出规则切分：前 4 个可见，其余折成 +n */
export function splitTags(tags: PlayerTag[]): { visible: PlayerTag[]; overflow: number } {
  if (tags.length <= MAX_VISIBLE_TAGS) return { visible: tags, overflow: 0 }
  return { visible: tags.slice(0, MAX_VISIBLE_TAGS), overflow: tags.length - MAX_VISIBLE_TAGS }
}

/** 软标签的样式：底色 14%、描边 30%、文字提亮（设计稿「软标签」规范） */
export function softTagStyle(color: string): Record<string, string> {
  return {
    '--tag-color': color,
    background: `color-mix(in srgb, ${color} 14%, transparent)`,
    borderColor: `color-mix(in srgb, ${color} 30%, transparent)`,
    color: `color-mix(in srgb, ${color} 65%, white)`
  }
}

/** 硬标签的样式：实色底 + #0A0D13 文字（只给队伍 Head 用） */
export function hardTagStyle(color: string): Record<string, string> {
  return { background: color, color: '#0A0D13' }
}

/** 队伍级硬标签（设计稿 Section 三）：3 个 */
export function buildTeamTags(team: TeamView): { id: string; text: string; color: string }[] {
  return (team.tags ?? []).map((tag) => ({
    id: tag.text,
    text: tag.text,
    color: tag.color
  }))
}
