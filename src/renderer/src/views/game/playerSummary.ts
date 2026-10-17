import type { Game } from '@renderer/types/match'
import { computeMatchAkariScores } from '@renderer/views/match/details-table/score'

/**
 * 一个玩家的「近期表现」汇总（设计稿 `m7MIwd` 的玩家卡要用）。
 *
 * 纯函数：输入是一批对局（本项目统一的 `Game` 形状）+ 目标 puuid，输出卡片要的全部数字。
 * 抽成纯函数的原因是**它必须能离线验证** —— 选人阶段才有卡片，而排队不是随时能做的，
 * 所以用 `scripts/verify-player-summary.mjs` 拿真实对局数据直接喂它。
 */

export interface ChampionUsage {
  championId: number
  games: number
  wins: number
  winRate: number
}

/** 最近一局的可展示信息（设计稿卡片的 CMatchHistory 段要 3 行：英雄 + 队列 + 胜负 + KDA） */
export interface RecentMatch {
  championId: number
  queueId: number
  win: boolean
  /** 形如 "8 / 2 / 12" */
  kda: string
}

export interface PlayerSummary {
  /** 参与统计的场次 */
  games: number
  wins: number
  losses: number
  /** 胜率百分比（0~100，整数） */
  winRate: number
  /** 场均 KDA 比（(K+A)/D，保留两位） */
  kda: number
  /** 场均 击杀/死亡/助攻（保留一位） */
  kills: number
  deaths: number
  assists: number
  /** Akari Score 的场均（满分 17，算法口径见 details-table/score.ts） */
  akari: number
  /** 归一到 0~100 的 Akari（卡片上按设计稿显示成 0~100 的整数） */
  akariPercent: number
  /** 最近对局明细（最新在前，最多 20 局；卡片里滚动查看） */
  recentMatches: RecentMatch[]

  /* ---- 标签系统（TAGS 设计稿）需要的场均指标；拿不到就是 null，对应标签不渲染 ---- */
  /** 场均单杀（1 位小数） */
  soloKills: number | null
  /** 击杀/伤害占比（>1.35 = K 头，<0.65 = 打工） */
  killDamageEfficiency: number | null
  /** 场均敌方消失信号 */
  enemyMissingPings: number | null
  /** 场均视野分 */
  visionScore: number | null
  /** 每分钟补刀 */
  csPerMinute: number | null
  /** 队伍伤害占比（0~1） */
  teamDamageShare: number | null
  /** 队伍承伤占比（0~1） */
  teamDamageTakenShare: number | null
  /** 队伍经济占比（0~1） */
  teamGoldShare: number | null
  /** 最近这些局里 D/F 两个闪现位都出现过 */
  flashBothPositions: boolean
  /** 场次够多且胜率 ≥85%（high-win-rate 标签） */
  highWinRate: boolean
  /** Akari Score 分档：outstanding / extraordinary（great-performance 标签） */
  akariTier: 'outstanding' | 'extraordinary' | null
  /** 伤转率 %（英雄伤害 ÷ 金币） */
  damageGoldEfficiency: number | null
  /** 最近 5 局的胜负，最新的在前 */
  recent: ('W' | 'L')[]
  /** 当前连胜（正数）或连败（负数） */
  streak: number
  /** 英雄池：按场次降序 */
  championPool: ChampionUsage[]
}

function round(value: number, digits: number): number {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

/** 找出某个 puuid 在这局里对应的 participant */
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

/** 读一个可能不存在的统计字段；返回 null 表示这批数据里没这个字段 */
function rawStat(stats: Record<string, unknown>, key: string): number | null {
  const parts = key.split('.')
  let cursor: unknown = stats
  for (const part of parts) {
    if (!cursor || typeof cursor !== 'object') return null
    cursor = (cursor as Record<string, unknown>)[part]
  }
  const value = Number(cursor)
  return Number.isFinite(value) ? value : null
}

function numberOf(stats: Record<string, unknown>, key: string): number {
  const value = Number(stats[key] ?? 0)
  return Number.isFinite(value) ? value : 0
}

/**
 * 汇总。`games` 必须按**时间倒序**（最新在前），这样 `recent` / `streak` / 英雄池才有意义。
 */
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
