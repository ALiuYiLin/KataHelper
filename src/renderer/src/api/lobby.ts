import { LolLobbyLobby } from '@renderer/types/lcu'
import { LcuResponse, lcuGet } from '@renderer/utils'

/**
 * 当前大厅（不在大厅时报 404，data 为 null —— 这是正常状态，不是错误）。
 *
 * 用途：选人阶段想知道「谁和我一起排的」。选人会话（`/lol-champ-select/v1/session`）里
 * **没有任何 party 字段**（官方 schema `TeamBuilderDirect-ChampSelectPlayerSelection` 已确认），
 * 大厅的 `members` 是唯一的真实线索 —— 排队前那几个人就是开黑队友。
 */
export const getLobby = (): Promise<LcuResponse<LolLobbyLobby>> =>
  lcuGet<LolLobbyLobby>('/lol-lobby/v2/lobby')
