/**
 * LCU 类型：聊天 / 好友 / 最近队友。
 *
 * 从 `types/lcu.ts`（398 行 / 27 个类型）按领域拆出来，字段与注释逐字保留。
 */
export type LolAvailability = 'offline' | 'online' | 'away' | 'dnd' | 'mobile' | string

export interface LolChatFriend {
  availability: LolAvailability
  gameName: string
  gameTag: string
  /** 头像 id */
  icon: number
  id: string
  name: string
  note: string
  puuid: string
  summonerId: number
  platformId: string
  productName: string
  statusMessage: string
  groupName: string
  displayGroupName: string
  lastSeenOnlineTimestamp: string | null
  /** 客户端附加信息（挑战水晶等级等），键值都是字符串 */
  lol?: Record<string, string>
}

export interface LolChatMe {
  availability: LolAvailability
  gameName: string
  gameTag: string
  icon: number
  id: string
  puuid: string
  summonerId: number
  statusMessage: string
  /** 大区（实测国服返回 "HN1"）。这是拿大区最省事的来源，其它接口都不带 */
  platformId?: string
  lol?: Record<string, string>
}

export interface RecentlyPlayedSummoner {
  championId: number
  gameCreationDate: string
  gameId: number
  gameName: string
  puuid: string
  summonerId: number
  summonerName: string
  tagLine: string
  /** 该局所属队伍，用来判断是不是队友 */
  teamId: number
}
