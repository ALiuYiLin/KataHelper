/**
 * LCU 接口的数据类型。
 *
 * 字段来自**实测**（见 docs/lcu-api-opportunities.md），只有 champ-select 会话
 * 因为本机没进过选人状态而无法实测，那份按官方 schema 写并把字段全部标成可选，
 * 页面必须做兜底。
 */

/** 好友在线状态 */
export type LolAvailability = 'offline' | 'online' | 'away' | 'dnd' | 'mobile' | string

/** 好友（GET /lol-chat/v1/friends） */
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

/** 自己（GET /lol-chat/v1/me） */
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

/** 最近一起玩过的人（GET /lol-match-history/v1/recently-played-summoners） */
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

/** 英雄熟练度（GET /lol-champion-mastery/v1/local-player/champion-mastery） */
export interface LolChampionMastery {
  championId: number
  championLevel: number
  championPoints: number
  championPointsSinceLastLevel: number
  championPointsUntilNextLevel: number
  championSeasonMilestone: number
  /** 最高评分，如 "S+" */
  highestGrade: string
  /** 毫秒时间戳 */
  lastPlayTime: number
  markRequiredForNextLevel: number
  milestoneGrades: string[]
  puuid: string
  tokensEarned: number
}

/** 批量段位（GET /lol-ranked/v2/tiers） */
export interface BulkTier {
  summonerId: number
  achievedTiers: { queueType: string; tier: string; division: number }[]
}

/** 天梯榜上的一个人（GET /lol-ranked/v1/apex-leagues/{queueType}/{tier}） */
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

/** 王者/宗师/大师榜单 */
export interface ApexLeague {
  queueType: string
  tier: string
  divisions: ApexDivision[]
  nextApexUpdateMillis: number
  provisionalGameThreshold: number
}

/** 好友/社交排行榜的一行（GET /lol-social-leaderboard/v1/social-leaderboard-data） */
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

/** 排位变化通知（GET /lol-ranked/v1/current-lp-change-notification，204 表示当前没有） */
export interface RankedLpNotification {
  queueType?: string
  leaguePointsDelta?: number
  leaguePoints?: number
  tier?: string
  division?: string
  [key: string]: unknown
}

/** 符文页（GET /lol-perks/v1/pages） */
export interface LolPerkPage {
  id: number
  name: string
  current: boolean
  isActive: boolean
  isDeletable: boolean
  isEditable: boolean
  isValid?: boolean
  primaryStyleId: number
  subStyleId: number
  selectedPerkIds: number[]
  autoModifiedSelections?: number[]
  order?: number
}

/** 推荐符文页（GET /lol-perks/v1/recommended-pages/...） */
export interface RecommendedPerkPage {
  championId?: number
  position: string
  primaryPerkStyleId: number
  subPerkStyleId?: number
  keystone?: { id?: number; name?: string; iconPath?: string } | number
  perks?: unknown[]
  primaryRecommendationAttribute?: string
  isDefaultPosition?: boolean
  isRecommendationOverride?: boolean
  recommendationChampionId?: number
  [key: string]: unknown
}

/** 准备确认（GET /lol-matchmaking/v1/ready-check） */
export interface ReadyCheck {
  state: 'Invalid' | 'InProgress' | 'EveryoneReady' | 'StrangerNotReady' | 'PartyNotReady' | string
  timer?: number
  declinerIds?: number[]
  /** 匹配到的人 */
  [key: string]: unknown
}

/** LCU 自带游戏数据：英雄（/lol-game-data/assets/v1/champion-summary.json） */
export interface LcuChampionSummary {
  id: number
  /** 中文名，如「黑暗之女」 */
  name: string
  /** 描述/称号 */
  description: string
  /** 英文别名，如 "Annie"（DDragon 用它拼图标） */
  alias: string
  contentId: string
  squarePortraitPath: string
  roles: string[]
  /** 选人网格里才有：熟练度等 */
  masteryLevel?: number
  masteryPoints?: number
  freeToPlay?: boolean
  disabled?: boolean
}

/** LCU 自带游戏数据：装备（/lol-game-data/assets/v1/items.json） */
export interface LcuItem {
  id: number
  name: string
  description: string
  active: boolean
  inStore: boolean
  from: number[]
  to: number[]
  categories: string[]
  /** 单价 */
  price: number
  /** 合成总价 */
  priceTotal: number
  iconPath: string
}

/** 选人阶段的一名玩家（字段取自官方 schema `TeamBuilderDirect-ChampSelectPlayerSelection`） */
export interface ChampSelectPlayer {
  cellId?: number
  championId?: number
  championPickIntent?: number
  assignedPosition?: string
  puuid?: string
  summonerId?: number
  selectedSkinId?: number
  spell1Id?: number
  spell2Id?: number
  team?: number
  wardSkinId?: number
  nameVisibilityType?: string
  obfuscatedPuuid?: string
  obfuscatedSummonerId?: number
  /** schema 里就带名字（国服可能返回空串，所以仍保留批量解析兜底） */
  gameName?: string
  tagLine?: string
  internalName?: string
  playerAlias?: string
  playerType?: string
  pickTurn?: number
  pickMode?: number
  /** 补位（真实字段，可以显示「补位」标记） */
  isAutofilled?: boolean
  isHumanoid?: boolean
}

/** 选人动作（**未实测**） */
export interface ChampSelectAction {
  id?: number
  actorCellId?: number
  championId?: number
  completed?: boolean
  isAllyAction?: boolean
  isInProgress?: boolean
  pickTurn?: number
  /** 'pick' | 'ban' | 'ten_bans_reveal' */
  type?: string
}

/** 选人计时器（**未实测**） */
export interface ChampSelectTimer {
  adjustedTimeLeftInPhase?: number
  internalNowInEpochMs?: number
  isInfinite?: boolean
  /** 'PLANNING' | 'BAN_PICK' | 'FINALIZATION' */
  phase?: string
  totalTimeInPhase?: number
}

/** 选人会话（GET /lol-champ-select/v1/session；不在选人时 404） */
export interface ChampSelectSession {
  actions?: ChampSelectAction[][]
  bans?: { myTeamBans?: number[]; theirTeamBans?: number[]; numBans?: number }
  localPlayerCellId?: number
  myTeam?: ChampSelectPlayer[]
  theirTeam?: ChampSelectPlayer[]
  timer?: ChampSelectTimer
  trades?: unknown[]
  isCustomGame?: boolean
  hasSimultaneousBans?: boolean
  hasSimultaneousPicks?: boolean
  chatDetails?: unknown
  /** 队列 id（schema 确认有这个字段，队列名不用再猜） */
  queueId?: number
  gameId?: number
  id?: string
  isSpectating?: boolean
  isLegacyChampSelect?: boolean
  /** 大乱斗等模式的替补席 */
  benchEnabled?: boolean
  benchChampions?: { championId?: number; isPriority?: boolean }[]
  allowRerolling?: boolean
  rerollsRemaining?: number
  /** 换位合约（只用来判断「有换位请求」，不解析细节） */
  tradesState?: unknown
  pickOrderSwaps?: unknown[]
  positionSwaps?: unknown[]
}

/**
 * 大厅（GET /lol-lobby/v2/lobby；不在大厅时 404）。
 * 字段取自官方 schema `LolLobbyLobbyDto` / `LolLobbyLobbyParticipantDto`。
 *
 * 选人阶段唯一的「真实开黑线索」：`members` 是**一起排队的人**。
 * 注意会话本身没有 party 字段，所以组队标记只能从这里来。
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

/** 大厅成员（开黑分组就看它的 summonerId / puuid） */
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

/** 对局阶段（GET /lol-gameflow/v1/gameflow-phase，返回字符串枚举，未在游戏里时为 "None"） */
export type GameflowPhase =
  | 'None'
  | 'Lobby'
  | 'Matchmaking'
  | 'ReadyCheck'
  | 'ChampSelect'
  | 'GameStart'
  | 'InProgress'
  | 'Reconnect'
  | 'WaitingForStats'
  | 'PreEndOfGame'
  | 'EndOfGame'
  | string

/** 批量查名字 / 头像的返回 */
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

/** 召唤师资料（GET /lol-summoner/v1/current-summoner 等） */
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
