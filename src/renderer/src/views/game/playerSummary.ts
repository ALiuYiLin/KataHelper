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
  /** 最近 3 局明细（最新在前） */
  recentMatches: RecentMatch[]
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
    // 设计稿卡片底部是「最近 3 局明细」，所以要留每局的英雄/队列/胜负/KDA
    if (recentMatches.length < 3) {
      recentMatches.push({
        championId,
        queueId: Number(game.queueId ?? 0),
        win,
        kda: `${numberOf(stats, 'kills')} / ${numberOf(stats, 'deaths')} / ${numberOf(stats, 'assists')}`
      })
    }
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

  // 连胜/连败：从最近一局往前数同一结果
  let streak = 0
  if (recent.length) {
    const head = recent[0]
    for (const item of recent) {
      if (item !== head) break
      streak += item === 'W' ? 1 : -1
    }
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
    streak,
    championPool: [...pool.values()].sort((a, b) => b.games - a.games || b.winRate - a.winRate)
  }
}
