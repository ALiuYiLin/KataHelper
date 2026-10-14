/**
 * 英雄统计（胜率 / 登场率 / Ban 率 / 梯队）
 *
 * 数据来自**国服官方数据站 101.qq.com**（主进程抓取 + 本地缓存 + 每日快照），
 * 不依赖 LCU，所以没连客户端也能用。详见 src/main/stats/tencent101.ts。
 */
export type StatsLane = 'all' | 'top' | 'jungle' | 'middle' | 'bottom' | 'support'
export type StatsSort = 'win' | 'pick' | 'ban' | 'tier'

/** 返回类型直接用 preload 里的全局声明，避免渲染层反向依赖主进程代码 */
export type ChampionStatsResult = Awaited<ReturnType<Window['api']['championStats']>>

export const getChampionStats = (options?: {
  lane?: StatsLane
  sort?: StatsSort
  /** 忽略缓存重新抓（页面上的「强制刷新」用） */
  force?: boolean
}): Promise<ChampionStatsResult> => window.api.championStats(options)

/** 国服官方推荐出装 + 推荐符文（同一份 101 数据，按英雄 + 分路） */
export type ChampionStrategyBundle = Awaited<ReturnType<Window['api']['championStrategy']>>
export type ChampionBuild = ChampionStrategyBundle['build']
export type ChampionRunes = ChampionStrategyBundle['runes']
export type ChampionBuildPhase = ChampionBuild['core'][number]

export const getChampionStrategy = (options: {
  championId: number
  /** 101 的分路要大写：MIDDLE / TOP / JUNGLE / BOTTOM / SUPPORT / ALL */
  lane?: string
  /** 站点段位档，26 = 翡翠+（默认） */
  itier?: number
}): Promise<ChampionStrategyBundle> => window.api.championStrategy(options)
