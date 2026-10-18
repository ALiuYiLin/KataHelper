/**
 * 把一批对局汇总成玩家卡的「近期表现」。
 *
 * 从 `views/game/playerSummary.ts` 拆出来（纯函数，可用真实对局离线验证）。
 */
import type { Game } from '@renderer/types/match'
import { computeMatchAkariScores } from '@renderer/views/match/details-table/score'
import {
  numberOf,
  rawStat,
  round,
  type ChampionUsage,
  type PlayerSummary,
  type RecentMatch
} from '@renderer/common/metrics'

function participantOf(
  game: Game,
  puuid: string
): { participantId: number; stats: Record<string, unknown> } | null {
  const identity = (game.participantIdentities ?? []).find((item) => item.player?.puuid === puuid)
  if (!identity) return null
  const participant = (game.participants ?? []).find(
    (item) => item.participantId === identity.participantId
  )
  if (!participant) return null
  return {
    participantId: participant.participantId,
    stats: (participant.stats ?? {}) as unknown as Record<string, unknown>
  }
}

export function summarizePlayer(games: Game[], puuid: string): PlayerSummary {
  const empty: PlayerSummary = {
    games: 0,
    wins: 0,
    losses: 0,
    winRate: 0,
    kda: 0,
    kills: 0,
    deaths: 0,
    assists: 0,
    akari: 0,
    akariPercent: 0,
    recentMatches: [],
    soloKills: null,
    killDamageEfficiency: null,
    enemyMissingPings: null,
    visionScore: null,
    csPerMinute: null,
    teamDamageShare: null,
    teamDamageTakenShare: null,
    teamGoldShare: null,
    flashBothPositions: false,
    highWinRate: false,
    akariTier: null,
    damageGoldEfficiency: null,
    recent: [],
    streak: 0,
    championPool: []
  }
  if (!puuid) return empty

  let wins = 0
  let kills = 0
  let deaths = 0
  let assists = 0
  let akariTotal = 0
  let akariCount = 0
  const recent: ('W' | 'L')[] = []
  const recentMatches: RecentMatch[] = []
  // 标签用的累计器（null 表示这批数据里没这个字段）
  const sums = {
    soloKills: 0,
    soloKillsCount: 0,
    killDamageEff: 0,
    killDamageEffCount: 0,
    pings: 0,
    pingsCount: 0,
    vision: 0,
    visionCount: 0,
    csPerMin: 0,
    csPerMinCount: 0,
    damageShare: 0,
    damageTakenShare: 0,
    goldShare: 0,
    shareCount: 0
  }
  let dFlash = 0
  let fFlash = 0
  const pool = new Map<number, ChampionUsage>()

  for (const game of games) {
    const me = participantOf(game, puuid)
    if (!me) continue
    const stats = me.stats
    const win = Boolean(stats.win)
    if (win) wins += 1
    kills += numberOf(stats, 'kills')
    deaths += numberOf(stats, 'deaths')
    assists += numberOf(stats, 'assists')
    if (recent.length < 5) recent.push(win ? 'W' : 'L')

    // Akari：整局 10 人一起算（队内标准化的那套），再取我这个人的分
    try {
      const scores = computeMatchAkariScores({
        participants: game.participants ?? [],
        participantIdentities: game.participantIdentities ?? [],
        gameDuration: game.gameDuration ?? 0
      })
      const score = scores.get(puuid)
      if (score) {
        akariTotal += score.total
        akariCount += 1
      }
    } catch {
      // 单局算不出来就跳过，不影响其它统计
    }

    const championId = Number(
      (game.participants ?? []).find((item) => item.participantId === me.participantId)
        ?.championId ?? 0
    )
    /* ---- 标签指标（字段缺失就跳过，不瞎算） ---- */
    const teamId = Number(
      game.participants?.find((item) => item.participantId === me.participantId)?.teamId ?? 0
    )
    const mates = (game.participants ?? []).filter((item) => Number(item.teamId) === teamId)
    const teamKills = mates.reduce((sum, item) => sum + numberOf(item.stats as never, 'kills'), 0)
    const teamDamage = mates.reduce(
      (sum, item) => sum + numberOf(item.stats as never, 'totalDamageDealtToChampions'),
      0
    )
    const teamDamageTaken = mates.reduce(
      (sum, item) => sum + numberOf(item.stats as never, 'totalDamageTaken'),
      0
    )
    const teamGold = mates.reduce(
      (sum, item) => sum + numberOf(item.stats as never, 'goldEarned'),
      0
    )

    const myKills = numberOf(stats, 'kills')
    const damage = numberOf(stats, 'totalDamageDealtToChampions')
    const damageTaken = numberOf(stats, 'totalDamageTaken')
    const gold = numberOf(stats, 'goldEarned')
    if (teamDamage > 0 && damage > 0) {
      sums.damageShare += damage / teamDamage
      sums.damageTakenShare += damageTaken / Math.max(1, teamDamageTaken)
      sums.goldShare += gold / Math.max(1, teamGold)
      sums.shareCount += 1
      if (teamKills > 0) {
        // Akari 口径：击杀占比 ÷ 伤害占比
        const kdEff = myKills / teamKills / (damage / teamDamage)
        if (Number.isFinite(kdEff)) {
          sums.killDamageEff += kdEff
          sums.killDamageEffCount += 1
        }
      }
    }

    // SGP SUMMARY 把 soloKills 放在 challenges 里，LCU 详情才在 stats 顶层，两处都读
    const soloKills = rawStat(stats, 'soloKills') ?? rawStat(stats, 'challenges.soloKills')
    if (soloKills !== null) {
      sums.soloKills += soloKills
      sums.soloKillsCount += 1
    }
    const pings = rawStat(stats, 'pings.enemyMissingPings') ?? rawStat(stats, 'enemyMissingPings')
    if (pings !== null) {
      sums.pings += pings
      sums.pingsCount += 1
    }
    const vision = rawStat(stats, 'visionScore')
    if (vision !== null) {
      sums.vision += vision
      sums.visionCount += 1
    }
    const duration = Number(game.gameDuration ?? 0)
    const myCs = numberOf(stats, 'totalMinionsKilled') + numberOf(stats, 'neutralMinionsKilled')
    if (duration > 0) {
      sums.csPerMin += myCs / (duration / 60)
      sums.csPerMinCount += 1
    }

    // 闪现位：4 = 闪现
    const spell1 = Number(
      (game.participants ?? []).find((item) => item.participantId === me.participantId)?.spell1Id ??
        0
    )
    const spell2 = Number(
      (game.participants ?? []).find((item) => item.participantId === me.participantId)?.spell2Id ??
        0
    )
    if (spell1 === 4) dFlash += 1
    if (spell2 === 4) fFlash += 1

    // 卡片里的「最近对局」要能滚动看完全部 20 局，所以这里不截断
    recentMatches.push({
      championId,
      queueId: Number(game.queueId ?? 0),
      win,
      kda: `${numberOf(stats, 'kills')} / ${numberOf(stats, 'deaths')} / ${numberOf(stats, 'assists')}`
    })
    if (championId) {
      const usage = pool.get(championId) ?? { championId, games: 0, wins: 0, winRate: 0 }
      usage.games += 1
      if (win) usage.wins += 1
      usage.winRate = Math.round((usage.wins / usage.games) * 100)
      pool.set(championId, usage)
    }
  }

  const counted = games.filter((game) => Boolean(participantOf(game, puuid))).length
  if (!counted) return empty

  /*
   * 连胜/连败：从最近一局往前数同一结果，**用全部 20 局**而不是 recent（只留 5 条），
   * 否则 6 连胜会被算成 5 连胜。
   */
  let streak = 0
  let streakHead: boolean | null = null
  for (const game of games) {
    const mine = participantOf(game, puuid)
    if (!mine) continue
    const won = Boolean(mine.stats.win)
    if (streakHead === null) streakHead = won
    if (won !== streakHead) break
    streak += won ? 1 : -1
  }

  return {
    games: counted,
    wins,
    losses: counted - wins,
    winRate: Math.round((wins / counted) * 100),
    kda: round((kills + assists) / Math.max(1, deaths), 2),
    kills: round(kills / counted, 1),
    deaths: round(deaths / counted, 1),
    assists: round(assists / counted, 1),
    akari: akariCount ? round(akariTotal / akariCount, 2) : 0,
    akariPercent: akariCount ? Math.round((akariTotal / akariCount / 17) * 100) : 0,
    recentMatches,
    recent,
    // 标签指标：样本不足就给 null，标签自然不渲染
    soloKills: sums.soloKillsCount ? round(sums.soloKills / sums.soloKillsCount, 1) : null,
    killDamageEfficiency: sums.killDamageEffCount
      ? round(sums.killDamageEff / sums.killDamageEffCount, 2)
      : null,
    enemyMissingPings: sums.pingsCount ? round(sums.pings / sums.pingsCount, 1) : null,
    visionScore: sums.visionCount ? Math.round(sums.vision / sums.visionCount) : null,
    csPerMinute: sums.csPerMinCount ? round(sums.csPerMin / sums.csPerMinCount, 1) : null,
    teamDamageShare: sums.shareCount ? sums.damageShare / sums.shareCount : null,
    teamDamageTakenShare: sums.shareCount ? sums.damageTakenShare / sums.shareCount : null,
    teamGoldShare: sums.shareCount ? sums.goldShare / sums.shareCount : null,
    flashBothPositions: dFlash > 0 && fFlash > 0,
    highWinRate: counted >= 16 && Math.round((wins / counted) * 100) >= 85,
    /*
     * Akari Score 分档（照 Akari 的聚合口径）：
     * outstanding：总分 ≥ 6.5 且样本 ≥ 5；extraordinary：总分 ≥ 8 且样本 ≥ 8。
     */
    akariTier: (() => {
      if (!akariCount) return null
      const avg = akariTotal / akariCount
      if (avg >= 8 && akariCount >= 8) return 'extraordinary'
      if (avg >= 6.5 && akariCount >= 5) return 'outstanding'
      return null
    })(),
    /** 伤转率 = 英雄伤害 ÷ 金币（%） */
    damageGoldEfficiency: (() => {
      let totalDamage = 0
      let totalGold = 0
      for (const game of games) {
        const mine = participantOf(game, puuid)
        if (!mine) continue
        totalDamage += numberOf(mine.stats, 'totalDamageDealtToChampions')
        totalGold += numberOf(mine.stats, 'goldEarned')
      }
      return totalGold > 0 ? Math.round((totalDamage / totalGold) * 100) : null
    })(),
    streak,
    championPool: [...pool.values()].sort((a, b) => b.games - a.games || b.winRate - a.winRate)
  }
}
