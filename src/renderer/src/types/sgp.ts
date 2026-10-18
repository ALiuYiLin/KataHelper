/**
 * SGP 的响应类型（**只声明用到的部分**）。
 *
 * 完整字段见 Akari 的 `src/shared/types/sgp/*`，以及
 * [`docs/sgp-data-source.md`](../../docs/sgp-data-source.md)。
 * SGP 是未公开接口，字段随版本可能变，所以这里对事件用「宽松对象 + 已知可选字段」，
 * 不要照抄成巨型联合类型（维护不起）。
 */

import type { SgpGameDetailsLol } from '../../../shared/sgp/types/match-history'

/** 时间轴里的一个事件（17 种，见文档第 5 节） */
export interface SgpEvent {
  type: string
  /** 游戏内毫秒 */
  timestamp: number
  participantId?: number
  /** SKILL_LEVEL_UP：1=Q 2=W 3=E 4=R */
  skillSlot?: number
  levelUpType?: string
  /** ITEM_*：装备 id */
  itemId?: number
  /** ITEM_UNDO：撤销前后的装备 id 与返还金币 */
  afterId?: number
  beforeId?: number
  goldGain?: number
  /** 其余字段（击杀/建筑/野怪…）按需再补，先不限定 */
  [key: string]: unknown
}

/** 每分钟一帧（`frameInterval` 实测 60000） */
export interface SgpFrame {
  timestamp: number
  events: SgpEvent[]
  /** 每分钟的玩家快照：含 championStats / damageStats / timeEnemySpentControlled 等 LCU 没有的字段 */
  participantFrames?: Record<string, Record<string, unknown>>
}

/**
 * `GET /match-history-query/v1/products/lol/{subId}_{gameId}/DETAILS`
 *
 * 现在**直接复用移植过来的 `SgpGameDetailsLol`**（Akari 那份 880 行类型），
 * 需要更细的字段时不必再手写。
 */
export type SgpGameDetails = SgpGameDetailsLol


/** SUMMARY 里我们真正会用的部分（列表/对局摘要） */
export interface SgpGameSummary {
  metadata: {
    match_id: string
    tags: string[]
    participants: string[]
    timestamp: string
    info_type: string
  }
  json: {
    gameId: number
    queueId: number
    gameCreation: number
    gameDuration: number
    gameVersion: string
    participants: Record<string, unknown>[]
    teams: Record<string, unknown>[]
  }
}

export interface SgpMatchHistoryPage {
  games: SgpGameSummary[]
}
