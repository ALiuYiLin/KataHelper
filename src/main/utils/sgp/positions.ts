/**
 * 用**移植过来的端点类**取「每局 10 人的分路」。
 *
 * 为什么单独一个函数：列表页只需要 `teamPosition`，把整个 SUMMARY（几十 KB）
 * 传回渲染层没必要。这里在主进程解析完只回一张小表。
 *
 * 数据来源：SGP SUMMARY 的 `participants[].teamPosition`（TOP/JUNGLE/MIDDLE/BOTTOM/UTILITY），
 * LCU 的 `timeline.lane` 实测是 `NONE`/错值，不可用。
 */
import { createSgpClient, type SgpClientOptions } from './client'

export interface SgpPositionEntry {
  participantId: number
  teamPosition: string
  individualPosition?: string
}

export interface SgpBatchPositionsResult {
  /** gameId → (participantId → teamPosition) */
  byGame: Record<string, Record<string, string>>
  error?: string
}

export interface SgpTeamPositionsResult {
  positions: SgpPositionEntry[]
  error?: string
}

/** SUMMARY 里我们需要的部分（用移植类型的最小切片，避免整包透传） */
interface SummaryPayload {
  json?: {
    participants?: {
      participantId: number
      teamPosition?: string
      individualPosition?: string
    }[]
  }
}

export async function fetchTeamPositions(
  gameId: number,
  options: SgpClientOptions
): Promise<SgpTeamPositionsResult> {
  try {
    const { api } = createSgpClient(options)
    const response = await api.matchHistoryQuery.getGameSummaryByGameId(gameId)
    const payload = (response.data as SummaryPayload | undefined)?.json
    const participants = payload?.participants ?? []
    return {
      positions: participants.map((part) => ({
        participantId: Number(part.participantId),
        teamPosition: String(part.teamPosition ?? ''),
        individualPosition: part.individualPosition
      }))
    }
  } catch (error) {
    return { positions: [], error: error instanceof Error ? error.message : String(error) }
  }
}


/**
 * 一次请求拿「某个玩家最近 N 局的 10 人分路」。
 *
 * 为什么要有这个：以前是**每局一个 SUMMARY**（20 局 = 20 个请求，还要过并发闸门），
 * 页面首屏因此要 8~9 秒。SGP 的 match-history-by-puuid 接口一次就返回多局的
 * participants（含 teamPosition），20 局 = **1 个请求**。
 */
export async function fetchPositionsByPlayer(
  puuid: string,
  count: number,
  options: SgpClientOptions
): Promise<SgpBatchPositionsResult> {
  try {
    const { api } = createSgpClient(options)
    const response = await api.matchHistoryQuery.getMatchHistorySummaryByPlayerPuuid(puuid, {
      startIndex: 0,
      count
    })
    const games = ((response.data as { games?: unknown[] } | undefined)?.games ?? []) as {
      json?: {
        gameId?: number
        participants?: { participantId: number; teamPosition?: string }[]
      }
    }[]
    const byGame: Record<string, Record<string, string>> = {}
    for (const entry of games) {
      const json = entry?.json
      if (!json?.gameId) continue
      const map: Record<string, string> = {}
      for (const part of json.participants ?? []) {
        if (!part?.teamPosition) continue
        map[String(part.participantId)] = String(part.teamPosition).toUpperCase()
      }
      byGame[String(json.gameId)] = map
    }
    return { byGame }
  } catch (error) {
    return { byGame: {}, error: error instanceof Error ? error.message : String(error) }
  }
}


/** SGP 列表：一次拿整页对局（每局自带 10 人完整 stats），SGP 源的首选入口 */
export interface SgpMatchListResult {
  games: unknown[]
  gameCount: number
  error?: string
}

export async function fetchMatchListByPlayer(
  puuid: string,
  startIndex: number,
  count: number,
  options: SgpClientOptions
): Promise<SgpMatchListResult> {
  try {
    const { api } = createSgpClient(options)
    const response = await api.matchHistoryQuery.getMatchHistorySummaryByPlayerPuuid(puuid, {
      startIndex,
      count
    })
    const body = response.data as { games?: { json?: unknown }[] } | undefined
    const games = (body?.games ?? []).filter((g) => g?.json).map((g) => g.json)
    return { games, gameCount: games.length }
  } catch (error) {
    return { games: [], gameCount: 0, error: error instanceof Error ? error.message : String(error) }
  }
}
