/**
 * LCU 类型：段位 / 天梯 / 荣誉通知。
 *
 * 从 `types/lcu.ts`（398 行 / 27 个类型）按领域拆出来，字段与注释逐字保留。
 */
import type { LolAvailability } from './chat'

export interface BulkTier {
  summonerId: number
  achievedTiers: { queueType: string; tier: string; division: number }[]
}

export interface ApexStanding {
  division: string
  leaguePoints: number
  wins: number
  losses: number
  /** 名次，从 1 开始 */
  position: number
  positionDelta: number
  previousPosition: number
  pendingPromotion: boolean
  pendingDemotion: boolean
  isProvisional: boolean
  puuid: string
  summonerId: number
  summonerName: string
  tier: string
}

export interface ApexDivision {
  division: string
  apexUnlockTimeMillis: number
  maxLeagueSize: number
  minLpForApexTier: number
  standings: ApexStanding[]
}

export interface ApexLeague {
  queueType: string
  tier: string
  divisions: ApexDivision[]
  nextApexUpdateMillis: number
  provisionalGameThreshold: number
}

export interface SocialLeaderboardRow {
  availability: LolAvailability
  division: string
  gameName: string
  isGiftable: boolean
  isProvisional: boolean
  leaderboardPosition: number
  leaguePoints: number
  profileIconId: number
  provisionalGamesRemaining: number
  puuid: string
  summonerId: number
  summonerLevel: number
  summonerName: string
  tagLine: string
  tier: string
  wins: number
}

export interface SocialLeaderboardData {
  nextUpdateTime: number
  rowData: SocialLeaderboardRow[]
}

export interface RankedLpNotification {
  queueType?: string
  leaguePointsDelta?: number
  leaguePoints?: number
  tier?: string
  division?: string
  [key: string]: unknown
}
