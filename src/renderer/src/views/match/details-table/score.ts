import type { Participant, Player } from '@renderer/types/match'

/**
 * Akari Score —— 移植 LeagueAkari 的算法口径。
 *
 * 算法与权重逐项照抄 `E:\code3\LeagueAkari\src\shared\data-adapter\analysis\player\`：
 * - `constants.ts`（基线、权重、满分）
 * - `scoring.ts`（线性/开方打分函数）
 * - `single\akari.ts`（九个分项求和，总分满分 17）
 *
 * **唯一的口径差异**（必须知道，否则分数不能和 Akari 逐位对比）：
 * Akari 用「理应贡献（expected contribution）」做分母 —— 那个分母来自它对英雄/位置的基线模型，
 * 我们没有这份数据。这里用**本局本队平均水平**做分母（`value / 队伍平均`）：
 * - 队内平均 = 比率 1.0
 * - 比率 0.5（只有队均一半）得 0 分，比率 1.5（比队均高一半）拿满这一项
 * Akari 原本是「1.0 = 起评、2.0 = 满分」，因为它的 1.0 是「理应」而不是「队均」；
 * 换成队均做分母后必须把区间挪到平均线两侧，否则一个队内平均水平的人会在每项都拿 0 分。
 *
 * 设计稿里同一局 10 个人给出 4.80 ~ 15.04 这种互相不同的分数，正是这种队内标准化的结果。
 */

/** 各项满分（合计 17） */
export const AKARI_SCORE_MAX = 17

const KDA_BASELINE = 2
const KDA_WEIGHT = 3 / 7
const KDA_MAX = 1
const WIN_RATE_BASELINE = 0.5
const WIN_RATE_WEIGHT = 1
const DAMAGE_WEIGHT = 3
const DAMAGE_TAKEN_WEIGHT = 2
const HEALING_MIN_RATIO = 0.2
const HEALING_FULL_RATIO = 1.4
const HEALING_MAX = 2
const CS_MIN_PER_MINUTE = 5
const CS_FULL_PER_MINUTE = 10
const CS_MAX = 2
const GOLD_WEIGHT = 2
const GOLD_FULL_RATIO = 1.5
const PARTICIPATION_MIN_SHARE = 0.3
const PARTICIPATION_WEIGHT = 2
const VISION_MAX = 2
/** 满分所需的「队内平均倍数」（见文件头注释：Akari 是 2.0×理应贡献，这里换成了 1.5×队均） */
const STANDARD_FULL_RATIO = 1.5
/** 起评分倍数（低于它得 0 分） */
const BASELINE_RATIO = 0.5

export interface AkariScore {
  kdaScore: number
  winRateScore: number
  dmgScore: number
  dmgTakenScore: number
  healingScore: number
  csScore: number
  goldScore: number
  participationScore: number
  visionScore: number
  total: number
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(Math.min(value, max), min)
}

/** 把 [min, max] 的数值线性映射到 [0, maxScore] */
function linearRange(value: number, min: number, max: number, maxScore: number): number {
  if (max === min) return 0
  return ((clamp(value, min, max) - min) / (max - min)) * maxScore
}

function scoreExpectedContribution(ratio: number, fullRatio: number, maxScore: number): number {
  return linearRange(ratio, BASELINE_RATIO, fullRatio, maxScore)
}

function scoreKda(kda: number): number {
  return clamp(Math.sqrt(Math.max(kda - KDA_BASELINE, 0)) * KDA_WEIGHT, 0, KDA_MAX)
}

function scoreWinRate(winRate: number): number {
  return linearRange(winRate, WIN_RATE_BASELINE, 1, WIN_RATE_WEIGHT)
}

function scoreHealing(ratio: number, teamSize: number): number {
  const full = teamSize === 1 ? 1 : HEALING_FULL_RATIO
  return linearRange(ratio, HEALING_MIN_RATIO, full, HEALING_MAX)
}

function scoreCsPerMinute(csPerMinute: number): number {
  return linearRange(csPerMinute, CS_MIN_PER_MINUTE, CS_FULL_PER_MINUTE, CS_MAX)
}

function scoreParticipation(share: number): number {
  return linearRange(share, PARTICIPATION_MIN_SHARE, 1, PARTICIPATION_WEIGHT)
}

/** 一局里某个玩家的原始输入 */
interface ScoreInput {
  kills: number
  deaths: number
  assists: number
  win: boolean
  damage: number
  damageTaken: number
  healing: number
  cs: number
  gold: number
  vision: number
  /** 队伍总击杀（算参团率） */
  teamKills: number
  /** 队友人数（含自己） */
  teamSize: number
  durationSeconds: number
  /** 队内平均（同队其他人+自己） */
  teamAverage: {
    damage: number
    damageTaken: number
    gold: number
    vision: number
  }
}

function kdaRatio(kills: number, deaths: number, assists: number): number {
  return (kills + assists) / Math.max(1, deaths)
}

export function computeAkariScore(input: ScoreInput): AkariScore {
  const participation = input.teamKills
    ? clamp((input.kills + input.assists) / input.teamKills, 0, 1)
    : 0
  const minutes = Math.max(1, input.durationSeconds / 60)
  const ratio = (value: number, average: number): number =>
    average > 0 ? value / average : BASELINE_RATIO

  const kdaScore = scoreKda(kdaRatio(input.kills, input.deaths, input.assists))
  const winRateScore = scoreWinRate(input.win ? 1 : 0)
  const dmgScore = scoreExpectedContribution(
    ratio(input.damage, input.teamAverage.damage),
    STANDARD_FULL_RATIO,
    DAMAGE_WEIGHT
  )
  const dmgTakenScore = scoreExpectedContribution(
    ratio(input.damageTaken, input.teamAverage.damageTaken),
    STANDARD_FULL_RATIO,
    DAMAGE_TAKEN_WEIGHT
  )
  const healingScore = scoreHealing(
    ratio(input.healing, input.teamAverage.damageTaken),
    input.teamSize
  )
  const csScore = scoreCsPerMinute(input.cs / minutes)
  const goldScore = scoreExpectedContribution(
    ratio(input.gold, input.teamAverage.gold),
    GOLD_FULL_RATIO,
    GOLD_WEIGHT
  )
  const participationScore = scoreParticipation(participation)
  const visionScore = scoreExpectedContribution(
    ratio(input.vision, input.teamAverage.vision),
    STANDARD_FULL_RATIO,
    VISION_MAX
  )

  const total =
    kdaScore +
    winRateScore +
    dmgScore +
    dmgTakenScore +
    healingScore +
    csScore +
    goldScore +
    participationScore +
    visionScore

  return {
    kdaScore,
    winRateScore,
    dmgScore,
    dmgTakenScore,
    healingScore,
    csScore,
    goldScore,
    participationScore,
    visionScore,
    total
  }
}

/**
 * 给一局里的 10 个人算分。
 * 入参直接用 LCU 的 `participants` + `participantIdentities`（puuid 用来连线）。
 */
export function computeMatchAkariScores(details: {
  participants: Participant[]
  participantIdentities: { participantId: number; player: Player }[]
  gameDuration: number
}): Map<string, AkariScore> {
  const result = new Map<string, AkariScore>()
  const identityOf = (participantId: number): Player | undefined =>
    details.participantIdentities.find((item) => item.participantId === participantId)?.player

  const teamOf = new Map<number, Participant[]>()
  for (const participant of details.participants) {
    const list = teamOf.get(participant.teamId) ?? []
    list.push(participant)
    teamOf.set(participant.teamId, list)
  }

  for (const [teamId, members] of teamOf) {
    const size = Math.max(1, members.length)
    const average = (pick: (item: Participant) => number): number =>
      members.reduce((sum, item) => sum + pick(item), 0) / size
    const teamAverage = {
      damage: average((item) => item.stats?.totalDamageDealtToChampions ?? 0),
      damageTaken: average((item) => item.stats?.totalDamageTaken ?? 0),
      gold: average((item) => item.stats?.goldEarned ?? 0),
      vision: average((item) => item.stats?.visionScore ?? 0)
    }
    const teamKills = members.reduce((sum, item) => sum + (item.stats?.kills ?? 0), 0)

    for (const participant of members) {
      const stats = participant.stats
      const player = identityOf(participant.participantId)
      if (!stats || !player?.puuid) continue
      result.set(
        player.puuid,
        computeAkariScore({
          kills: stats.kills ?? 0,
          deaths: stats.deaths ?? 0,
          assists: stats.assists ?? 0,
          win: Boolean(stats.win),
          damage: stats.totalDamageDealtToChampions ?? 0,
          damageTaken: stats.totalDamageTaken ?? 0,
          healing: stats.totalHeal ?? 0,
          cs: (stats.totalMinionsKilled ?? 0) + (stats.neutralMinionsKilled ?? 0),
          gold: stats.goldEarned ?? 0,
          vision: stats.visionScore ?? 0,
          teamKills,
          teamSize: size,
          durationSeconds: details.gameDuration ?? 0,
          teamAverage
        })
      )
    }
    void teamId
  }

  return result
}
