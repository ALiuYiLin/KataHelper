/**
 * LCU 类型：召唤师资料。
 *
 * 从 `types/lcu.ts`（398 行 / 27 个类型）按领域拆出来，字段与注释逐字保留。
 */
export interface SummonerIdAndName {
  displayName: string
  puuid: string
  summonerId: number
}

export interface SummonerIdAndIcon {
  profileIconId: number
  puuid: string
  summonerId: number
}

export interface SummonerProfile {
  accountId?: number
  displayName?: string
  gameName?: string
  tagLine?: string
  internalName?: string
  summonerId?: number
  puuid?: string
  profileIconId?: number
  summonerLevel?: number
  xpSinceLastLevel?: number
  xpUntilNextLevel?: number
  privacy?: string
  nameChangeFlag?: boolean
  percentCompleteForNextLevel?: number
}
