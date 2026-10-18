/**
 * LCU 类型：大厅与游戏阶段。
 *
 * 从 `types/lcu.ts`（398 行 / 27 个类型）按领域拆出来，字段与注释逐字保留。
 */
export interface LolLobbyLobby {
  partyId?: string
  partyType?: string
  members?: LolLobbyMember[]
  localMember?: LolLobbyMember
  gameConfig?: {
    queueId?: number
    gameMode?: string
    isCustom?: boolean
    maxLobbySize?: number
    maxTeamSize?: number
    premadeSizeAllowed?: boolean
    allowablePremadeSizes?: number[]
  }
}

export interface LolLobbyMember {
  puuid?: string
  summonerId?: number
  summonerName?: string
  summonerLevel?: number
  summonerIconId?: number
  isLeader?: boolean
  isBot?: boolean
  ready?: boolean
  teamId?: number
  firstPositionPreference?: string
  secondPositionPreference?: string
}

export type GameflowPhase = 'None'
