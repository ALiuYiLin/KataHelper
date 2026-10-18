/**
 * LCU 类型：选人会话（会话 / 玩家 / 动作 / 计时器）。
 *
 * 从 `types/lcu.ts`（398 行 / 27 个类型）按领域拆出来，字段与注释逐字保留。
 */
export interface ReadyCheck {
  state: 'Invalid' | 'InProgress' | 'EveryoneReady' | 'StrangerNotReady' | 'PartyNotReady' | string
  timer?: number
  declinerIds?: number[]
  /** 匹配到的人 */
  [key: string]: unknown
}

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

export interface ChampSelectTimer {
  adjustedTimeLeftInPhase?: number
  internalNowInEpochMs?: number
  isInfinite?: boolean
  /** 'PLANNING' | 'BAN_PICK' | 'FINALIZATION' */
  phase?: string
  totalTimeInPhase?: number
}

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
