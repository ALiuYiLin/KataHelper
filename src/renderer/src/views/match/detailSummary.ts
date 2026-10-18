/**
 * 对局详情的三张概览卡：伤害构成 / 我的表现 / 队伍数据对比。
 *
 * 从 `useMatchDetail.ts` 抽出来（原来 L308..412，约 105 行）。
 * 全是纯派生：参与者 + 队伍统计 → 卡片要的百分比与文案。
 *
 * 两处 **mock 是有意保留的**（数据源确实没有）：
 * - `rating`（评分）：`totalPlayerScore` 实测恒为 0
 * - `note` 的后半句（全服/同位置百分位）：没有对应接口
 */
import type { Participant } from '@renderer/types/match'
import { kdaRatio, kdaText, perMinute } from '@renderer/utils/format'
import { formatDamage, TEAM_BLUE, TEAM_RED } from './detailFormat'
import { PERCENTILE_NOTE_MOCK, RATING_MOCK } from './mock'
import type { CompareRow, DamageSummary, MyPerformance } from './types'

export interface SummaryInput {
  gameDuration?: number
  me: Participant | undefined
  myTeamId: number | undefined
  enemyTeamId: number | undefined
  teamMembers: (teamId: number) => Participant[]
  teamDamage: (teamId: number) => number
  teamKills: (teamId: number) => number
  teamGold: (teamId: number) => number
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
  csOf: (participant: Participant) => number
  participationOf: (participant: Participant) => number
}

/** 我方 / 敌方的伤害构成与占比 */
export function buildDamageSummary(input: SummaryInput): DamageSummary {
  const myTeam = input.myTeamId
  const members = myTeam === undefined ? [] : input.teamMembers(myTeam)
  const sumOf = (
    key:
      | 'physicalDamageDealtToChampions'
      | 'magicDamageDealtToChampions'
      | 'trueDamageDealtToChampions'
  ): number => members.reduce((sum, item) => sum + (item.stats?.[key] ?? 0), 0)
  const rows: { label: string; value: number; tone: string }[] = [
    { label: '物理伤害', value: sumOf('physicalDamageDealtToChampions'), tone: 'var(--loss)' },
    {
      label: '魔法伤害',
      value: sumOf('magicDamageDealtToChampions'),
      tone: 'var(--badge-triple-bg)'
    },
    { label: '真实伤害', value: sumOf('trueDamageDealtToChampions'), tone: 'var(--blade-gold)' }
  ]
  const total = rows.reduce((sum, row) => sum + row.value, 0)
  // 队伍伤害的两端用同样的三项之和，这样卡片里的「总计」和「队伍伤害」的 A 侧是同一个数
  const enemyTotal = input.enemyTeamId === undefined ? 0 : input.teamDamage(input.enemyTeamId)
  const both = total + enemyTotal || 1
  return {
    totalText: formatDamage(total),
    parts: rows.map((row) => ({
      label: row.label,
      percent: total ? Math.round((row.value / total) * 100) : 0,
      text: formatDamage(row.value),
      tone: row.tone
    })),
    mineText: formatDamage(total),
    theirsText: formatDamage(enemyTotal),
    minePercent: (total / both) * 100
  }
}

/** 我的表现（伤害占比 / 队内伤害排名 / KDA / 参团 / 视野 / 补刀） */
export function buildMyPerformance(input: SummaryInput): MyPerformance {
  const participant = input.me
  const stats = participant?.stats
  const myTeam = input.myTeamId
  const members = myTeam === undefined ? [] : input.teamMembers(myTeam)
  const mine = stats?.totalDamageDealtToChampions ?? 0
  const teamTotal = members.reduce(
    (sum, item) => sum + (item.stats?.totalDamageDealtToChampions ?? 0),
    0
  )
  const share = teamTotal ? Math.round((mine / teamTotal) * 100) : 0
  const rank =
    1 + members.filter((item) => (item.stats?.totalDamageDealtToChampions ?? 0) > mine).length
  const cs = participant ? input.csOf(participant) : 0
  return {
    // TODO(数据源): 评分没有接口（totalPlayerScore 实测恒为 0），见 mock.ts
    rating: RATING_MOCK,
    sharePercent: share,
    damageRank: rank,
    kda: kdaText(stats?.kills, stats?.deaths, stats?.assists),
    kdaRatio: kdaRatio(stats?.kills, stats?.deaths, stats?.assists).toFixed(2),
    participation: participant ? input.participationOf(participant) : 0,
    vision: stats?.visionScore ?? 0,
    cs,
    csPerMin: `${perMinute(cs, input.gameDuration ?? 0).toFixed(1)}/分`,
    // 前半句真算，后半句 → TODO(数据源): 没有全服/同位置百分位统计
    note: `伤害占比 ${share}% · 全队第 ${rank} · ${PERCENTILE_NOTE_MOCK}`
  }
}

/** 队伍数据对比（击杀 / 经济 / 塔 / 小龙 / 大龙 / 先锋） */
export function buildTeamCompare(input: SummaryInput): CompareRow[] {
  const rows: { label: string; a: number; b: number; text?: (value: number) => string }[] = [
    { label: '击杀', a: input.teamKills(TEAM_BLUE), b: input.teamKills(TEAM_RED) },
    {
      label: '经济',
      a: input.teamGold(TEAM_BLUE),
      b: input.teamGold(TEAM_RED),
      text: formatDamage
    },
    {
      label: '防御塔',
      a: input.teamStat(TEAM_BLUE, 'towerKills'),
      b: input.teamStat(TEAM_RED, 'towerKills')
    },
    {
      label: '小龙',
      a: input.teamStat(TEAM_BLUE, 'dragonKills'),
      b: input.teamStat(TEAM_RED, 'dragonKills')
    },
    {
      label: '大龙',
      a: input.teamStat(TEAM_BLUE, 'baronKills'),
      b: input.teamStat(TEAM_RED, 'baronKills')
    },
    {
      label: '峡谷先锋',
      a: input.teamStat(TEAM_BLUE, 'riftHeraldKills'),
      b: input.teamStat(TEAM_RED, 'riftHeraldKills')
    }
  ]
  return rows.map((row) => {
    const total = row.a + row.b
    const format = row.text ?? ((value: number): string => String(value))
    return {
      label: row.label,
      aText: format(row.a),
      bText: format(row.b),
      aPercent: total ? (row.a / total) * 100 : 0,
      bPercent: total ? (row.b / total) * 100 : 0
    }
  })
}
