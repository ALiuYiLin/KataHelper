/**
 * 对局详情的类型：回放配置与元数据。
 *
 * 从 `views/match/types.ts`（307 行 / 27 个类型）按领域拆出来，字段与注释逐字保留。
 */
export interface ReplayConfiguration {
  gameVersion?: string
  isLoggedIn?: boolean
  isPlayingGame?: boolean
  isPlayingReplay?: boolean
  isReplaysEnabled?: boolean
  isReplaysForEndOfGameEnabled?: boolean
  isReplaysForMatchHistoryEnabled?: boolean
  minutesUntilReplayConsideredLost?: number
}

export interface ReplayMetadata {
  gameId?: number
  /** 实测见过 `download`；也可能是 available / lost / incompatible 等 */
  state?: string
  downloadProgress?: number
}
