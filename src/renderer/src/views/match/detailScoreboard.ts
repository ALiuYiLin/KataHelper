/**
 * 对局详情的「战绩标签」与「记分板」。
 *
 * 从 `useMatchDetail.ts` 抽出来的第七层（原来约 180 行）。
 *
 * 标签口径（全部真实字段，不编）：
 * - MVP：胜方按 `击杀×3 + 助攻×1.2 − 死亡×1.5 + 伤害/2000 + 视野/20 + 补刀/50` 打分取最高
 * - 双杀/三杀/四杀/五杀：`stats.doubleKills` 等
 * - 单杀xN：总击杀扣掉多杀占用的人头
 * - 最高伤害 / 承伤 / 治疗 / 补刀 / 参团：全场 10 人取最大（并列都给）
 * - 完美KDA：0 死亡
 * 「最高护盾」设计稿里有，但 LCU 没有护盾字段，所以不做。
 */
import { getItemIconUrl, getSpellIconUrl } from '@renderer/store'
import { MAX_BADGES, resolveBadge } from '@renderer/components/ui/badge'
import { kdaText, perMinute } from '@renderer/utils/format'
import type { Game, Participant, Player } from '@renderer/types/match'
import type { RuneVisual, ScoreboardPlayer, TeamBlock } from './types'
import { TEAM_BLUE, TEAM_RED, formatDamage } from './detailFormat'

export interface BadgeInput {
  participants: Participant[]
  game: Game | null
  csOf: (participant: Participant) => number
  participationOf: (participant: Participant) => number
}

/** participantId → 标签文案（已截断到 MAX_BADGES） */
export function buildBadgeLabels(input: BadgeInput): Map<number, string[]> {
  const list = input.participants
  const result = new Map<number, string[]>()
  if (!list.length) return result

  const damageOf = (item: Participant): number => item.stats?.totalDamageDealtToChampions ?? 0
  const maxDamage = Math.max(0, ...list.map(damageOf))
  const maxTaken = Math.max(0, ...list.map((item) => item.stats?.totalDamageTaken ?? 0))
  const maxHeal = Math.max(0, ...list.map((item) => item.stats?.totalHeal ?? 0))
  const maxCs = Math.max(0, ...list.map(input.csOf))
  const maxParticipation = Math.max(0, ...list.map(input.participationOf))

  const winTeam = (input.game?.teams ?? []).find(
    (item) => String(item.win).toLowerCase() === 'win'
  )?.teamId
  const pool = winTeam ? list.filter((item) => item.teamId === winTeam) : list
  const score = (item: Participant): number => {
    const stats = item.stats
    return (
      (stats?.kills ?? 0) * 3 +
      (stats?.assists ?? 0) * 1.2 -
      (stats?.deaths ?? 0) * 1.5 +
      damageOf(item) / 2000 +
      (stats?.visionScore ?? 0) / 20 +
      input.csOf(item) / 50
    )
  }
  const mvp = pool.reduce((best, item) => (score(item) > score(best) ? item : best), pool[0])

  for (const item of list) {
    const stats = item.stats
    const labels: string[] = []
    if (item.participantId === mvp?.participantId) labels.push('MVP')

    const penta = stats?.pentaKills ?? 0
    const quadra = stats?.quadraKills ?? 0
    const triple = stats?.tripleKills ?? 0
    const double = stats?.doubleKills ?? 0
    if (penta > 0) labels.push(`五杀x${penta}`)
    else if (quadra > 0) labels.push(`四杀x${quadra}`)
    else if (triple > 0) labels.push(`三杀x${triple}`)
    else if (double > 0) labels.push(`双杀x${double}`)

    const singles = (stats?.kills ?? 0) - (double * 2 + triple * 3 + quadra * 4 + penta * 5)
    if (singles > 0) labels.push(`单杀x${singles}`)

    if (maxDamage > 0 && damageOf(item) === maxDamage) labels.push('最高伤害')
    if (maxTaken > 0 && (stats?.totalDamageTaken ?? 0) === maxTaken) labels.push('最高承伤')
    if (maxHeal > 0 && (stats?.totalHeal ?? 0) === maxHeal) labels.push('最高治疗')
    if (maxCs > 0 && input.csOf(item) === maxCs) labels.push('最高补刀')
    if (maxParticipation > 0 && input.participationOf(item) === maxParticipation) {
      labels.push('最高参团')
    }
    if ((stats?.deaths ?? 0) === 0) labels.push('完美KDA')

    result.set(item.participantId, labels.slice(0, MAX_BADGES))
  }
  return result
}

export interface TeamsInput {
  participants: Participant[]
  game: Game | null
  badgeLabels: Map<number, string[]>
  identityOf: (participantId: number) => Player | undefined
  championOf: (championId?: number) => { name: string; icon: string; initial: string } | null
  isMe: (participant: Participant) => boolean
  runeVisual: (perkId?: number) => RuneVisual | null
  rankOf: (player?: Player) => string
  csOf: (participant: Participant) => number
  participationOf: (participant: Participant) => number
  teamMembers: (teamId: number) => Participant[]
  teamKills: (teamId: number) => number
  teamWin: (teamId: number) => boolean
  teamStat: (
    teamId: number,
    key:
      | 'towerKills'
      | 'inhibitorKills'
      | 'dragonKills'
      | 'baronKills'
      | 'hordeKills'
      | 'riftHeraldKills'
  ) => number
  firstObjectivesText: (teamId: number) => string
}

export function buildTeams(input: TeamsInput): TeamBlock[] {
  const list = input.participants
  if (!list.length) return []
  const maxDamage = Math.max(0, ...list.map((item) => item.stats?.totalDamageDealtToChampions ?? 0))
  const maxDamageTaken = Math.max(0, ...list.map((item) => item.stats?.totalDamageTaken ?? 0))

  /** LCU 的 timeline.lane → 中文分路（拿不到就是空串，界面上不显示） */
  function laneLabelOf(participant: Participant): string {
    const lane = String(participant.timeline?.lane ?? '').toUpperCase()
    const role = String(participant.timeline?.role ?? '').toUpperCase()
    if (lane === 'JUNGLE') return '打野'
    if (lane === 'TOP') return '上单'
    if (lane === 'MIDDLE' || lane === 'MID') return '中路'
    if (lane === 'UTILITY') return '辅助'
    if (lane === 'BOTTOM' || lane === 'BOT') return role.includes('SUPPORT') ? '辅助' : '下路'
    return ''
  }

  /** LCU stats 里的三项伤害 → 百分比（合计为 0 时全 0） */
  function partsOf(
    stats: Participant['stats'] | undefined,
    suffix: 'DealtToChampions' | 'Taken'
  ): { physical: number; magic: number; true: number } {
    const physical = Number(stats?.[`physicalDamage${suffix}` as keyof typeof stats] ?? 0)
    const magic = Number(stats?.[`magicDamage${suffix}` as keyof typeof stats] ?? 0)
    const trueDamage = Number(stats?.[`trueDamage${suffix}` as keyof typeof stats] ?? 0)
    const total = physical + magic + trueDamage || 1
    return {
      physical: (physical / total) * 100,
      magic: (magic / total) * 100,
      true: (trueDamage / total) * 100
    }
  }

  function toScoreboardPlayer(
    participant: Participant,
    maxDamageValue: number,
    maxDamageTakenValue: number
  ): ScoreboardPlayer {
    const stats = participant.stats
    const identity = input.identityOf(participant.participantId)
    const champion = input.championOf(participant.championId)
    const damage = stats?.totalDamageDealtToChampions ?? 0
    const damageTaken = stats?.totalDamageTaken ?? 0
    const cs = input.csOf(participant)
    const gold = stats?.goldEarned ?? 0
    const duration = input.game?.gameDuration ?? 0
    const badges = input.badgeLabels.get(participant.participantId) ?? []
    return {
      participantId: participant.participantId,
      puuid: identity?.puuid ?? '',
      teamId: participant.teamId,
      isMe: input.isMe(participant),
      name: identity?.gameName || identity?.summonerName || '未知玩家',
      championId: participant.championId,
      championName: champion?.name ?? '',
      championIcon: champion?.icon ?? '',
      initial: champion?.initial ?? '?',
      level: stats?.champLevel ?? 0,
      spellIcons: [getSpellIconUrl(participant.spell1Id), getSpellIconUrl(participant.spell2Id)],
      primaryRune: input.runeVisual(stats?.perkPrimaryStyle),
      keystoneRune: input.runeVisual(stats?.perk0),
      subRune: input.runeVisual(stats?.perkSubStyle),
      rank: input.rankOf(identity),
      badges: badges.map((label) => {
        const style = resolveBadge(label)
        return {
          label,
          icon: style.icon,
          background: style.background,
          color: style.color,
          iconColor: style.iconColor
        }
      }),
      kda: kdaText(stats?.kills, stats?.deaths, stats?.assists),
      lane: laneLabelOf(participant),
      participation: input.participationOf(participant),
      damage,
      damageText: formatDamage(damage),
      damagePercent: maxDamageValue ? (damage / maxDamageValue) * 100 : 0,
      damageTaken,
      damageTakenText: formatDamage(damageTaken),
      damageTakenPercent: maxDamageTakenValue ? (damageTaken / maxDamageTakenValue) * 100 : 0,
      // 设计稿的伤害条按「物理 / 魔法 / 真实」三段着色，占比按各自合计归一
      damageParts: partsOf(stats, 'DealtToChampions'),
      takenParts: partsOf(stats, 'Taken'),
      gold,
      goldText: formatDamage(gold),
      goldPerMin: `${perMinute(gold, duration).toFixed(0)}/分`,
      cs,
      csPerMin: `${perMinute(cs, input.game?.gameDuration ?? 0).toFixed(1)}/分`,
      vision: stats?.visionScore ?? 0,
      items: [
        stats?.item0,
        stats?.item1,
        stats?.item2,
        stats?.item3,
        stats?.item4,
        stats?.item5
      ].map((id) => (id ? getItemIconUrl(id) : null)),
      trinket: stats?.item6 ? getItemIconUrl(stats.item6) : null
    }
  }

  return [TEAM_BLUE, TEAM_RED].map((teamId) => {
    const members = input.teamMembers(teamId)
    const gold = members.reduce((sum, item) => sum + (item.stats?.goldEarned ?? 0), 0)
    const team = (input.game?.teams ?? []).find((item) => item.teamId === teamId)
    const deaths = members.reduce((sum, item) => sum + (item.stats?.deaths ?? 0), 0)
    const assists = members.reduce((sum, item) => sum + (item.stats?.assists ?? 0), 0)
    return {
      teamId,
      name: teamId === TEAM_BLUE ? '蓝色方' : '红色方',
      win: input.teamWin(teamId),
      kills: input.teamKills(teamId),
      deaths,
      assists,
      gold,
      goldText: formatDamage(gold),
      towerKills: input.teamStat(teamId, 'towerKills'),
      // 顺序对齐设计稿：塔 / 水晶 / 小龙 / 大龙 / 巢虫 / 先锋
      objectives: [
        { icon: 'castle', label: '防御塔', count: input.teamStat(teamId, 'towerKills') },
        { icon: 'gem', label: '水晶', count: input.teamStat(teamId, 'inhibitorKills') },
        { icon: 'flame', label: '小龙', count: input.teamStat(teamId, 'dragonKills') },
        { icon: 'crown', label: '大龙', count: input.teamStat(teamId, 'baronKills') },
        { icon: 'bug', label: '虚空巢虫', count: input.teamStat(teamId, 'hordeKills') },
        { icon: 'shield', label: '峡谷先锋', count: input.teamStat(teamId, 'riftHeraldKills') }
      ],
      firstText: input.firstObjectivesText(teamId),
      bans: (team?.bans ?? []).map((ban) => {
        const hit = input.championOf(ban.championId)
        return {
          championId: ban.championId,
          name: hit?.name ?? '',
          icon: hit?.icon ?? ''
        }
      }),
      players: members.map((item) => toScoreboardPlayer(item, maxDamage, maxDamageTaken))
    }
  })
}
