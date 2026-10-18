/**
 * 对局详情「详尽」tab 的一行行数据（10 列玩家 × N 个统计项）。
 *
 * 从 `useMatchDetail.ts` 抽出来的第四层（原来约 70 行）。取值优先级保持原样：
 * LCU `participants[].stats`（对局详情，字段最全且与本局严格一致）
 * → SGP participant（含 `challenges` / `missions` / `PlayerBehavior`，LCU 没有的从这里补）。
 */
import type { Participant, Player } from '@renderer/types/match'
import type { DetailPlayer } from './types'

/** 只用到这些字段（computeMatchAkariScores 的返回类型是 AkariScore） */
export interface AkariScoreLike {
  total?: number
  kdaScore?: number
  winRateScore?: number
  dmgScore?: number
  dmgTakenScore?: number
  healingScore?: number
  csScore?: number
  goldScore?: number
  participationScore?: number
  visionScore?: number
}

export interface DetailPlayersInput {
  participants: Participant[]
  /** SGP SUMMARY 的 participants（有 challenges 等，优先用它） */
  sgpSummaryParticipants?: Record<string, unknown>[]
  /** SGP DETAILS 的 participants（没有 SUMMARY 时退回） */
  sgpDetailParticipants?: Record<string, unknown>[]
  identityOf: (participantId: number) => Player | undefined
  championOf: (championId?: number) => { icon: string; initial: string } | null | undefined
  /** puuid → Akari 评分（我们自己算的 10 项） */
  akariScores: Map<string, AkariScoreLike | undefined>
}

export function buildDetailPlayers(input: DetailPlayersInput): DetailPlayer[] {
  const sgpByPuuid = new Map<string, Record<string, unknown>>()
  // 优先用 SUMMARY（带 challenges/missions/PlayerBehavior），没有就退回 DETAILS
  const sgpParticipants = input.sgpSummaryParticipants ?? input.sgpDetailParticipants ?? []
  for (const participant of sgpParticipants) {
    const record = participant as unknown as Record<string, unknown>
    sgpByPuuid.set(String(record.puuid ?? ''), record)
  }

  return input.participants.map((participant) => {
    const identity = input.identityOf(participant.participantId)
    const puuid = identity?.puuid ?? ''
    const champion = input.championOf(participant.championId)
    const sgp = sgpByPuuid.get(puuid)
    const sgpChallenges = (sgp?.challenges ?? {}) as Record<string, unknown>
    const sgpMissions = (sgp?.missions ?? {}) as Record<string, unknown>
    const sgpBehavior = (sgp?.PlayerBehavior ?? {}) as Record<string, unknown>
    const stats = (participant.stats ?? {}) as unknown as Record<string, unknown>
    // 顺序：SGP 的杂项 → LCU stats（对局详情，两者重名时以 LCU 为准）
    const values: Record<string, unknown> = {
      ...sgpChallenges,
      ...sgpMissions,
      ...sgpBehavior,
      ...(sgp ?? {}),
      ...stats
    }

    // 我们自己补的字段
    const damage = Number(stats.totalDamageDealtToChampions ?? 0)
    const gold = Number(stats.goldEarned ?? 0)
    values.damageGoldEfficiency = gold > 0 ? damage / gold : 0
    const score = input.akariScores.get(puuid)
    if (score) {
      values.akariScore = score.total
      values.akariKdaScore = score.kdaScore
      values.akariWinRateScore = score.winRateScore
      values.akariDmgScore = score.dmgScore
      values.akariDmgTakenScore = score.dmgTakenScore
      values.akariHealingScore = score.healingScore
      values.akariCsScore = score.csScore
      values.akariGoldScore = score.goldScore
      values.akariParticipationScore = score.participationScore
      values.akariVisionScore = score.visionScore
    }

    return {
      participantId: participant.participantId,
      puuid,
      name: identity?.gameName || identity?.summonerName || '未知玩家',
      championIcon: champion?.icon ?? '',
      initial: champion?.initial ?? '?',
      values
    }
  })
}
