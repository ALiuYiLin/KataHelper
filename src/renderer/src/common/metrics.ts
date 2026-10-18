/**
 * 玩家「近期表现」的类型与口径工具（设计稿 m7MIwd 的玩家卡）。
 *
 * 从 `views/game/playerSummary.ts` 拆出来：类型定义 + 三个纯取值工具
 * （`round` / `rawStat` / `numberOf`）。真正的汇总逻辑在 `views/game/summarizePlayer.ts`。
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

export function round(value: number, digits: number): number {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

export function rawStat(stats: Record<string, unknown>, key: string): number | null {
  const parts = key.split('.')
  let cursor: unknown = stats
  for (const part of parts) {
    if (!cursor || typeof cursor !== 'object') return null
    cursor = (cursor as Record<string, unknown>)[part]
  }
  const value = Number(cursor)
  return Number.isFinite(value) ? value : null
}

export function numberOf(stats: Record<string, unknown>, key: string): number {
  const value = Number(stats[key] ?? 0)
  return Number.isFinite(value) ? value : 0
}
